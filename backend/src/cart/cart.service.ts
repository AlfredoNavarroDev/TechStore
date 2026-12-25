import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import * as crypto from 'crypto';
import { Cart, CartStatus } from './entities/cart.entity';
import { CartItem } from './entities/cart-item.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { ProductEffectiveStockView } from '../products/entities/product-effective-stock.view';
import { ProductEffectivePriceView } from '../products/entities/product-effective-price.view';
import { RedisService } from '../cache/redis.service';
import {
  CartEmptyException,
  InsufficientStockException,
} from '../common/exceptions/domain-exceptions';
import { CouponsService } from '../coupons/coupons.service';
import { RecommendationsService } from '../recommendations/recommendations.service';
import { Product } from '../products/entities/product.entity';
import { splitIgv } from '../common/igv';
import { DELIVERY_FEE_CENTS } from '../common/delivery';

// Carrito de invitado en Redis (research.md §3, "alcance de Redis") — TTL de
// sesión, no los 15 min de StockHold (eso es solo en checkout, autenticado).
const GUEST_CART_TTL_SECONDS = 60 * 60 * 24 * 7;

interface GuestCartItem {
  productVariantId: string;
  quantity: number;
}

export interface CartActor {
  userId?: string;
  guestCartId?: string;
}

export interface CartItemView {
  id: string;
  productVariantId: string;
  quantity: number;
  unitPriceCents: number;
  productName: string;
  effectiveStock: number;
}

export interface CartView {
  id: string;
  guest: boolean;
  items: CartItemView[];
  subtotalCents: number;
  couponCode: string | null;
  discountCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  baseCents: number;
  igvCents: number;
}

@Injectable()
export class CartService {
  constructor(
    @InjectRepository(Cart)
    private readonly cartRepository: Repository<Cart>,
    @InjectRepository(CartItem)
    private readonly cartItemRepository: Repository<CartItem>,
    @InjectRepository(ProductVariant)
    private readonly variantRepository: Repository<ProductVariant>,
    @InjectRepository(ProductEffectiveStockView)
    private readonly effectiveStockRepository: Repository<ProductEffectiveStockView>,
    @InjectRepository(ProductEffectivePriceView)
    private readonly effectivePriceRepository: Repository<ProductEffectivePriceView>,
    private readonly redis: RedisService,
    private readonly couponsService: CouponsService,
    private readonly recommendations: RecommendationsService,
  ) {}

  async getOrCreateActiveCart(userId: string): Promise<Cart> {
    const existing = await this.cartRepository.findOne({
      where: { userId, status: CartStatus.ACTIVE },
    });
    if (existing) return existing;

    const cart = this.cartRepository.create({
      userId,
      status: CartStatus.ACTIVE,
    });
    return this.cartRepository.save(cart);
  }

  async getCart(actor: CartActor): Promise<CartView> {
    if (actor.userId) {
      const cart = await this.getOrCreateActiveCart(actor.userId);
      return this.buildDbCartView(cart);
    }

    const guestCartId = actor.guestCartId ?? crypto.randomUUID();
    const items = await this.readGuestCart(guestCartId);
    return this.buildGuestCartView(guestCartId, items);
  }

  async addItem(
    actor: CartActor,
    productVariantId: string,
    quantity: number,
  ): Promise<CartView> {
    if (actor.userId) {
      const cart = await this.getOrCreateActiveCart(actor.userId);
      const existing = await this.cartItemRepository.findOne({
        where: { cartId: cart.id, productVariantId },
      });
      const desiredQuantity = (existing?.quantity ?? 0) + quantity;
      await this.assertEffectiveStock(productVariantId, desiredQuantity);

      if (existing) {
        existing.quantity = desiredQuantity;
        await this.cartItemRepository.save(existing);
      } else {
        await this.cartItemRepository.save(
          this.cartItemRepository.create({
            cartId: cart.id,
            productVariantId,
            quantity,
          }),
        );
      }
      await this.recommendations.recordCartAdd(actor, productVariantId);
      return this.buildDbCartView(cart);
    }

    const guestCartId = actor.guestCartId ?? crypto.randomUUID();
    const items = await this.readGuestCart(guestCartId);
    const existing = items.find(
      (item) => item.productVariantId === productVariantId,
    );
    const desiredQuantity = (existing?.quantity ?? 0) + quantity;
    await this.assertEffectiveStock(productVariantId, desiredQuantity);

    if (existing) {
      existing.quantity = desiredQuantity;
    } else {
      items.push({ productVariantId, quantity });
    }
    await this.writeGuestCart(guestCartId, items);
    // El actor original puede no traer guestCartId todavía (primer agregado de
    // un invitado nuevo) — sin el id recién generado acá, RecommendationsService
    // no puede derivar un actorKey y la señal se pierde en silencio.
    await this.recommendations.recordCartAdd(
      { ...actor, guestCartId },
      productVariantId,
    );
    return this.buildGuestCartView(guestCartId, items);
  }

  async updateItem(
    actor: CartActor,
    itemId: string,
    quantity: number,
  ): Promise<CartView> {
    if (actor.userId) {
      const cart = await this.getOrCreateActiveCart(actor.userId);
      const item = await this.cartItemRepository.findOne({
        where: { id: itemId, cartId: cart.id },
      });
      if (!item) {
        throw new NotFoundException('Ítem de carrito no encontrado.');
      }
      await this.assertEffectiveStock(item.productVariantId, quantity);
      item.quantity = quantity;
      await this.cartItemRepository.save(item);
      return this.buildDbCartView(cart);
    }

    const guestCartId = actor.guestCartId;
    if (!guestCartId) {
      throw new NotFoundException('Ítem de carrito no encontrado.');
    }
    const items = await this.readGuestCart(guestCartId);
    const item = items.find((i) => i.productVariantId === itemId);
    if (!item) {
      throw new NotFoundException('Ítem de carrito no encontrado.');
    }
    await this.assertEffectiveStock(item.productVariantId, quantity);
    item.quantity = quantity;
    await this.writeGuestCart(guestCartId, items);
    return this.buildGuestCartView(guestCartId, items);
  }

  async removeItem(actor: CartActor, itemId: string): Promise<CartView> {
    if (actor.userId) {
      const cart = await this.getOrCreateActiveCart(actor.userId);
      await this.cartItemRepository.delete({ id: itemId, cartId: cart.id });
      return this.buildDbCartView(cart);
    }

    const guestCartId = actor.guestCartId;
    if (!guestCartId) {
      return this.buildGuestCartView(crypto.randomUUID(), []);
    }
    const items = await this.readGuestCart(guestCartId);
    const remaining = items.filter((i) => i.productVariantId !== itemId);
    await this.writeGuestCart(guestCartId, remaining);
    return this.buildGuestCartView(guestCartId, remaining);
  }

  /**
   * T053 — fusiona el carrito de invitado con el del usuario al iniciar sesión
   * (FR-007): suma cantidades por variante, revalida stock, y descarta el
   * registro de Redis.
   */
  async mergeGuestCart(userId: string, guestCartId: string): Promise<CartView> {
    const guestItems = await this.readGuestCart(guestCartId);
    const cart = await this.getOrCreateActiveCart(userId);

    for (const guestItem of guestItems) {
      const existing = await this.cartItemRepository.findOne({
        where: {
          cartId: cart.id,
          productVariantId: guestItem.productVariantId,
        },
      });
      const desiredQuantity = (existing?.quantity ?? 0) + guestItem.quantity;

      const stock = await this.effectiveStockRepository.findOne({
        where: { productVariantId: guestItem.productVariantId },
      });
      const cappedQuantity = stock
        ? Math.min(desiredQuantity, Math.max(stock.effectiveStock, 0))
        : desiredQuantity;
      if (cappedQuantity <= 0) continue;

      if (existing) {
        existing.quantity = cappedQuantity;
        await this.cartItemRepository.save(existing);
      } else {
        await this.cartItemRepository.save(
          this.cartItemRepository.create({
            cartId: cart.id,
            productVariantId: guestItem.productVariantId,
            quantity: cappedQuantity,
          }),
        );
      }
    }

    await this.redis.del(this.guestCartKey(guestCartId));
    return this.buildDbCartView(cart);
  }

  /**
   * T088 — previsualiza y aplica un cupón al carrito autenticado (guest no
   * soportado: checkout siempre requiere cuenta, FR-021, así que no tiene
   * sentido persistir un cupón en un carrito que nunca va a hacer checkout).
   * Propaga CouponInvalidException/NotFoundException de CouponsService tal
   * cual — el motivo específico (EXPIRED/INACTIVE/etc.) es lo que el frontend
   * necesita mostrar (FR-029).
   */
  async applyCoupon(userId: string, code: string): Promise<CartView> {
    const cart = await this.getOrCreateActiveCart(userId);
    const items = await this.cartItemRepository.find({
      where: { cartId: cart.id },
    });
    if (items.length === 0) {
      throw new CartEmptyException();
    }
    const views = await this.resolveItemViews(
      items.map((i) => ({
        id: i.id,
        productVariantId: i.productVariantId,
        quantity: i.quantity,
      })),
    );
    const subtotalCents = views.reduce(
      (sum, item) => sum + item.unitPriceCents * item.quantity,
      0,
    );
    const preview = await this.couponsService.previewForCart(
      code,
      userId,
      subtotalCents,
    );
    cart.couponCode = preview.code;
    await this.cartRepository.save(cart);
    return this.buildDbCartView(cart);
  }

  async removeCoupon(userId: string): Promise<CartView> {
    const cart = await this.getOrCreateActiveCart(userId);
    cart.couponCode = null;
    await this.cartRepository.save(cart);
    return this.buildDbCartView(cart);
  }

  private async assertEffectiveStock(
    productVariantId: string,
    desiredQuantity: number,
  ): Promise<void> {
    const stock = await this.effectiveStockRepository.findOne({
      where: { productVariantId },
    });
    if (!stock || stock.effectiveStock < desiredQuantity) {
      throw new InsufficientStockException();
    }
  }

  private async buildDbCartView(cart: Cart): Promise<CartView> {
    const items = await this.cartItemRepository.find({
      where: { cartId: cart.id },
    });
    const views = await this.resolveItemViews(
      items.map((i) => ({
        id: i.id,
        productVariantId: i.productVariantId,
        quantity: i.quantity,
      })),
    );
    const subtotalCents = views.reduce(
      (sum, item) => sum + item.unitPriceCents * item.quantity,
      0,
    );

    let couponCode: string | null = null;
    let discountCents = 0;
    if (cart.couponCode && cart.userId) {
      try {
        const preview = await this.couponsService.previewForCart(
          cart.couponCode,
          cart.userId,
          subtotalCents,
        );
        couponCode = preview.code;
        discountCents = preview.discountCents;
      } catch {
        // El cupón dejó de ser válido (venció, se desactivó, o el carrito bajó
        // del mínimo tras sacar ítems) — se limpia solo en vez de romper la
        // lectura del carrito con un error a mitad de la navegación.
        cart.couponCode = null;
        await this.cartRepository.save(cart);
      }
    }

    const { baseCents, igvCents } = splitIgv(subtotalCents - discountCents);
    // Checkout actual es solo DELIVERY (T059, checkout/page.tsx) — mismo cargo
    // fijo que cobra checkout.service.ts, para que el carrito anticipe el
    // total real que Stripe va a cobrar.
    const deliveryFeeCents = DELIVERY_FEE_CENTS;
    const totalCents = subtotalCents - discountCents + deliveryFeeCents;

    return {
      id: cart.id,
      guest: false,
      items: views,
      subtotalCents,
      couponCode,
      discountCents,
      deliveryFeeCents,
      totalCents,
      baseCents,
      igvCents,
    };
  }

  private async buildGuestCartView(
    guestCartId: string,
    items: GuestCartItem[],
  ): Promise<CartView> {
    const views = await this.resolveItemViews(
      items.map((i) => ({
        id: i.productVariantId,
        productVariantId: i.productVariantId,
        quantity: i.quantity,
      })),
    );
    const subtotalCents = views.reduce(
      (sum, item) => sum + item.unitPriceCents * item.quantity,
      0,
    );
    const { baseCents, igvCents } = splitIgv(subtotalCents);
    const deliveryFeeCents = DELIVERY_FEE_CENTS;

    return {
      id: guestCartId,
      guest: true,
      items: views,
      subtotalCents,
      // Cupones son solo para carrito autenticado (checkout siempre requiere
      // cuenta, FR-021) — el invitado nunca tiene uno que mostrar.
      couponCode: null,
      discountCents: 0,
      deliveryFeeCents,
      totalCents: subtotalCents + deliveryFeeCents,
      baseCents,
      igvCents,
    };
  }

  private async resolveItemViews(
    items: { id: string; productVariantId: string; quantity: number }[],
  ): Promise<CartItemView[]> {
    if (items.length === 0) return [];

    const variantIds = items.map((i) => i.productVariantId);
    const variants = await this.variantRepository.find({
      where: { id: In(variantIds) },
      relations: { product: true },
    });
    const stocks = await this.effectiveStockRepository.find({
      where: { productVariantId: In(variantIds) },
    });
    const prices = await this.effectivePriceRepository.find({
      where: { productVariantId: In(variantIds) },
    });
    const variantById = new Map(variants.map((v) => [v.id, v]));
    const stockById = new Map(stocks.map((s) => [s.productVariantId, s]));
    const priceById = new Map(prices.map((p) => [p.productVariantId, p]));

    return items
      .map((item) => {
        const variant = variantById.get(item.productVariantId);
        if (!variant) return null;
        return {
          id: item.id,
          productVariantId: item.productVariantId,
          quantity: item.quantity,
          unitPriceCents:
            priceById.get(item.productVariantId)?.effectivePriceCents ??
            variant.priceCents,
          productName: variant.product.name,
          effectiveStock:
            stockById.get(item.productVariantId)?.effectiveStock ??
            variant.stockQuantity,
        };
      })
      .filter((view): view is CartItemView => view !== null);
  }

  async getSuggestions(actor: CartActor, limit = 8): Promise<Product[]> {
    const cart = await this.getCart(actor);
    if (cart.items.length === 0) return [];

    const variants = await this.variantRepository.find({
      where: { id: In(cart.items.map((item) => item.productVariantId)) },
    });
    const productIds = [...new Set(variants.map((v) => v.productId))];
    return this.recommendations.getRelatedForProducts(
      productIds,
      productIds,
      limit,
    );
  }

  private guestCartKey(guestCartId: string): string {
    return `guest-cart:${guestCartId}`;
  }

  private async readGuestCart(guestCartId: string): Promise<GuestCartItem[]> {
    return (
      (await this.redis.get<GuestCartItem[]>(this.guestCartKey(guestCartId))) ??
      []
    );
  }

  private async writeGuestCart(
    guestCartId: string,
    items: GuestCartItem[],
  ): Promise<void> {
    await this.redis.set(
      this.guestCartKey(guestCartId),
      items,
      GUEST_CART_TTL_SECONDS,
    );
  }
}
