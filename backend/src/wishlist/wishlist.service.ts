import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { WishlistItem } from './entities/wishlist-item.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { ProductEffectiveStockView } from '../products/entities/product-effective-stock.view';
import { ProductEffectivePriceView } from '../products/entities/product-effective-price.view';

export interface WishlistItemView {
  id: string;
  productVariantId: string;
  productId: string;
  productName: string;
  productImageUrl: string | null;
  unitPriceCents: number;
  effectiveStock: number;
  createdAt: Date;
}

@Injectable()
export class WishlistService {
  constructor(
    @InjectRepository(WishlistItem)
    private readonly wishlistRepository: Repository<WishlistItem>,
    @InjectRepository(ProductVariant)
    private readonly variantRepository: Repository<ProductVariant>,
    @InjectRepository(ProductEffectiveStockView)
    private readonly effectiveStockRepository: Repository<ProductEffectiveStockView>,
    @InjectRepository(ProductEffectivePriceView)
    private readonly effectivePriceRepository: Repository<ProductEffectivePriceView>,
  ) {}

  async findAllForUser(userId: string): Promise<WishlistItemView[]> {
    const items = await this.wishlistRepository.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
    return this.resolveItemViews(items);
  }

  async addItem(
    userId: string,
    productVariantId: string,
  ): Promise<WishlistItemView> {
    const existing = await this.wishlistRepository.findOne({
      where: { userId, productVariantId },
    });
    if (existing) {
      const [view] = await this.resolveItemViews([existing]);
      return view;
    }

    const variant = await this.variantRepository.findOne({
      where: { id: productVariantId },
    });
    if (!variant) {
      throw new NotFoundException('Producto no encontrado.');
    }

    const item = await this.wishlistRepository.save(
      this.wishlistRepository.create({ userId, productVariantId }),
    );
    const [view] = await this.resolveItemViews([item]);
    return view;
  }

  // DELETE idempotente (mismo criterio que CartService.removeItem): borrar
  // algo que ya no está en la wishlist no es un error.
  async removeItem(userId: string, productVariantId: string): Promise<void> {
    await this.wishlistRepository.delete({ userId, productVariantId });
  }

  private async resolveItemViews(
    items: WishlistItem[],
  ): Promise<WishlistItemView[]> {
    if (items.length === 0) return [];

    const variantIds = items.map((i) => i.productVariantId);
    const variants = await this.variantRepository.find({
      where: { id: In(variantIds) },
      relations: { product: { images: true } },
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
        const sortedImages = [...(variant.product.images ?? [])].sort(
          (a, b) => a.position - b.position,
        );
        const productImageUrl: string | null =
          sortedImages.length > 0 ? sortedImages[0].url : null;
        return {
          id: item.id,
          productVariantId: item.productVariantId,
          productId: variant.productId,
          productName: variant.product.name,
          productImageUrl,
          unitPriceCents:
            priceById.get(item.productVariantId)?.effectivePriceCents ??
            variant.priceCents,
          effectiveStock:
            stockById.get(item.productVariantId)?.effectiveStock ??
            variant.stockQuantity,
          createdAt: item.createdAt,
        };
      })
      .filter((view): view is WishlistItemView => view !== null);
  }
}
