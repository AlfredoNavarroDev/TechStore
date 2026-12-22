# Product Recommendations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship "Relacionados" (product page + post-purchase), "Recomendado para ti" (home), and "Te puede interesar" (cart) using Redis sorted-set counters fed by view/cart/purchase events, with Postgres fallback when Redis has no signal.

**Architecture:** New backend module `recommendations/` holds the ranking logic (Redis sorted sets `related:{productId}`, `recent:{actorKey}`, `popular:global`) and a thin read API. Existing flows (`cart.service.ts` `addItem()`, `payments.service.ts` checkout confirmation) call into it with one new line each. All reads degrade to a pure-Postgres fallback if Redis is down — same fail-open contract as the existing catalog cache.

**Tech Stack:** NestJS 11, TypeORM, `redis` v6 (`@redis/client` v5 command surface — camelCase methods, `RedisClientType` already exposed via `RedisService.client`), Next.js 16 App Router, NextAuth, Vitest + Testing Library, Jest e2e + Supertest against the real Neon Postgres / Redis Cloud test instances (this codebase has **no precedent for hand-mocked-repository unit tests** on TypeORM services — `ProductsService`, `CartService`, `PaymentsService` are all verified exclusively via e2e against real data; the one exception is `RedisService` itself, a dependency-free leaf, unit-tested in `backend/src/cache/redis.service.spec.ts`. This plan follows that same split: e2e for anything touching a repository, frontend Vitest unit tests for the API client and components, matching `frontend/lib/__tests__/` and `frontend/components/__tests__/` conventions.)

**Spec:** `docs/superpowers/specs/2026-12-22-product-recommendations-design.md`

## Global Constraints

- Every Redis write/read in the new code must fail-open (try/catch, log via `Logger`, never throw out of `RecommendationsService`) — same contract as `RedisService.getCatalogVersion`/`bumpCatalogVersion`.
- No new Postgres tables/migrations. Redis sorted sets are not snapshotted — acceptable per spec ("Riesgos").
- Reuse `CartActor`-shaped objects (`{ userId?: string; guestCartId?: string }`) everywhere — do not invent a second actor type.
- `RecommendationsModule` must not import `CartModule` (would create a cycle, since `CartModule` imports `RecommendationsModule` for the add-to-cart hook). Cart-specific composition (reading the current cart, mapping variant→product) lives in `CartService`, not in `RecommendationsService`.
- All new backend list endpoints return `Product[]` in the exact shape `ProductsService.findById`/`findAll` already return (`category`, `variants[].effectiveStock`, `variants[].effectivePriceCents` attached) so the frontend renders them with the existing `<ProductCard>` unchanged.
- Seeded catalog fixtures used throughout the e2e tasks (from `backend/src/database/migrations/1787199286289-CatalogSeed.ts`, T033): category `Laptops` = `a3f1c8e2-1111-4a11-8a11-000000000001`, category `Periféricos` = `a3f1c8e2-1111-4a11-8a11-000000000002`; product Laptop = `a3f1c8e2-2222-4a22-8a22-000000000001` (category Laptops); product Periférico/Mouse = `a3f1c8e2-2222-4a22-8a22-000000000002` (category Periféricos); variant `a3f1c8e2-3333-4a33-8a33-000000000002` = Laptop Pro 14" (low stock, 5 units, belongs to the Laptop product — already used as `LOW_STOCK_VARIANT_ID` in `backend/test/checkout.e2e-spec.ts`); variant `a3f1c8e2-3333-4a33-8a33-000000000003` = Mouse negro (ample stock, 50 units, belongs to the Periférico product — already used as `AMPLE_STOCK_VARIANT_ID`). These two variants belong to two different products in two different categories — exactly what's needed to test a cross-product `related:{id}` pair.

## Deviations from the spec (discovered while planning — flagging for visibility, not re-approval)

1. **Cart-suggestions endpoint moved**: spec said `GET /recommendations/cart-suggestions`. Implementing it there would require `RecommendationsModule` to depend on `CartModule` for `CartService.getCart()`, which already depends on `RecommendationsModule` → cycle. Fix: the endpoint lives at `GET /cart/suggestions` in the existing `CartController`, calling a new `CartService.getSuggestions()` that composes `getCart()` (local) + `RecommendationsService.getRelatedForProducts()` (generic, no cart knowledge needed). Same behavior, no new dependency direction.
2. **Cart-add no longer writes to `related:{id}`**: computing a real "added to cart together" pair would require `CartService.addItem()` to fetch the *rest* of the current cart before calling into recommendations — extra query, extra coupling, for a weak signal. `recordCartAdd` now only refreshes `recent:{actorKey}` (personalization signal). `related:{id}` is purchase-only co-occurrence (`+1` per pair per order — dropped the spec's `+3`/`+1` weighting since there's only one source now).
3. **Post-purchase surface reuses "para ti", not "relacionados"**: `app/(shop)/orders/confirmation/page.tsx` only has a Stripe `session_id` query param today — no `orderId` or purchased product ids are available there (the Order is created async by the Stripe webhook; see the comment at the top of that file). Rather than build an order-lookup-by-session endpoint (out of scope here), the confirmation page calls the same `GET /recommendations/for-you` the home page uses — it already reflects the purchase just recorded, since checkout always requires login (FR-021) so there's always a `userId` to key off.

---

### Task 1: Recommendations read API — `ProductsService.findByIds`, `RecommendationsService`, `RecommendationsModule`, `RecommendationsController`

**Files:**
- Modify: `backend/src/products/products.service.ts`
- Create: `backend/src/recommendations/recommendations.service.ts`
- Create: `backend/src/recommendations/recommendations.module.ts`
- Create: `backend/src/recommendations/recommendations.controller.ts`
- Create: `backend/src/recommendations/dto/record-view.dto.ts`
- Modify: `backend/src/app.module.ts`
- Test: `backend/test/recommendations.e2e-spec.ts`

**Interfaces:**
- Produces (used by Task 2, Task 3, and the frontend in Task 4):
  - `ProductsService.findByIds(ids: string[]): Promise<Product[]>` — hydrates a list of product ids into full `Product` entities, preserving input order, dropping ids that don't exist.
  - `RecommendationsService.recordView(actor: CartActor, productId: string): Promise<void>`
  - `RecommendationsService.recordCartAdd(actor: CartActor, productVariantId: string): Promise<void>`
  - `RecommendationsService.recordPurchase(userId: string, productVariantIds: string[]): Promise<void>`
  - `RecommendationsService.getRelated(productId: string, limit?: number): Promise<Product[]>`
  - `RecommendationsService.getForYou(actor: CartActor, limit?: number): Promise<Product[]>`
  - `RecommendationsService.getRelatedForProducts(productIds: string[], excludeIds: string[], limit: number): Promise<Product[]>`
  - `export interface CartActor { userId?: string; guestCartId?: string }`, re-declared in `recommendations.service.ts` with the exact same shape as `backend/src/cart/cart.service.ts`'s `CartActor` (kept separate so `RecommendationsModule` never imports `CartModule` — see Global Constraints).
  - HTTP: `POST /api/v1/recommendations/view`, `GET /api/v1/recommendations/related/:productId`, `GET /api/v1/recommendations/for-you`.

- [ ] **Step 1: Write the failing e2e tests**

Create `backend/test/recommendations.e2e-spec.ts`:

```typescript
import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { RedisService } from '../src/cache/redis.service';

interface ProductBody {
  id: string;
  name: string;
}

// Ids sembrados por CatalogSeed1787199286289 (T033) — ver "Global Constraints"
// del plan para el resto del fixture (categorías, variantes).
const LAPTOP_PRODUCT_ID = 'a3f1c8e2-2222-4a22-8a22-000000000001';
const PERIFERICO_PRODUCT_ID = 'a3f1c8e2-2222-4a22-8a22-000000000002';

jest.setTimeout(30_000);

describe('Recommendations (e2e)', () => {
  let app: INestApplication<App>;
  let redis: RedisService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api', { exclude: ['health'] });
    app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
    redis = moduleFixture.get(RedisService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /api/v1/recommendations/view no requiere auth ni guestCartId y responde 201', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/recommendations/view')
      .set('x-guest-cart-id', 'e2e-reco-guest-view')
      .send({ productId: LAPTOP_PRODUCT_ID })
      .expect(201);
  });

  it('POST /api/v1/recommendations/view con productId inválido (no UUID) responde 400', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/recommendations/view')
      .send({ productId: 'not-a-uuid' })
      .expect(400);
  });

  it('GET /api/v1/recommendations/related/:productId refleja un score sembrado en related:{id}', async () => {
    await redis.del(`related:${LAPTOP_PRODUCT_ID}`);
    await redis.client.zIncrBy(`related:${LAPTOP_PRODUCT_ID}`, 5, PERIFERICO_PRODUCT_ID);

    const res = await request(app.getHttpServer())
      .get(`/api/v1/recommendations/related/${LAPTOP_PRODUCT_ID}`)
      .expect(200);

    const body = res.body as ProductBody[];
    expect(body.map((p) => p.id)).toContain(PERIFERICO_PRODUCT_ID);

    await redis.del(`related:${LAPTOP_PRODUCT_ID}`);
  });

  it('GET /api/v1/recommendations/related/:productId sin pares cae al fallback por categoría (siempre 200)', async () => {
    await redis.del(`related:${LAPTOP_PRODUCT_ID}`);
    const res = await request(app.getHttpServer())
      .get(`/api/v1/recommendations/related/${LAPTOP_PRODUCT_ID}`)
      .expect(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('GET /api/v1/recommendations/related/:productId con id que no es UUID responde 400', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/recommendations/related/not-a-uuid')
      .expect(400);
  });

  it('GET /api/v1/recommendations/for-you para un invitado nuevo (sin recent) responde 200 con una lista', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/recommendations/for-you')
      .set('x-guest-cart-id', 'e2e-reco-guest-brand-new')
      .expect(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('GET /api/v1/recommendations/for-you respeta el parámetro limit', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/recommendations/for-you?limit=1')
      .set('x-guest-cart-id', 'e2e-reco-guest-limit')
      .expect(200);
    expect((res.body as ProductBody[]).length).toBeLessThanOrEqual(1);
  });
});
```

- [ ] **Step 2: Run, confirm it fails**

Run: `cd backend && npm run test:e2e -- recommendations.e2e-spec.ts`
Expected: FAIL — 404s (routes don't exist yet).

- [ ] **Step 3: Implement `ProductsService.findByIds`**

In `backend/src/products/products.service.ts`, add after `findByIdUncached` (after the existing closing brace around line 174):

```typescript
  async findByIds(ids: string[]): Promise<Product[]> {
    if (ids.length === 0) return [];
    const items = await this.productRepository.find({
      where: { id: In(ids) },
      relations: { category: true, variants: true, images: true },
    });
    items.forEach((item) =>
      item.images.sort((a, b) => a.position - b.position),
    );
    const itemsById = new Map(items.map((item) => [item.id, item]));
    const data = ids
      .map((id) => itemsById.get(id))
      .filter((item): item is Product => item !== undefined);
    await this.attachEffectiveStock(data);
    await this.attachEffectivePrice(data);
    return data;
  }
```

- [ ] **Step 4: Implement `RecommendationsService`**

Create `backend/src/recommendations/recommendations.service.ts`:

```typescript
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
  private async touchRecent(actorKey: string, productIds: string[]): Promise<void> {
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

  async recordCartAdd(actor: CartActor, productVariantId: string): Promise<void> {
    const key = this.actorKey(actor);
    if (!key) return;
    try {
      const variant = await this.variantRepository.findOne({
        where: { id: productVariantId },
        select: ['id', 'productId'],
      });
      if (!variant) return;
      await this.touchRecent(key, [variant.productId]);
    } catch (err) {
      this.logger.warn(`recordCartAdd falló: ${(err as Error).message}`);
    }
  }

  // Llamado solo tras un pago confirmado (checkout exige login, FR-021) — por
  // eso recibe userId directo en vez de CartActor, nunca hay invitado acá.
  async recordPurchase(userId: string, productVariantIds: string[]): Promise<void> {
    try {
      const variants = await this.variantRepository.find({
        where: { id: In(productVariantIds) },
        select: ['id', 'productId'],
      });
      const productIds = [...new Set(variants.map((v) => v.productId))];
      if (productIds.length === 0) return;

      for (let i = 0; i < productIds.length; i++) {
        await this.redis.client.zIncrBy('popular:global', 1, productIds[i]);
        for (let j = i + 1; j < productIds.length; j++) {
          await this.redis.client.zIncrBy(`related:${productIds[i]}`, 1, productIds[j]);
          await this.redis.client.zIncrBy(`related:${productIds[j]}`, 1, productIds[i]);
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
    if (limit <= 0 || (categoryIds.length === 0 && brands.length === 0)) return [];

    const qb = this.productRepository
      .createQueryBuilder('product')
      .select('product.id', 'id')
      .orderBy('product.createdAt', 'DESC')
      .take(limit);

    if (excludeIds.length > 0) {
      qb.andWhere('product.id NOT IN (:...excludeIds)', { excludeIds });
    }
    const conditions: string[] = [];
    if (categoryIds.length > 0) conditions.push('product.categoryId IN (:...categoryIds)');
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
      select: ['id', 'categoryId', 'brand'],
    });
    return {
      categoryIds: [...new Set(seeds.map((p) => p.categoryId))],
      brands: [...new Set(seeds.map((p) => p.brand).filter((b): b is string => !!b))],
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
          scoreMap.set(entry.value, (scoreMap.get(entry.value) ?? 0) + entry.score);
        }
      } catch (err) {
        this.logger.warn(`No se pudo leer related:${pid}: ${(err as Error).message}`);
      }
    }
    for (const id of [...excludeIds, ...productIds]) scoreMap.delete(id);

    let ids = [...scoreMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([id]) => id);

    if (ids.length < limit) {
      const { categoryIds, brands } = await this.seedCategoriesAndBrands(productIds);
      const fillExclude = [...new Set([...excludeIds, ...productIds, ...ids])];
      const fillerIds = await this.candidatesByCategoryOrBrand(
        categoryIds,
        brands,
        fillExclude,
        (limit - ids.length) * FALLBACK_POOL_MULTIPLIER,
      );
      ids = [...ids, ...fillerIds];
    }

    return this.products.findByIds(ids.slice(0, limit));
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
      this.logger.warn(`No se pudo leer popular:global: ${(err as Error).message}`);
      return [];
    }
  }

  private async rankByPopularity(ids: string[], limit: number): Promise<string[]> {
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
      this.logger.warn(`No se pudo leer popular:global: ${(err as Error).message}`);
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
        this.logger.warn(`No se pudo leer recent:${key}: ${(err as Error).message}`);
      }
    }

    if (recentIds.length === 0) {
      return this.products.findByIds(await this.popularProductIds(limit));
    }

    const { categoryIds, brands } = await this.seedCategoriesAndBrands(recentIds);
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
```

- [ ] **Step 5: Implement the DTO, controller, and module**

Create `backend/src/recommendations/dto/record-view.dto.ts`:

```typescript
import { IsUUID } from 'class-validator';

export class RecordViewDto {
  @IsUUID()
  productId: string;
}
```

Create `backend/src/recommendations/recommendations.controller.ts`:

```typescript
import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { RecommendationsService } from './recommendations.service';
import { RecordViewDto } from './dto/record-view.dto';
import { Public } from '../common/decorators/public.decorator';
import { OptionalJwtAuthGuard } from '../common/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { JwtPayload } from '../common/types/jwt-payload.interface';
import { Product } from '../products/entities/product.entity';

const GUEST_CART_HEADER = 'x-guest-cart-id';

class LimitQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}

@Controller({ path: 'recommendations', version: '1' })
@Public()
@UseGuards(OptionalJwtAuthGuard)
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationsService) {}

  private toActor(user: JwtPayload | undefined, guestCartId: string | undefined) {
    return user?.sub
      ? { userId: user.sub }
      : { guestCartId: guestCartId || undefined };
  }

  @Post('view')
  async recordView(
    @CurrentUser() user: JwtPayload | undefined,
    @Headers(GUEST_CART_HEADER) guestCartId: string | undefined,
    @Body() dto: RecordViewDto,
  ): Promise<void> {
    await this.recommendations.recordView(this.toActor(user, guestCartId), dto.productId);
  }

  @Get('related/:productId')
  getRelated(
    @Param('productId', ParseUUIDPipe) productId: string,
    @Query() query: LimitQueryDto,
  ): Promise<Product[]> {
    return this.recommendations.getRelated(productId, query.limit ?? 8);
  }

  @Get('for-you')
  getForYou(
    @CurrentUser() user: JwtPayload | undefined,
    @Headers(GUEST_CART_HEADER) guestCartId: string | undefined,
    @Query() query: LimitQueryDto,
  ): Promise<Product[]> {
    return this.recommendations.getForYou(this.toActor(user, guestCartId), query.limit ?? 12);
  }
}
```

Create `backend/src/recommendations/recommendations.module.ts`:

```typescript
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from '../products/entities/product.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { ProductsModule } from '../products/products.module';
import { RecommendationsService } from './recommendations.service';
import { RecommendationsController } from './recommendations.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([Product, ProductVariant, OrderItem]),
    ProductsModule,
  ],
  controllers: [RecommendationsController],
  providers: [RecommendationsService],
  exports: [RecommendationsService],
})
export class RecommendationsModule {}
```

In `backend/src/app.module.ts`, add the import `import { RecommendationsModule } from './recommendations/recommendations.module';` and add `RecommendationsModule` to the `imports` array (next to `PromotionsModule`).

- [ ] **Step 6: Run, confirm it passes**

Run: `cd backend && npm run test:e2e -- recommendations.e2e-spec.ts`
Expected: PASS.

- [ ] **Step 7: Run the full backend e2e suite to catch regressions**

Run: `cd backend && npm test && npm run test:e2e`
Expected: all green (plus the new spec).

- [ ] **Step 8: Commit**

```bash
git add backend/src/products/products.service.ts backend/src/recommendations backend/src/app.module.ts backend/test/recommendations.e2e-spec.ts
git commit -m "feat(backend): add recommendations read API (related, for-you)"
```

---

### Task 2: Hook `recordPurchase` into checkout confirmation

**Files:**
- Modify: `backend/src/payments/payments.service.ts`
- Modify: `backend/src/payments/payments.module.ts`
- Modify: `backend/test/checkout.e2e-spec.ts`

**Interfaces:**
- Consumes: `RecommendationsService.recordPurchase(userId: string, productVariantIds: string[]): Promise<void>` (Task 1).

There's no existing e2e coverage of the Stripe *webhook* path at all (`checkout.e2e-spec.ts` only tests `POST /checkout`, which creates the Stripe session — it never simulates `checkout.session.completed`). Rather than invent signature verification against a real/fake Stripe payload, this test calls `PaymentsService.confirmCheckoutSession()` directly with a minimal hand-built object — exactly the technique `backend/src/payments/payments.controller.ts`'s webhook handler uses after it has already verified the signature, so this is testing the real confirmation logic, just skipping the HTTP+signature layer around it (consistent with how `checkout.e2e-spec.ts`'s second `describe` block already overrides `StripeService` to avoid hitting real Stripe).

- [ ] **Step 1: Write the failing test**

In `backend/test/checkout.e2e-spec.ts`, add to the imports at the top:

```typescript
import Stripe from 'stripe';
import { PaymentsService } from '../src/payments/payments.service';
import { RedisService } from '../src/cache/redis.service';
```

In the first `describe('Checkout (e2e)', ...)` block, add two new fields and grab them in the existing `beforeAll` (next to `dataSource = app.get(DataSource);`):

```typescript
  let paymentsService: PaymentsService;
  let redis: RedisService;
```

```typescript
    paymentsService = moduleFixture.get(PaymentsService);
    redis = moduleFixture.get(RedisService);
```

Then add the test itself, inside the same `describe` block:

```typescript
  it('tras confirmar el pago, related:{id} suma el par de productos comprados y popular:global crece (hook de recomendaciones)', async () => {
    const email = uniqueEmail();
    const registerRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password: 'Str0ngPass!', name: 'Test User' })
      .expect(201);
    const accessToken = (registerRes.body as TokenPairBody).accessToken;
    const userRows = await dataSource.query<{ id: string }[]>(
      'SELECT id FROM "user" WHERE email = $1',
      [email],
    );
    const userId = userRows[0].id;

    const cart = await addItem(accessToken, LOW_STOCK_VARIANT_ID, 1);
    await addItem(accessToken, AMPLE_STOCK_VARIANT_ID, 1);

    const laptopRows = await dataSource.query<{ product_id: string }[]>(
      'SELECT product_id FROM product_variant WHERE id = $1',
      [LOW_STOCK_VARIANT_ID],
    );
    const mouseRows = await dataSource.query<{ product_id: string }[]>(
      'SELECT product_id FROM product_variant WHERE id = $1',
      [AMPLE_STOCK_VARIANT_ID],
    );
    const laptopProductId = laptopRows[0].product_id;
    const mouseProductId = mouseRows[0].product_id;

    await redis.del(`related:${laptopProductId}`);
    await redis.del(`related:${mouseProductId}`);
    const popularBefore =
      (await redis.client.zScore('popular:global', laptopProductId)) ?? 0;

    const fakeSession = {
      id: `e2e-confirm-${Date.now()}`,
      payment_status: 'paid',
      amount_total: 100,
      metadata: { cartId: cart.id, userId, fulfillmentType: 'DELIVERY' },
    } as unknown as Stripe.Checkout.Session;
    await paymentsService.confirmCheckoutSession(fakeSession);

    const relatedScore = await redis.client.zScore(
      `related:${laptopProductId}`,
      mouseProductId,
    );
    expect(relatedScore).toBe(1);
    const popularAfter = await redis.client.zScore('popular:global', laptopProductId);
    expect(popularAfter).toBe(popularBefore + 1);

    await redis.del(`related:${laptopProductId}`);
    await redis.del(`related:${mouseProductId}`);
  }, 20_000);
```

- [ ] **Step 2: Run, confirm it fails**

Run: `cd backend && npm run test:e2e -- checkout.e2e-spec.ts`
Expected: FAIL — `relatedScore` is `null` (nothing increments `related:*` yet).

- [ ] **Step 3: Wire the hook**

In `backend/src/payments/payments.module.ts`:

```typescript
import { RecommendationsModule } from '../recommendations/recommendations.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Payment, Order, OrderItem]),
    RecommendationsModule,
  ],
  controllers: [PaymentsController],
  providers: [StripeService, PaymentsService],
  exports: [StripeService],
})
export class PaymentsModule {}
```

In `backend/src/payments/payments.service.ts`:
1. Add the import: `import { RecommendationsService } from '../recommendations/recommendations.service';`
2. Add `private readonly recommendations: RecommendationsService,` to the constructor, after `private readonly redis: RedisService,`.
3. Right after the existing `await this.redis.bumpCatalogVersion();` line (inside the `try` block, right before the closing `} catch (error) {`), add:

```typescript
      await this.recommendations.recordPurchase(
        userId,
        cartItems.map((item) => item.productVariantId),
      );
```

- [ ] **Step 4: Run, confirm it passes**

Run: `cd backend && npm run test:e2e -- checkout.e2e-spec.ts`
Expected: PASS.

- [ ] **Step 5: Run the full backend e2e suite**

Run: `cd backend && npm run test:e2e`
Expected: all green.

- [ ] **Step 6: Commit**

```bash
git add backend/src/payments/payments.service.ts backend/src/payments/payments.module.ts backend/test/checkout.e2e-spec.ts
git commit -m "feat(backend): record purchase co-occurrence on confirmed checkout"
```

---

### Task 3: Hook `recordCartAdd` into `addItem()` + `GET /cart/suggestions`

**Files:**
- Modify: `backend/src/cart/cart.service.ts`
- Modify: `backend/src/cart/cart.controller.ts`
- Modify: `backend/src/cart/cart.module.ts`
- Modify: `backend/test/checkout.e2e-spec.ts` (same describe block Task 2 extended — reuses its `redis`, `dataSource`, `registerUser`, `addItem` already in scope from Task 2)

**Interfaces:**
- Consumes: `RecommendationsService.recordCartAdd`, `RecommendationsService.getRelatedForProducts` (Task 1).
- Produces: `CartService.getSuggestions(actor: CartActor, limit?: number): Promise<Product[]>`; `GET /api/v1/cart/suggestions`.

- [ ] **Step 1: Write the failing tests**

Add to the same `describe('Checkout (e2e)', ...)` block in `backend/test/checkout.e2e-spec.ts` (it already has `paymentsService`/`redis`/`dataSource`/`registerUser`/`addItem` in scope from Task 2):

```typescript
  it('POST /api/v1/cart/items actualiza recent:user:{id} con el producto agregado', async () => {
    const email = uniqueEmail();
    const registerRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ email, password: 'Str0ngPass!', name: 'Test User' })
      .expect(201);
    const accessToken = (registerRes.body as TokenPairBody).accessToken;
    const userRows = await dataSource.query<{ id: string }[]>(
      'SELECT id FROM "user" WHERE email = $1',
      [email],
    );
    const userId = userRows[0].id;
    const mouseRows = await dataSource.query<{ product_id: string }[]>(
      'SELECT product_id FROM product_variant WHERE id = $1',
      [AMPLE_STOCK_VARIANT_ID],
    );
    const mouseProductId = mouseRows[0].product_id;

    await redis.del(`recent:user:${userId}`);
    await addItem(accessToken, AMPLE_STOCK_VARIANT_ID, 1);

    const score = await redis.client.zScore(`recent:user:${userId}`, mouseProductId);
    expect(score).not.toBeNull();

    await redis.del(`recent:user:${userId}`);
  });

  it('GET /api/v1/cart/suggestions refleja related:{id} del producto que está en el carrito', async () => {
    const accessToken = await registerUser();
    await addItem(accessToken, LOW_STOCK_VARIANT_ID, 1);

    const laptopRows = await dataSource.query<{ product_id: string }[]>(
      'SELECT product_id FROM product_variant WHERE id = $1',
      [LOW_STOCK_VARIANT_ID],
    );
    const mouseRows = await dataSource.query<{ product_id: string }[]>(
      'SELECT product_id FROM product_variant WHERE id = $1',
      [AMPLE_STOCK_VARIANT_ID],
    );
    const laptopProductId = laptopRows[0].product_id;
    const mouseProductId = mouseRows[0].product_id;

    await redis.del(`related:${laptopProductId}`);
    await redis.client.zIncrBy(`related:${laptopProductId}`, 3, mouseProductId);

    const res = await request(app.getHttpServer())
      .get('/api/v1/cart/suggestions')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect((res.body as { id: string }[]).map((p) => p.id)).toContain(mouseProductId);

    await redis.del(`related:${laptopProductId}`);
  });

  it('GET /api/v1/cart/suggestions responde [] si el carrito está vacío', async () => {
    const accessToken = await registerUser();
    const res = await request(app.getHttpServer())
      .get('/api/v1/cart/suggestions')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(res.body).toEqual([]);
  });
```

- [ ] **Step 2: Run, confirm they fail**

Run: `cd backend && npm run test:e2e -- checkout.e2e-spec.ts`
Expected: FAIL — `recent:user:{id}` score is `null`; `/cart/suggestions` is a 404.

- [ ] **Step 3: Implement**

In `backend/src/cart/cart.service.ts`:
1. Add imports: `import { RecommendationsService } from '../recommendations/recommendations.service';` and `import { Product } from '../products/entities/product.entity';`
2. Add `private readonly recommendations: RecommendationsService,` to the constructor, after `private readonly couponsService: CouponsService,`.
3. In `addItem()`, add one line right before each of the two success-path returns:
   - Authenticated branch: immediately before `return this.buildDbCartView(cart);` at the end of the `if (actor.userId)` block, add `await this.recommendations.recordCartAdd(actor, productVariantId);`.
   - Guest branch: immediately before `return this.buildGuestCartView(guestCartId, items);` at the end of the method, add the same line. (Both insertion points are only reached after the stock assertion already succeeded, so no extra guard is needed.)
4. Add the new method near the bottom of the class, before `guestCartKey`:

```typescript
  async getSuggestions(actor: CartActor, limit = 8): Promise<Product[]> {
    const cart = await this.getCart(actor);
    if (cart.items.length === 0) return [];

    const variants = await this.variantRepository.find({
      where: { id: In(cart.items.map((item) => item.productVariantId)) },
    });
    const productIds = [...new Set(variants.map((v) => v.productId))];
    return this.recommendations.getRelatedForProducts(productIds, productIds, limit);
  }
```

In `backend/src/cart/cart.module.ts`:

```typescript
import { RecommendationsModule } from '../recommendations/recommendations.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Cart,
      CartItem,
      StockHold,
      ProductVariant,
      ProductEffectiveStockView,
    ]),
    PaymentsModule,
    CouponsModule,
    RecommendationsModule,
  ],
  controllers: [CartController, CartCouponController, CheckoutController],
  providers: [CartService, CheckoutService],
  exports: [CartService],
})
export class CartModule {}
```

In `backend/src/cart/cart.controller.ts`, add the endpoint (after `getCart`, before `addItem`):

```typescript
  @Get('suggestions')
  getSuggestions(
    @CurrentUser() user: JwtPayload | undefined,
    @Headers(GUEST_CART_HEADER) guestCartId: string | undefined,
  ) {
    return this.cartService.getSuggestions(this.toActor(user, guestCartId));
  }
```

- [ ] **Step 4: Run, confirm they pass**

Run: `cd backend && npm run test:e2e -- checkout.e2e-spec.ts`
Expected: PASS.

- [ ] **Step 5: Run the full backend unit + e2e suite**

Run: `cd backend && npm test && npm run test:e2e`
Expected: all green.

- [ ] **Step 6: Commit**

```bash
git add backend/src/cart backend/test/checkout.e2e-spec.ts
git commit -m "feat(backend): record cart-add signal and add GET /cart/suggestions"
```

---

### Task 4: Frontend `recommendations-client.ts`

**Files:**
- Modify: `frontend/lib/cart-client.ts` (export the existing `actorHeaders` helper — no behavior change)
- Create: `frontend/lib/recommendations-client.ts`
- Test: `frontend/lib/__tests__/recommendations-client.test.ts`

**Interfaces:**
- Consumes: `CartActor` + `actorHeaders` from `frontend/lib/cart-client.ts`; `Product` from `frontend/lib/api-client.ts`.
- Produces: `getRelatedProducts(productId: string, limit?: number): Promise<Product[]>`, `getForYouProducts(actor: CartActor, limit?: number): Promise<Product[]>`, `getCartSuggestions(actor: CartActor, limit?: number): Promise<Product[]>`, `recordProductView(actor: CartActor, productId: string): Promise<void>` — consumed by Tasks 5-8.

- [ ] **Step 1: Export `actorHeaders`**

In `frontend/lib/cart-client.ts`, change `function actorHeaders(...)` to `export function actorHeaders(...)`. No new test for this one-line change — it's exercised transitively by every test in Step 3.

- [ ] **Step 2: Write the failing test**

Create `frontend/lib/__tests__/recommendations-client.test.ts`:

```typescript
import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  getRelatedProducts,
  getForYouProducts,
  getCartSuggestions,
  recordProductView,
} from "../recommendations-client";
import type { Product } from "../api-client";

const sampleProduct: Product = {
  id: "p1",
  name: "Mouse",
  description: null,
  brand: null,
  category: { id: "c1", name: "Periféricos", slug: "perifericos" },
  images: [],
  variants: [],
};

describe("recommendations-client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("getRelatedProducts hace GET /recommendations/related/:id y parsea la lista", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([sampleProduct]),
    }) as unknown as typeof fetch;

    const result = await getRelatedProducts("p1", 8);

    expect(result).toEqual([sampleProduct]);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/recommendations/related/p1?limit=8"),
      expect.objectContaining({ cache: "no-store" }),
    );
  });

  it("getRelatedProducts retorna [] si la respuesta no es ok (nunca rompe la sección)", async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 500 }) as unknown as typeof fetch;
    expect(await getRelatedProducts("p1")).toEqual([]);
  });

  it("getForYouProducts manda el header de invitado cuando el actor no está logueado", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    }) as unknown as typeof fetch;

    await getForYouProducts({ guestCartId: "g1" }, 12);

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/recommendations/for-you?limit=12"),
      expect.objectContaining({
        headers: expect.objectContaining({ "x-guest-cart-id": "g1" }),
      }),
    );
  });

  it("getCartSuggestions hace GET /cart/suggestions", async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    }) as unknown as typeof fetch;

    await getCartSuggestions({ accessToken: "tok" });

    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/cart/suggestions"),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer tok" }),
      }),
    );
  });

  it("recordProductView hace POST /recommendations/view y traga errores de red sin lanzar", async () => {
    global.fetch = vi.fn().mockRejectedValue(new Error("network down"));
    await expect(recordProductView({}, "p1")).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/recommendations/view"),
      expect.objectContaining({ method: "POST" }),
    );
  });
});
```

- [ ] **Step 3: Run, confirm it fails**

Run: `cd frontend && npx vitest run lib/__tests__/recommendations-client.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 4: Implement**

Create `frontend/lib/recommendations-client.ts`:

```typescript
import { actorHeaders, type CartActor } from "./cart-client";
import type { Product } from "./api-client";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001/api/v1";

// Las 3 secciones de lectura nunca deben romper la página que las muestra si
// el backend falla — se degradan a lista vacía en vez de lanzar (fail-open
// también del lado del frontend, espejo del fail-open de RecommendationsService).
async function safeProductList(res: Response): Promise<Product[]> {
  if (!res.ok) return [];
  try {
    return (await res.json()) as Product[];
  } catch {
    return [];
  }
}

export async function getRelatedProducts(productId: string, limit = 8): Promise<Product[]> {
  const res = await fetch(`${API_URL}/recommendations/related/${productId}?limit=${limit}`, {
    cache: "no-store",
  });
  return safeProductList(res);
}

export async function getForYouProducts(actor: CartActor, limit = 12): Promise<Product[]> {
  const res = await fetch(`${API_URL}/recommendations/for-you?limit=${limit}`, {
    headers: actorHeaders(actor),
    cache: "no-store",
  });
  return safeProductList(res);
}

export async function getCartSuggestions(actor: CartActor, limit = 8): Promise<Product[]> {
  const res = await fetch(`${API_URL}/cart/suggestions?limit=${limit}`, {
    headers: actorHeaders(actor),
    cache: "no-store",
  });
  return safeProductList(res);
}

// Fire-and-forget desde la página de producto — si falla, no debe afectar la
// navegación del usuario (es solo una señal de personalización).
export async function recordProductView(actor: CartActor, productId: string): Promise<void> {
  try {
    await fetch(`${API_URL}/recommendations/view`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...actorHeaders(actor) },
      body: JSON.stringify({ productId }),
    });
  } catch {
    // intencional — ver comentario arriba
  }
}
```

- [ ] **Step 5: Run, confirm it passes**

Run: `cd frontend && npx vitest run lib/__tests__/recommendations-client.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add frontend/lib/cart-client.ts frontend/lib/recommendations-client.ts frontend/lib/__tests__/recommendations-client.test.ts
git commit -m "feat(frontend): add recommendations API client"
```

---

### Task 5: Product page — "Relacionados" + view tracking

**Files:**
- Modify: `frontend/app/(shop)/products/[id]/page.tsx`
- Create: `frontend/app/(shop)/products/[id]/components/related-products.tsx`
- Create: `frontend/app/(shop)/products/[id]/components/record-view.tsx`
- Test: `frontend/app/(shop)/products/[id]/components/__tests__/related-products.test.tsx`
- Test: `frontend/app/(shop)/products/[id]/components/__tests__/record-view.test.tsx`

**Interfaces:**
- Consumes: `getRelatedProducts`, `recordProductView` (Task 4), `ProductCard` (`frontend/components/product-card.tsx`), `CartActor` + `useSession` (same pattern as `VariantSelector`).

- [ ] **Step 1: Write the failing tests**

Create `frontend/app/(shop)/products/[id]/components/__tests__/related-products.test.tsx`:

```typescript
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { RelatedProducts } from "../related-products";
import type { Product } from "@/lib/api-client";

const product: Product = {
  id: "p1",
  name: "Teclado mecánico",
  description: null,
  brand: null,
  category: { id: "c1", name: "Periféricos", slug: "perifericos" },
  images: [],
  variants: [],
};

describe("RelatedProducts", () => {
  it("no renderiza nada si la lista viene vacía", () => {
    const { container } = render(<RelatedProducts products={[]} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("renderiza un ProductCard por cada producto relacionado", () => {
    render(<RelatedProducts products={[product]} />);
    expect(screen.getByRole("heading", { name: "Teclado mecánico" })).toBeInTheDocument();
  });

  it("muestra el título de la sección cuando hay productos", () => {
    render(<RelatedProducts products={[product]} />);
    expect(screen.getByRole("heading", { name: "Relacionados", level: 2 })).toBeInTheDocument();
  });
});
```

Create `frontend/app/(shop)/products/[id]/components/__tests__/record-view.test.tsx`:

```typescript
import { describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { RecordView } from "../record-view";

const useSessionMock = vi.fn();
vi.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
}));
const recordProductViewMock = vi.fn().mockResolvedValue(undefined);
vi.mock("@/lib/recommendations-client", () => ({
  recordProductView: (...args: unknown[]) => recordProductViewMock(...args),
}));

describe("RecordView", () => {
  it("llama recordProductView al montar, con el actor invitado si no hay sesión", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    render(<RecordView productId="p1" />);
    expect(recordProductViewMock).toHaveBeenCalledWith({}, "p1");
  });

  it("usa el accessToken cuando hay sesión autenticada", () => {
    useSessionMock.mockReturnValue({
      data: { accessToken: "tok" },
      status: "authenticated",
    });
    render(<RecordView productId="p1" />);
    expect(recordProductViewMock).toHaveBeenCalledWith({ accessToken: "tok" }, "p1");
  });

  it("no renderiza nada visible (componente puramente de side-effect)", () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    const { container } = render(<RecordView productId="p1" />);
    expect(container).toBeEmptyDOMElement();
  });
});
```

- [ ] **Step 2: Run, confirm they fail**

Run: `cd frontend && npx vitest run "app/(shop)/products/[id]/components/__tests__/related-products.test.tsx" "app/(shop)/products/[id]/components/__tests__/record-view.test.tsx"`
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement**

Create `frontend/app/(shop)/products/[id]/components/related-products.tsx`:

```typescript
import type { Product } from "@/lib/api-client";
import { ProductCard } from "@/components/product-card";

export function RelatedProducts({ products }: { products: Product[] }) {
  if (products.length === 0) return null;

  return (
    <section className="mx-auto mt-16 w-full max-w-5xl px-6">
      <h2 className="text-xl font-semibold text-foreground">Relacionados</h2>
      <ul className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-4">
        {products.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </section>
  );
}
```

Create `frontend/app/(shop)/products/[id]/components/record-view.tsx`:

```typescript
"use client";

import { useEffect } from "react";
import { useSession } from "next-auth/react";
import { recordProductView } from "@/lib/recommendations-client";
import type { CartActor } from "@/lib/cart-client";

// Side-effect puro, sin UI: dispara el tracking de "vista de producto" al
// montar. Vive aparte de VariantSelector para no acoplar el tracking a la
// lógica de agregar al carrito.
export function RecordView({ productId }: { productId: string }) {
  const { data: session } = useSession();

  useEffect(() => {
    const actor: CartActor = session ? { accessToken: session.accessToken } : {};
    void recordProductView(actor, productId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, session?.accessToken]);

  return null;
}
```

Modify `frontend/app/(shop)/products/[id]/page.tsx`:

```typescript
import { notFound } from "next/navigation";
import { getProduct } from "@/lib/api-client";
import { getRelatedProducts } from "@/lib/recommendations-client";
import { ImageGallery } from "./components/image-gallery";
import { VariantSelector } from "./components/variant-selector";
import { RelatedProducts } from "./components/related-products";
import { RecordView } from "./components/record-view";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

// T037 — detalle de producto: galería + selector de variantes (precio/stock).
export default async function ProductDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = await getProduct(id);

  if (!product) {
    notFound();
  }

  const related = await getRelatedProducts(id);

  return (
    <div className="mx-auto w-full max-w-5xl px-6 py-10">
      <RecordView productId={id} />
      <div className="grid gap-10 md:grid-cols-2">
        <ImageGallery images={product.images} productName={product.name} />

        <Card>
          <CardContent className="flex flex-col gap-4">
            <div>
              <p className="text-sm text-muted-foreground">
                {product.category.name}
              </p>
              <h1 className="text-2xl font-semibold text-foreground">
                {product.name}
              </h1>
              {product.brand && (
                <p className="mt-1 text-sm text-muted-foreground">
                  {product.brand}
                </p>
              )}
              {product.description && (
                <p className="mt-4 text-sm text-muted-foreground">
                  {product.description}
                </p>
              )}
            </div>

            <Separator />

            <VariantSelector variants={product.variants} />
          </CardContent>
        </Card>
      </div>

      <RelatedProducts products={related} />
    </div>
  );
}
```

(The outer `md:grid-cols-2` wrapping moved one level in, onto a dedicated inner `div`, so `RelatedProducts` can span full width below the gallery/details block instead of being squeezed into the two-column grid.)

- [ ] **Step 4: Run, confirm they pass**

Run: `cd frontend && npx vitest run "app/(shop)/products/[id]/components/__tests__/related-products.test.tsx" "app/(shop)/products/[id]/components/__tests__/record-view.test.tsx"`
Expected: PASS.

- [ ] **Step 5: Run the existing product-detail tests to catch layout-change regressions**

Run: `cd frontend && npx vitest run "app/(shop)/products"`
Expected: all green (existing `variant-selector.test.tsx` and any other test under this path don't assert on the removed/moved wrapper `div`'s exact class list, only on content).

- [ ] **Step 6: Commit**

```bash
git add "frontend/app/(shop)/products/[id]"
git commit -m "feat(frontend): show related products and track product-page views"
```

---

### Task 6: Home page — "Recomendado para ti"

**Files:**
- Create: `frontend/app/(shop)/components/for-you-section.tsx`
- Modify: `frontend/app/(shop)/page.tsx`
- Test: `frontend/app/(shop)/components/__tests__/for-you-section.test.tsx`

**Interfaces:**
- Consumes: `getForYouProducts` (Task 4), `ProductCard`, `useSession`.

- [ ] **Step 1: Write the failing test**

Create `frontend/app/(shop)/components/__tests__/for-you-section.test.tsx`:

```typescript
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { ForYouSection } from "../for-you-section";
import type { Product } from "@/lib/api-client";

const useSessionMock = vi.fn();
vi.mock("next-auth/react", () => ({
  useSession: () => useSessionMock(),
}));
const getForYouProductsMock = vi.fn();
vi.mock("@/lib/recommendations-client", () => ({
  getForYouProducts: (...args: unknown[]) => getForYouProductsMock(...args),
}));

const product: Product = {
  id: "p1",
  name: "Audífonos inalámbricos",
  description: null,
  brand: null,
  category: { id: "c1", name: "Audio", slug: "audio" },
  images: [],
  variants: [],
};

describe("ForYouSection", () => {
  it("no renderiza nada mientras carga ni si la lista viene vacía", async () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    getForYouProductsMock.mockResolvedValue([]);
    const { container } = render(<ForYouSection />);
    await waitFor(() => expect(getForYouProductsMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("renderiza los productos recomendados una vez cargan", async () => {
    useSessionMock.mockReturnValue({ data: null, status: "unauthenticated" });
    getForYouProductsMock.mockResolvedValue([product]);
    render(<ForYouSection />);
    expect(await screen.findByRole("heading", { name: "Audífonos inalámbricos" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Recomendado para ti", level: 2 })).toBeInTheDocument();
  });

  it("espera a que la sesión resuelva antes de pedir recomendaciones (evita doble fetch)", () => {
    useSessionMock.mockReturnValue({ data: null, status: "loading" });
    render(<ForYouSection />);
    expect(getForYouProductsMock).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run, confirm it fails**

Run: `cd frontend && npx vitest run "app/(shop)/components/__tests__/for-you-section.test.tsx"`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `frontend/app/(shop)/components/for-you-section.tsx`:

```typescript
"use client";

import { useEffect, useState } from "react";
import { useSession } from "next-auth/react";
import { getForYouProducts } from "@/lib/recommendations-client";
import type { Product } from "@/lib/api-client";
import type { CartActor } from "@/lib/cart-client";
import { ProductCard } from "@/components/product-card";

export function ForYouSection() {
  const { data: session, status } = useSession();
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    if (status === "loading") return;
    const actor: CartActor = session ? { accessToken: session.accessToken } : {};
    let cancelled = false;
    getForYouProducts(actor).then((data) => {
      if (!cancelled) setProducts(data);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, session?.accessToken]);

  if (products.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold text-foreground">Recomendado para ti</h2>
      <ul className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-4">
        {products.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </section>
  );
}
```

Modify `frontend/app/(shop)/page.tsx`: add `import { ForYouSection } from "./components/for-you-section";` and render `<ForYouSection />` as the last child of the page's outer `div`, right after the closing `</div>` of the `#catalogo` block.

- [ ] **Step 4: Run, confirm it passes**

Run: `cd frontend && npx vitest run "app/(shop)/components/__tests__/for-you-section.test.tsx"`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add "frontend/app/(shop)/components/for-you-section.tsx" "frontend/app/(shop)/components/__tests__/for-you-section.test.tsx" "frontend/app/(shop)/page.tsx"
git commit -m "feat(frontend): show personalized 'for you' section on the home page"
```

---

### Task 7: Cart page — "Te puede interesar"

**Files:**
- Create: `frontend/app/(shop)/cart/components/cart-suggestions.tsx`
- Modify: `frontend/app/(shop)/cart/page.tsx`
- Test: `frontend/app/(shop)/cart/components/__tests__/cart-suggestions.test.tsx`

**Interfaces:**
- Consumes: `getCartSuggestions` (Task 4), `ProductCard`.

- [ ] **Step 1: Write the failing test**

Create `frontend/app/(shop)/cart/components/__tests__/cart-suggestions.test.tsx`:

```typescript
import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { CartSuggestions } from "../cart-suggestions";
import type { Product } from "@/lib/api-client";

const getCartSuggestionsMock = vi.fn();
vi.mock("@/lib/recommendations-client", () => ({
  getCartSuggestions: (...args: unknown[]) => getCartSuggestionsMock(...args),
}));

const product: Product = {
  id: "p1",
  name: "Funda protectora",
  description: null,
  brand: null,
  category: { id: "c1", name: "Accesorios", slug: "accesorios" },
  images: [],
  variants: [],
};

describe("CartSuggestions", () => {
  it("pide sugerencias con el actor recibido y las renderiza", async () => {
    getCartSuggestionsMock.mockResolvedValue([product]);
    render(<CartSuggestions actor={{ accessToken: "tok" }} />);
    expect(await screen.findByRole("heading", { name: "Funda protectora" })).toBeInTheDocument();
    expect(getCartSuggestionsMock).toHaveBeenCalledWith({ accessToken: "tok" });
  });

  it("no renderiza nada si no hay sugerencias", async () => {
    getCartSuggestionsMock.mockResolvedValue([]);
    const { container } = render(<CartSuggestions actor={{}} />);
    await waitFor(() => expect(getCartSuggestionsMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});
```

- [ ] **Step 2: Run, confirm it fails**

Run: `cd frontend && npx vitest run "app/(shop)/cart/components/__tests__/cart-suggestions.test.tsx"`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

Create `frontend/app/(shop)/cart/components/cart-suggestions.tsx`:

```typescript
"use client";

import { useEffect, useState } from "react";
import { getCartSuggestions } from "@/lib/recommendations-client";
import type { CartActor } from "@/lib/cart-client";
import type { Product } from "@/lib/api-client";
import { ProductCard } from "@/components/product-card";

// Separado de CartPage a propósito: recibe el actor ya resuelto por el padre
// (misma fuente de verdad que getCart/addCartItem) en vez de leer la sesión
// de nuevo acá.
export function CartSuggestions({ actor }: { actor: CartActor }) {
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    let cancelled = false;
    getCartSuggestions(actor).then((data) => {
      if (!cancelled) setProducts(data);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(actor)]);

  if (products.length === 0) return null;

  return (
    <section className="mt-10">
      <h2 className="text-xl font-semibold text-foreground">Te puede interesar</h2>
      <ul className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
        {products.map((product) => (
          <li key={product.id}>
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
    </section>
  );
}
```

Modify `frontend/app/(shop)/cart/page.tsx`: add `import { CartSuggestions } from "./components/cart-suggestions";` and render `{!isLoading && <CartSuggestions actor={actor} />}` right after the closing of the existing `{!isEmpty && cart && (...)}` block, before the page's final closing `</div>`.

- [ ] **Step 4: Run, confirm it passes**

Run: `cd frontend && npx vitest run "app/(shop)/cart"`
Expected: PASS (new test + any existing cart-page-adjacent tests still green).

- [ ] **Step 5: Commit**

```bash
git add "frontend/app/(shop)/cart"
git commit -m "feat(frontend): show cart-based product suggestions"
```

---

### Task 8: Order confirmation page — reuse "para ti"

**Files:**
- Modify: `frontend/app/(shop)/orders/confirmation/page.tsx`
- Test: `frontend/app/(shop)/orders/confirmation/__tests__/page.test.tsx`

**Interfaces:**
- Consumes: `ForYouSection` (Task 6), reused as-is.

- [ ] **Step 1: Check for an existing test file**

Run `ls "frontend/app/(shop)/orders/confirmation/__tests__/"` — if `page.test.tsx` already exists, read it and extend it rather than overwriting; if absent, create it fresh as below.

- [ ] **Step 2: Write the failing test**

Create (or extend) `frontend/app/(shop)/orders/confirmation/__tests__/page.test.tsx`:

```typescript
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: { accessToken: "tok" }, status: "authenticated" }),
}));
const getForYouProductsMock = vi.fn().mockResolvedValue([]);
vi.mock("@/lib/recommendations-client", () => ({
  getForYouProducts: (...args: unknown[]) => getForYouProductsMock(...args),
}));
import OrderConfirmationPage from "../page";

describe("OrderConfirmationPage", () => {
  it("sigue mostrando el mensaje de confirmación", async () => {
    render(await OrderConfirmationPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText(/¡Gracias por tu compra!/)).toBeInTheDocument();
  });

  it("monta la sección 'Recomendado para ti' (su propio contenido lo cubre for-you-section.test.tsx)", async () => {
    render(await OrderConfirmationPage({ searchParams: Promise.resolve({}) }));
    expect(getForYouProductsMock).toHaveBeenCalled();
  });
});
```

- [ ] **Step 3: Run, confirm the second test fails**

Run: `cd frontend && npx vitest run "app/(shop)/orders/confirmation"`
Expected: the first test (plain confirmation message) already passes today; the second fails since `ForYouSection` isn't mounted yet.

- [ ] **Step 4: Implement**

Modify `frontend/app/(shop)/orders/confirmation/page.tsx`:

```typescript
import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ForYouSection } from "../../components/for-you-section";

// T060 — el Order se crea de forma asíncrona vía webhook Stripe
// (checkout.session.completed), que puede tardar segundos más que el
// redirect del navegador. No hay orderId disponible acá, solo el
// session_id de Stripe, y GET /orders/:id aún no existe (US3) — así que
// esta página es un "gracias, estamos confirmando tu pago", no un detalle
// de pedido. Ruta con query param en vez de /orders/[id]/confirmation.
//
// "Recomendado para ti" se reusa tal cual acá (en vez de "relacionados" con
// los productos recién comprados, como sugería el spec original) porque esta
// página no tiene forma de saber qué se compró — solo el session_id de
// Stripe. El checkout exige login (FR-021), así que siempre hay un userId
// para personalizar, y ese historial ya incluye la compra recién confirmada
// (RecommendationsService.recordPurchase corrió en el webhook).
export default async function OrderConfirmationPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const { session_id: sessionId } = await searchParams;

  return (
    <div className="mx-auto w-full max-w-2xl px-6 py-16 text-center">
      <Card>
        <CardContent className="flex flex-col items-center gap-4 py-10">
          <Badge variant="default">Pago confirmado</Badge>
          <h1 className="text-2xl font-semibold text-foreground">
            ¡Gracias por tu compra!
          </h1>
          <p className="text-sm text-muted-foreground">
            {sessionId
              ? "Tu pago fue recibido y estamos confirmando tu pedido. Te avisaremos por correo en cuanto esté listo."
              : "Tu pago fue recibido. Te avisaremos por correo en cuanto tu pedido esté confirmado."}
          </p>
          <Button asChild className="mt-4">
            <Link href="/">Volver al catálogo</Link>
          </Button>
        </CardContent>
      </Card>

      <div className="mt-4 text-left">
        <ForYouSection />
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Run, confirm it passes**

Run: `cd frontend && npx vitest run "app/(shop)/orders/confirmation"`
Expected: PASS.

- [ ] **Step 6: Run the full frontend test suite + build**

Run: `cd frontend && npx vitest run && npm run build`
Expected: all green, build succeeds.

- [ ] **Step 7: Commit**

```bash
git add "frontend/app/(shop)/orders/confirmation"
git commit -m "feat(frontend): show personalized recommendations on order confirmation"
```

---

## Final verification (after all 8 tasks)

- [ ] `cd backend && npm test && npm run test:e2e` — all green
- [ ] `cd frontend && npx vitest run && npm run build && npm run lint` — all green
- [ ] Manual smoke pass (ego-browser or similar): view a product → "Relacionados" renders; add it to cart → "Te puede interesar" on `/cart` renders; log in and buy something end-to-end → next home-page visit under that account shows "Recomendado para ti" reflecting the purchase.
