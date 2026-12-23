import { Test, TestingModule } from '@nestjs/testing';
import {
  INestApplication,
  ValidationPipe,
  VersioningType,
} from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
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
  let dataSource: DataSource;

  // Fixture propio de este archivo (Task 4 del fix wave — tautología de
  // related:/for-you con un catálogo de solo 2 productos que además
  // comparten brand 'TechBrand'): se crea una categoría y dos productos
  // nuevos, ambos SIN relación de categoría ni brand con LAPTOP_PRODUCT_ID ni
  // entre sí salvo por `extraCategoryId` (compartida por los dos, a propósito
  // — ver el test de "for-you" más abajo). Esto permite probar que una
  // aserción solo puede pasar por el camino real de Redis/ranking, nunca por
  // el fallback de categoría/marca de Postgres. Sufijo random en
  // name/slug para no chocar con una corrida anterior que no haya limpiado.
  const fixtureSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let extraCategoryId: string;
  let extraProductAId: string; // usado en el test de "related" (limit=1)
  let extraProductBId: string; // usado como "recent" en el test de "for-you"
  let extraVariantAId: string;
  let extraVariantBId: string;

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
    dataSource = moduleFixture.get(DataSource);

    extraCategoryId = randomUUID();
    extraProductAId = randomUUID();
    extraProductBId = randomUUID();
    extraVariantAId = randomUUID();
    extraVariantBId = randomUUID();

    await dataSource.query(
      `INSERT INTO category (id, name, slug) VALUES ($1, $2, $3)`,
      [
        extraCategoryId,
        `E2E Reco Cat ${fixtureSuffix}`,
        `e2e-reco-cat-${fixtureSuffix}`,
      ],
    );
    await dataSource.query(
      `INSERT INTO product (id, name, description, brand, category_id) VALUES
        ($1, $2, NULL, $3, $4),
        ($5, $6, NULL, $7, $4)`,
      [
        extraProductAId,
        `E2E Reco Product A ${fixtureSuffix}`,
        `BrandA-E2E-${fixtureSuffix}`,
        extraCategoryId,
        extraProductBId,
        `E2E Reco Product B ${fixtureSuffix}`,
        `BrandB-E2E-${fixtureSuffix}`,
      ],
    );
    await dataSource.query(
      `INSERT INTO product_variant (id, product_id, attributes, price_cents, stock_quantity) VALUES
        ($1, $2, '{}'::jsonb, 1000, 10),
        ($3, $4, '{}'::jsonb, 1000, 10)`,
      [extraVariantAId, extraProductAId, extraVariantBId, extraProductBId],
    );
  });

  afterAll(async () => {
    await dataSource.query(`DELETE FROM product_variant WHERE id IN ($1, $2)`, [
      extraVariantAId,
      extraVariantBId,
    ]);
    await dataSource.query(`DELETE FROM product WHERE id IN ($1, $2)`, [
      extraProductAId,
      extraProductBId,
    ]);
    await dataSource.query(`DELETE FROM category WHERE id = $1`, [
      extraCategoryId,
    ]);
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

  it('GET /api/v1/recommendations/related/:productId refleja un score sembrado en related:{id} (no el fallback por categoría/marca)', async () => {
    // Fix (Task 4, test-tautología): antes apuntaba a PERIFERICO_PRODUCT_ID,
    // que comparte brand 'TechBrand' con el laptop — el fallback por
    // categoría/marca de Postgres lo devuelve igual aunque se borre por
    // completo el camino de lectura de Redis, así que la aserción original
    // no probaba nada sobre ese camino. extraProductAId no comparte ni
    // categoría ni brand con el laptop, así que solo puede aparecer vía el
    // ZRANGE real. Se pide limit=1 para que, además, el relleno de
    // categoría/marca (que sí dispararía con limit>ids.length) nunca entre en
    // juego — si el read de Redis estuviera roto, ids=[] y el relleno
    // devolvería PERIFERICO_PRODUCT_ID en su lugar, fallando la aserción.
    await redis.del(`related:${LAPTOP_PRODUCT_ID}`);
    await redis.client.zIncrBy(
      `related:${LAPTOP_PRODUCT_ID}`,
      5,
      extraProductAId,
    );

    const res = await request(app.getHttpServer())
      .get(`/api/v1/recommendations/related/${LAPTOP_PRODUCT_ID}?limit=1`)
      .expect(200);

    const body = res.body as ProductBody[];
    expect(body.map((p) => p.id)).toEqual([extraProductAId]);

    await redis.del(`related:${LAPTOP_PRODUCT_ID}`);
  });

  it('GET /api/v1/recommendations/related/:productId sin pares cae al fallback por categoría/marca (siempre 200, trae el otro producto sembrado por brand compartido)', async () => {
    await redis.del(`related:${LAPTOP_PRODUCT_ID}`);
    const res = await request(app.getHttpServer())
      .get(`/api/v1/recommendations/related/${LAPTOP_PRODUCT_ID}`)
      .expect(200);
    const body = res.body as ProductBody[];
    expect(Array.isArray(body)).toBe(true);
    // PERIFERICO_PRODUCT_ID comparte brand 'TechBrand' con el laptop — es
    // justamente ese solape el que hace necesario el test de arriba (con
    // extraProductAId) para probar el camino de Redis por separado.
    expect(body.map((p) => p.id)).toContain(PERIFERICO_PRODUCT_ID);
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

  it('GET /api/v1/recommendations/for-you cold-start no vuelve [] cuando popular:global no tiene (suficientes) miembros (fix: fallback de Postgres)', async () => {
    // No se asume que popular:global esté vacío (otros tests/corridas pueden
    // haber comprado algo) — solo que el catálogo sembrado tiene al menos 2
    // productos, así que un invitado totalmente nuevo siempre debería recibir
    // al menos 1 resultado vía el relleno de Postgres si popular:global no
    // alcanza para completar el limit pedido.
    const res = await request(app.getHttpServer())
      .get('/api/v1/recommendations/for-you?limit=50')
      .set('x-guest-cart-id', 'e2e-reco-guest-coldstart-topup')
      .expect(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect((res.body as ProductBody[]).length).toBeGreaterThan(0);
  });

  it('GET /api/v1/recommendations/for-you devuelve un producto de la misma categoría que lo visto recientemente, rankeado por popular:global (fix: test-tautología, cero cobertura real del ranking)', async () => {
    // Fix (Task 4): los tests previos de for-you solo chequeaban
    // Array.isArray/length — ciertos para [] también, así que la cadena real
    // (recent → candidatos por categoría/marca → rank por popularidad) no
    // tenía ninguna aserción de contenido. extraProductBId (visto) y
    // extraProductAId (candidato) comparten SOLO `extraCategoryId` — brands
    // distintos — así que si extraProductAId aparece acá, es porque
    // candidatesByCategoryOrBrand lo encontró por categoría real, no por
    // casualidad (es el único producto en todo el catálogo con esa
    // categoría o esa marca).
    const guestId = `e2e-reco-guest-content-${fixtureSuffix}`;

    await request(app.getHttpServer())
      .post('/api/v1/recommendations/view')
      .set('x-guest-cart-id', guestId)
      .send({ productId: extraProductBId })
      .expect(201);

    await redis.client.zIncrBy('popular:global', 5, extraProductAId);

    try {
      const res = await request(app.getHttpServer())
        .get('/api/v1/recommendations/for-you')
        .set('x-guest-cart-id', guestId)
        .expect(200);

      const body = res.body as ProductBody[];
      expect(body.map((p) => p.id)).toContain(extraProductAId);
    } finally {
      await redis.del(`recent:guest:${guestId}`);
      await redis.client.zRem('popular:global', extraProductAId);
    }
  });

  it('GET /api/v1/recommendations/for-you respeta el parámetro limit', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/recommendations/for-you?limit=1')
      .set('x-guest-cart-id', 'e2e-reco-guest-limit')
      .expect(200);
    expect((res.body as ProductBody[]).length).toBeLessThanOrEqual(1);
  });
});
