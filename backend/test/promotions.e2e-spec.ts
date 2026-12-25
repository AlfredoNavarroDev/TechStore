import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { AppModule } from './../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { Category } from '../src/categories/entities/category.entity';
import { Product } from '../src/products/entities/product.entity';
import { ProductVariant } from '../src/products/entities/product-variant.entity';
import {
  Promotion,
  PromotionDiscountType,
  PromotionScopeType,
} from '../src/promotions/entities/promotion.entity';

interface ProductVariantResponse {
  id: string;
  priceCents: number;
  effectivePriceCents: number;
}

interface ProductResponse {
  id: string;
  variants: ProductVariantResponse[];
}

const unique = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

jest.setTimeout(30_000);

/**
 * T093 (US7, "Promociones automáticas"). Ejercita v_product_effective_price
 * (migración Promotions) contra un producto/categoría/marca creados ad-hoc
 * para este test — no toca el catálogo semilla (CatalogSeed) para no
 * interferir con otras suites e2e que corren contra el mismo Neon.
 */
describe('Promotions (e2e) — v_product_effective_price', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

  let categoryId: string;
  let productId: string;
  let variantId: string;
  const basePriceCents = 100_000;
  const brand = unique('TestBrand');
  const promotionIds: string[] = [];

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
    dataSource = app.get(DataSource);

    const category = await dataSource.getRepository(Category).save(
      dataSource.getRepository(Category).create({
        name: unique('Categoría de prueba'),
        slug: unique('categoria-prueba'),
      }),
    );
    categoryId = category.id;

    const product = await dataSource.getRepository(Product).save(
      dataSource.getRepository(Product).create({
        name: unique('Producto de prueba'),
        description: 'Producto creado solo para T093.',
        brand,
        categoryId,
      }),
    );
    productId = product.id;

    const variant = await dataSource.getRepository(ProductVariant).save(
      dataSource.getRepository(ProductVariant).create({
        productId,
        attributes: { color: 'Test' },
        priceCents: basePriceCents,
        stockQuantity: 10,
      }),
    );
    variantId = variant.id;
  });

  afterAll(async () => {
    const promotionRepo = dataSource.getRepository(Promotion);
    if (promotionIds.length > 0) {
      await promotionRepo.delete(promotionIds);
    }
    await dataSource.getRepository(ProductVariant).delete({ id: variantId });
    await dataSource.getRepository(Product).delete({ id: productId });
    await dataSource.getRepository(Category).delete({ id: categoryId });
    await app.close();
  });

  async function seedPromotion(
    overrides: Partial<Promotion> & {
      scopeType: PromotionScopeType;
      discountValue: number;
    },
  ): Promise<Promotion> {
    const repo = dataSource.getRepository(Promotion);
    const promotion = await repo.save(
      repo.create({
        name: unique('Promo'),
        discountType: PromotionDiscountType.PERCENTAGE,
        validFrom: new Date(Date.now() - 60_000),
        validUntil: new Date(Date.now() + 60 * 60_000),
        active: true,
        ...overrides,
      }),
    );
    promotionIds.push(promotion.id);
    return promotion;
  }

  async function getVariant(): Promise<ProductVariantResponse> {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/products/${productId}`)
      .expect(200);
    const body = res.body as ProductResponse;
    const found = body.variants.find((v) => v.id === variantId);
    if (!found) {
      throw new Error('Variante de prueba no encontrada en la respuesta.');
    }
    return found;
  }

  it('sin promociones, effectivePriceCents === priceCents base', async () => {
    const variant = await getVariant();
    expect(variant.priceCents).toBe(basePriceCents);
    expect(variant.effectivePriceCents).toBe(basePriceCents);
  });

  it('con una promoción CATEGORY activa, aplica su descuento', async () => {
    await seedPromotion({
      scopeType: PromotionScopeType.CATEGORY,
      categoryId,
      discountValue: 10, // 10% → 90_000
    });
    const variant = await getVariant();
    expect(variant.effectivePriceCents).toBe(90_000);
  });

  it('con CATEGORY + BRAND activas, gana BRAND (más específica) aunque dé menor descuento', async () => {
    await seedPromotion({
      scopeType: PromotionScopeType.BRAND,
      brand,
      discountValue: 5, // 5% → 95_000, MENOS descuento que el CATEGORY (10%)
    });
    const variant = await getVariant();
    expect(variant.effectivePriceCents).toBe(95_000);
  });

  it('con CATEGORY + BRAND + PRODUCT activas, gana PRODUCT aunque sea el descuento MÁS CHICO de las tres', async () => {
    await seedPromotion({
      scopeType: PromotionScopeType.PRODUCT,
      productId,
      discountValue: 1, // 1% → 99_000, el peor descuento de las tres — igual gana por precedencia (FR-034)
    });
    const variant = await getVariant();
    expect(variant.effectivePriceCents).toBe(99_000);
  });
});
