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

interface ProductListItem {
  id: string;
  name: string;
  category: { slug: string };
  variants: unknown[];
  images: unknown[];
}

interface ProductListBody {
  data: ProductListItem[];
  page: number;
  pageSize: number;
  total: number;
}

// Ids sembrados por la migración CatalogSeed1787199286289 (T033).
const SEEDED_LAPTOP_ID = 'a3f1c8e2-2222-4a22-8a22-000000000001';

/**
 * T027 — GET /api/v1/products: filtro por categoría + búsqueda por texto (FR-002/003).
 * Corre contra los datos sembrados por CatalogSeed (T033): 2 categorías, 2 productos.
 */
describe('Products catalog (e2e)', () => {
  let app: INestApplication<App>;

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
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/products sin filtros devuelve el catálogo sembrado paginado', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/products')
      .expect(200);

    const body = res.body as ProductListBody;
    expect(body.total).toBeGreaterThanOrEqual(2);
    expect(body.data.length).toBeGreaterThanOrEqual(2);
    expect(body.page).toBe(1);
  });

  it('GET /api/v1/products?category=laptops filtra por slug de categoría', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/products')
      .query({ category: 'laptops' })
      .expect(200);

    const body = res.body as ProductListBody;
    expect(body.data.length).toBeGreaterThanOrEqual(1);
    for (const product of body.data) {
      expect(product.category.slug).toBe('laptops');
    }
  });

  it('GET /api/v1/products?q= busca por texto (case-insensitive)', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/products')
      .query({ q: 'mouse' })
      .expect(200);

    const body = res.body as ProductListBody;
    expect(body.data.length).toBeGreaterThanOrEqual(1);
    expect(body.data.every((p) => p.name.toLowerCase().includes('mouse'))).toBe(
      true,
    );
  });

  it('GET /api/v1/products?q= sin resultados devuelve data vacío', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/products')
      .query({ q: 'producto-que-no-existe-xyz' })
      .expect(200);

    const body = res.body as ProductListBody;
    expect(body.data).toEqual([]);
    expect(body.total).toBe(0);
  });

  it('GET /api/v1/products/:id devuelve detalle con variantes e imágenes', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/products/${SEEDED_LAPTOP_ID}`)
      .expect(200);

    const body = res.body as ProductListItem;
    expect(body.id).toBe(SEEDED_LAPTOP_ID);
    expect(Array.isArray(body.variants)).toBe(true);
    expect(body.variants.length).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(body.images)).toBe(true);
  });

  it('GET /api/v1/products/:id con uuid inexistente → 404', () => {
    return request(app.getHttpServer())
      .get('/api/v1/products/00000000-0000-4000-8000-000000000000')
      .expect(404);
  });

  it('GET /api/v1/products/:id con id inválido (no uuid) → 400', () => {
    return request(app.getHttpServer())
      .get('/api/v1/products/no-es-un-uuid')
      .expect(400);
  });
});
