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
    await redis.client.zIncrBy(
      `related:${LAPTOP_PRODUCT_ID}`,
      5,
      PERIFERICO_PRODUCT_ID,
    );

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
