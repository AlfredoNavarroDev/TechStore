import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource, Repository } from 'typeorm';
import type Stripe from 'stripe';
import { Cart, CartStatus } from './entities/cart.entity';
import { CartItem } from './entities/cart-item.entity';
import { StockHold } from './entities/stock-hold.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { ProductEffectivePriceView } from '../products/entities/product-effective-price.view';
import { FulfillmentType } from '../orders/entities/order.entity';
import { StripeService } from '../payments/stripe.service';
import { CouponsService } from '../coupons/coupons.service';
import {
  CartEmptyException,
  DeliveryAddressRequiredException,
  InsufficientStockException,
  InvalidFulfillmentException,
  PaymentFailedException,
} from '../common/exceptions/domain-exceptions';

// Tarifa fija de delivery (Assumptions del spec — no varía por distancia/peso).
// Sin monto exacto en el spec; valor por defecto razonable a escala de portafolio.
const DELIVERY_FEE_CENTS = 1000; // S/ 10.00

export interface CheckoutInput {
  userId: string;
  fulfillmentType: FulfillmentType;
  pickupLocationId?: string;
  deliveryAddress?: {
    formattedAddress: string;
    latitude: number;
    longitude: number;
  };
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutResult {
  checkoutUrl: string;
}

// T054 — valida el carrito, crea el StockHold de 15 min (research.md §3) y la
// Stripe Checkout Session (T055). El Order recién se crea al confirmar el
// webhook (payments.controller.ts, T057) — acá solo se reserva stock y se cobra.
@Injectable()
export class CheckoutService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Cart)
    private readonly cartRepository: Repository<Cart>,
    @InjectRepository(CartItem)
    private readonly cartItemRepository: Repository<CartItem>,
    private readonly config: ConfigService,
    private readonly stripeService: StripeService,
    private readonly couponsService: CouponsService,
  ) {}

  async checkout(input: CheckoutInput): Promise<CheckoutResult> {
    this.assertValidFulfillment(input);

    const cart = await this.cartRepository.findOne({
      where: { userId: input.userId, status: CartStatus.ACTIVE },
    });
    const items = cart
      ? await this.cartItemRepository.find({ where: { cartId: cart.id } })
      : [];
    if (!cart || items.length === 0) {
      throw new CartEmptyException();
    }

    const priced = await this.reserveStock(cart.id, items);
    const itemsTotalCents = priced.reduce(
      (sum, item) => sum + item.unitPriceCents * item.quantity,
      0,
    );
    const deliveryFeeCents =
      input.fulfillmentType === FulfillmentType.DELIVERY
        ? DELIVERY_FEE_CENTS
        : 0;

    // T090 — revalida el cupón aplicado (T088) contra el subtotal actual: si
    // dejó de ser válido entre la previsualización y este momento (venció, se
    // agotó, bajó del mínimo), CouponInvalidException se propaga tal cual —
    // mejor avisarle al usuario antes de cobrar que descartarlo en silencio.
    // La redención real (incremento de used_count) recién ocurre al confirmar
    // el pago vía trg_order_redeem_coupon (payments.service.ts).
    const discountCents = cart.couponCode
      ? (
          await this.couponsService.previewForCart(
            cart.couponCode,
            input.userId,
            itemsTotalCents,
          )
        ).discountCents
      : 0;
    const totalCents = itemsTotalCents - discountCents + deliveryFeeCents;

    // El StockHold ya quedó reservado (research.md §3) — si Stripe falla acá,
    // el carrito nunca se toca (FR-010, "carrito intacto"); el hold expira solo
    // a los STOCK_HOLD_TTL_MINUTES si el usuario no reintenta el checkout.
    let session: Stripe.Checkout.Session;
    try {
      session = await this.stripeService.createCheckoutSession({
        orderReference: cart.id,
        lineItems: priced.map((item) => ({
          name: item.name,
          quantity: item.quantity,
          unitPriceCents: item.unitPriceCents,
        })),
        deliveryFeeCents,
        discountCents,
        successUrl: input.successUrl,
        cancelUrl: input.cancelUrl,
        metadata: {
          cartId: cart.id,
          userId: input.userId,
          fulfillmentType: input.fulfillmentType,
          pickupLocationId: input.pickupLocationId ?? '',
          deliveryFormattedAddress:
            input.deliveryAddress?.formattedAddress ?? '',
          deliveryLatitude: input.deliveryAddress?.latitude?.toString() ?? '',
          deliveryLongitude: input.deliveryAddress?.longitude?.toString() ?? '',
          deliveryFeeCents: String(deliveryFeeCents),
          couponCode: cart.couponCode ?? '',
          discountCents: String(discountCents),
          totalCents: String(totalCents),
        },
      });
    } catch {
      // Nunca el error crudo de Stripe al cliente (mismo criterio que Postgres,
      // research.md §15) — se traduce a la excepción de dominio del pago.
      throw new PaymentFailedException();
    }

    if (!session.url) {
      throw new PaymentFailedException();
    }
    return { checkoutUrl: session.url };
  }

  private assertValidFulfillment(input: CheckoutInput): void {
    if (input.fulfillmentType === FulfillmentType.PICKUP) {
      if (!input.pickupLocationId || input.deliveryAddress) {
        throw new InvalidFulfillmentException();
      }
      return;
    }
    // DELIVERY
    if (input.pickupLocationId) {
      throw new InvalidFulfillmentException();
    }
    if (!input.deliveryAddress) {
      throw new DeliveryAddressRequiredException();
    }
  }

  /**
   * research.md §3 — dentro de una transacción corta: SELECT ... FOR UPDATE
   * sobre cada ProductVariant, calcula holds activos de OTROS carritos, y si
   * alcanza reemplaza el/los StockHold de este carrito (no apila, research.md
   * §9 — "reemplazar, no apilar" evita el hoarding de stock).
   */
  private async reserveStock(
    cartId: string,
    items: CartItem[],
  ): Promise<
    {
      productVariantId: string;
      name: string;
      unitPriceCents: number;
      quantity: number;
    }[]
  > {
    const ttlMinutes = this.config.get<number>('STOCK_HOLD_TTL_MINUTES') ?? 15;
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      const priced: {
        productVariantId: string;
        name: string;
        unitPriceCents: number;
        quantity: number;
      }[] = [];

      for (const item of items) {
        // Postgres rechaza FOR UPDATE combinado con LEFT JOIN ("cannot be applied
        // to the nullable side of an outer join") — product_id es NOT NULL así
        // que un INNER JOIN es equivalente y sí es lockeable.
        const variant = await queryRunner.manager
          .getRepository(ProductVariant)
          .createQueryBuilder('variant')
          .innerJoinAndSelect('variant.product', 'product')
          .where('variant.id = :id', { id: item.productVariantId })
          .setLock('pessimistic_write')
          .getOne();
        if (!variant) {
          throw new InsufficientStockException();
        }

        const holdRepo = queryRunner.manager.getRepository(StockHold);
        const otherHolds = await holdRepo
          .createQueryBuilder('hold')
          .select('COALESCE(SUM(hold.quantity), 0)', 'total')
          .where('hold.productVariantId = :variantId', {
            variantId: variant.id,
          })
          .andWhere('hold.cartId != :cartId', { cartId })
          .andWhere('hold.expiresAt > now()')
          .getRawOne<{ total: string }>();
        const heldByOthers = Number(otherHolds?.total ?? 0);
        const available = variant.stockQuantity - heldByOthers;

        if (item.quantity > available) {
          throw new InsufficientStockException();
        }

        await holdRepo.delete({ cartId, productVariantId: variant.id });
        await holdRepo.save(
          holdRepo.create({
            cartId,
            productVariantId: variant.id,
            quantity: item.quantity,
            expiresAt: new Date(Date.now() + ttlMinutes * 60_000),
          }),
        );

        // FR-035 — el precio cobrado ya debe reflejar la Promotion vigente
        // (v_product_effective_price, research.md §13), no el precio base.
        const effectivePrice = await queryRunner.manager
          .getRepository(ProductEffectivePriceView)
          .findOne({ where: { productVariantId: variant.id } });

        priced.push({
          productVariantId: variant.id,
          name: variant.product.name,
          unitPriceCents:
            effectivePrice?.effectivePriceCents ?? variant.priceCents,
          quantity: item.quantity,
        });
      }

      await queryRunner.commitTransaction();
      return priced;
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }
}
