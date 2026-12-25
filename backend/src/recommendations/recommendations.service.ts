import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Product } from '../products/entities/product.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { RedisService } from '../cache/redis.service';
import { ProductsService } from '../products/products.service';

// Mismo shape que CartActor (backend/src/cart/cart.service.ts) — se re-declara
// acá en vez de importarlo para que RecommendationsModule no dependa de
// CartModule (ver Global Constraints del plan).
export interface CartActor {
  userId?: string;
  guestCartId?: string;
}

const RECENT_CAP = 30;
const RECENT_TTL_SECONDS = 30 * 24 * 60 * 60;
const FALLBACK_POOL_MULTIPLIER = 3;

@Injectable()
export class RecommendationsService {
  private readonly logger = new Logger(RecommendationsService.name);

  constructor(
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(ProductVariant)
    private readonly variantRepository: Repository<ProductVariant>,
    @InjectRepository(OrderItem)
    private readonly orderItemRepository: Repository<OrderItem>,
    private readonly redis: RedisService,
    private readonly products: ProductsService,
  ) {}

  private actorKey(actor: CartActor): string | null {
    if (actor.userId) return `user:${actor.userId}`;
    if (actor.guestCartId) return `guest:${actor.guestCartId}`;
    return null;
  }

  // Fail-open: vista/carrito son señales de personalización, no deben romper
  // la navegación si Redis falla (mismo criterio que RedisService.getOrSet).
  private async touchRecent(
    actorKey: string,
    productIds: string[],
  ): Promise<void> {
    try {
      const key = `recent:${actorKey}`;
      const now = Date.now();
      for (const productId of productIds) {
        await this.redis.client.zAdd(key, { score: now, value: productId });
      }
      await this.redis.client.zRemRangeByRank(key, 0, -(RECENT_CAP + 1));
      await this.redis.client.expire(key, RECENT_TTL_SECONDS);
    } catch (err) {
      this.logger.warn(
        `No se pudo actualizar recent:${actorKey}: ${(err as Error).message}`,
      );
    }
  }

  async recordView(actor: CartActor, productId: string): Promise<void> {
    const key = this.actorKey(actor);
    if (!key) return;
    await this.touchRecent(key, [productId]);
  }

  // Lee `recent:<actorKey>` (poblado por touchRecent en recordView/
  // recordCartAdd/recordPurchase) sin usarlo como semilla de recomendación
  // — a diferencia de getForYou, acá se devuelven los productos vistos
  // tal cual, más recientes primero (para la pestaña "Historial" de Mi
  // Perfil, mockup historial_techstore_*).
  private async recentIds(actorKey: string, limit: number): Promise<string[]> {
    try {
      const entries = await this.redis.client.zRangeWithScores(
        `recent:${actorKey}`,
        0,
        limit - 1,
        { REV: true },
      );
      return entries.map((e) => e.value);
    } catch (err) {
      this.logger.warn(
        `No se pudo leer recent:${actorKey}: ${(err as Error).message}`,
      );
      return [];
    }
  }

  async getRecentlyViewed(actor: CartActor, limit = 20): Promise<Product[]> {
    const key = this.actorKey(actor);
    if (!key) return [];
    const ids = await this.recentIds(key, limit);
    return this.products.findByIds(ids);
  }

  async clearRecentlyViewed(actor: CartActor): Promise<void> {
    const key = this.actorKey(actor);
    if (!key) return;
    try {
      await this.redis.del(`recent:${key}`);
    } catch (err) {
      this.logger.warn(
        `No se pudo borrar recent:${key}: ${(err as Error).message}`,
      );
    }
  }

  async recordCartAdd(
    actor: CartActor,
    productVariantId: string,
  ): Promise<void> {
    const key = this.actorKey(actor);
    if (!key) return;
    try {
      const variant = await this.variantRepository.findOne({
        where: { id: productVariantId },
        select: { id: true, productId: true },
      });
      if (!variant) return;
      await this.touchRecent(key, [variant.productId]);
    } catch (err) {
      this.logger.warn(`recordCartAdd falló: ${(err as Error).message}`);
    }
  }

  // Llamado solo tras un pago confirmado (checkout exige login, FR-021) — por
  // eso recibe userId directo en vez de CartActor, nunca hay invitado acá.
  async recordPurchase(
    userId: string,
    productVariantIds: string[],
  ): Promise<void> {
    try {
      const variants = await this.variantRepository.find({
        where: { id: In(productVariantIds) },
        select: { id: true, productId: true },
      });
      const productIds = [...new Set(variants.map((v) => v.productId))];
      if (productIds.length === 0) return;

      for (let i = 0; i < productIds.length; i++) {
        await this.redis.client.zIncrBy('popular:global', 1, productIds[i]);
        for (let j = i + 1; j < productIds.length; j++) {
          await this.redis.client.zIncrBy(
            `related:${productIds[i]}`,
            1,
            productIds[j],
          );
          await this.redis.client.zIncrBy(
            `related:${productIds[j]}`,
            1,
            productIds[i],
          );
        }
      }
      await this.touchRecent(`user:${userId}`, productIds);
    } catch (err) {
      this.logger.warn(
        `recordPurchase falló para userId=${userId}: ${(err as Error).message}`,
      );
    }
  }

  private async candidatesByCategoryOrBrand(
    categoryIds: string[],
    brands: string[],
    excludeIds: string[],
    limit: number,
  ): Promise<string[]> {
    if (limit <= 0 || (categoryIds.length === 0 && brands.length === 0))
      return [];

    const qb = this.productRepository
      .createQueryBuilder('product')
      .select('product.id', 'id')
      .orderBy('product.createdAt', 'DESC')
      .take(limit);

    if (excludeIds.length > 0) {
      qb.andWhere('product.id NOT IN (:...excludeIds)', { excludeIds });
    }
    const conditions: string[] = [];
    if (categoryIds.length > 0)
      conditions.push('product.categoryId IN (:...categoryIds)');
    if (brands.length > 0) conditions.push('product.brand IN (:...brands)');
    qb.andWhere(`(${conditions.join(' OR ')})`, { categoryIds, brands });

    const rows = await qb.getRawMany<{ id: string }>();
    return rows.map((r) => r.id);
  }

  private async seedCategoriesAndBrands(
    productIds: string[],
  ): Promise<{ categoryIds: string[]; brands: string[] }> {
    if (productIds.length === 0) return { categoryIds: [], brands: [] };
    const seeds = await this.productRepository.find({
      where: { id: In(productIds) },
      select: { id: true, categoryId: true, brand: true },
    });
    return {
      categoryIds: [...new Set(seeds.map((p) => p.categoryId))],
      brands: [
        ...new Set(seeds.map((p) => p.brand).filter((b): b is string => !!b)),
      ],
    };
  }

  async getRelatedForProducts(
    productIds: string[],
    excludeIds: string[],
    limit: number,
  ): Promise<Product[]> {
    const scoreMap = new Map<string, number>();
    for (const pid of productIds) {
      try {
        const entries = await this.redis.client.zRangeWithScores(
          `related:${pid}`,
          0,
          -1,
          { REV: true },
        );
        for (const entry of entries) {
          scoreMap.set(
            entry.value,
            (scoreMap.get(entry.value) ?? 0) + entry.score,
          );
        }
      } catch (err) {
        this.logger.warn(
          `No se pudo leer related:${pid}: ${(err as Error).message}`,
        );
      }
    }
    for (const id of [...excludeIds, ...productIds]) scoreMap.delete(id);

    const ids = [...scoreMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id);

    // `ids` viene de Redis y puede referenciar productos ya borrados de
    // Postgres (contador huérfano) — se resuelve primero y se completa según
    // el conteo real, no según `ids.length`, o el relleno nunca se activa
    // aunque la sección termine devolviendo menos productos que `limit`.
    let products = await this.products.findByIds(ids.slice(0, limit));

    if (products.length < limit) {
      const { categoryIds, brands } =
        await this.seedCategoriesAndBrands(productIds);
      const fillExclude = [...new Set([...excludeIds, ...productIds, ...ids])];
      const fillerIds = await this.candidatesByCategoryOrBrand(
        categoryIds,
        brands,
        fillExclude,
        (limit - products.length) * FALLBACK_POOL_MULTIPLIER,
      );
      const fillerProducts = await this.products.findByIds(
        fillerIds.slice(0, limit - products.length),
      );
      products = [...products, ...fillerProducts];
    }

    return products;
  }

  async getRelated(productId: string, limit = 8): Promise<Product[]> {
    return this.getRelatedForProducts([productId], [productId], limit);
  }

  private async purchasedProductIds(userId: string): Promise<Set<string>> {
    const rows = await this.orderItemRepository
      .createQueryBuilder('orderItem')
      .innerJoin('orderItem.order', 'order')
      .innerJoin('orderItem.productVariant', 'variant')
      .select('DISTINCT variant.productId', 'productId')
      .where('order.userId = :userId', { userId })
      .getRawMany<{ productId: string }>();
    return new Set(rows.map((r) => r.productId));
  }

  private async popularProductIds(limit: number): Promise<string[]> {
    try {
      const entries = await this.redis.client.zRangeWithScores(
        'popular:global',
        0,
        limit - 1,
        { REV: true },
      );
      return entries.map((e) => e.value);
    } catch (err) {
      this.logger.warn(
        `No se pudo leer popular:global: ${(err as Error).message}`,
      );
      return [];
    }
  }

  // Relleno de Postgres cuando popular:global no alcanza para completar
  // `limit` (catálogo recién desplegado sin compras todavía, o Redis caído) —
  // mismo criterio de fail-open que candidatesByCategoryOrBrand: la sección
  // nunca debe desaparecer por falta de señal, en vez de devolver menos de lo
  // que el catálogo podría ofrecer.
  private async recentCatalogProductIds(
    excludeIds: string[],
    limit: number,
  ): Promise<string[]> {
    if (limit <= 0) return [];
    try {
      const qb = this.productRepository
        .createQueryBuilder('product')
        .select('product.id', 'id')
        .orderBy('product.createdAt', 'DESC')
        .take(limit);
      if (excludeIds.length > 0) {
        qb.andWhere('product.id NOT IN (:...excludeIds)', { excludeIds });
      }
      const rows = await qb.getRawMany<{ id: string }>();
      return rows.map((r) => r.id);
    } catch (err) {
      this.logger.warn(
        `No se pudo leer el relleno de catálogo para for-you: ${(err as Error).message}`,
      );
      return [];
    }
  }

  private async rankByPopularity(
    ids: string[],
    limit: number,
  ): Promise<string[]> {
    if (ids.length === 0) return [];
    let scores = new Map<string, number>();
    try {
      const entries = await this.redis.client.zRangeWithScores(
        'popular:global',
        0,
        -1,
        { REV: true },
      );
      scores = new Map(entries.map((e) => [e.value, e.score]));
    } catch (err) {
      this.logger.warn(
        `No se pudo leer popular:global: ${(err as Error).message}`,
      );
    }
    return [...ids]
      .sort((a, b) => (scores.get(b) ?? 0) - (scores.get(a) ?? 0))
      .slice(0, limit);
  }

  async getForYou(actor: CartActor, limit = 12): Promise<Product[]> {
    const key = this.actorKey(actor);
    let recentIds: string[] = [];
    if (key) {
      try {
        const entries = await this.redis.client.zRangeWithScores(
          `recent:${key}`,
          0,
          9,
          { REV: true },
        );
        recentIds = entries.map((e) => e.value);
      } catch (err) {
        this.logger.warn(
          `No se pudo leer recent:${key}: ${(err as Error).message}`,
        );
      }
    }

    if (recentIds.length === 0) {
      const popularIds = await this.popularProductIds(limit);
      // popular:global puede tener contadores huérfanos de productos ya
      // borrados — se resuelve primero y se completa según el conteo real
      // de productos encontrados, no según popularIds.length, o el relleno
      // nunca se activa aunque falten productos en el resultado final.
      const popularProducts = await this.products.findByIds(popularIds);
      if (popularProducts.length < limit) {
        const fillerIds = await this.recentCatalogProductIds(
          popularIds,
          limit - popularProducts.length,
        );
        const fillerProducts = await this.products.findByIds(fillerIds);
        return [...popularProducts, ...fillerProducts];
      }
      return popularProducts;
    }

    const { categoryIds, brands } =
      await this.seedCategoriesAndBrands(recentIds);
    const purchased = actor.userId
      ? await this.purchasedProductIds(actor.userId)
      : new Set<string>();
    const excludeIds = [...new Set([...recentIds, ...purchased])];

    const candidateIds = await this.candidatesByCategoryOrBrand(
      categoryIds,
      brands,
      excludeIds,
      limit * FALLBACK_POOL_MULTIPLIER,
    );
    const ranked = await this.rankByPopularity(candidateIds, limit);
    return this.products.findByIds(ranked);
  }
}
