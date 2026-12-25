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

interface TokenPairBody {
  accessToken: string;
  refreshToken: string;
}

const PASSWORD = 'Str0ngPass!';
const uniqueEmail = () =>
  `test-inventory-${Date.now()}-${Math.random().toString(36).slice(2)}@techstore.test`;

// Conexión real a Neon Postgres/Redis Cloud (research.md — sin contenedores
// locales); el arranque de Nest + primera conexión puede superar el timeout
// de hook por defecto (5s) de Jest, igual que en el resto de la suite e2e.
jest.setTimeout(30_000);

/**
 * T067 (US4, "Gestión de inventario"): POST /api/v1/categories debe rechazar
 * con 403 a roles distintos de ADMIN (USER, DELIVERY). El test se escribe/corre
 * en rojo antes de T068 (Principio III).
 */
describe('Inventory - Categories admin CRUD (e2e)', () => {
  let app: INestApplication<App>;
  let dataSource: DataSource;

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
  });

  afterAll(async () => {
    await app.close();
  });

  async function registerUser(): Promise<{
    accessToken: string;
    userId: string;
    email: string;
  }> {
    const email = uniqueEmail();
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email,
        password: PASSWORD,
        name: 'Test User',
        phone: '+51999999999',
      })
      .expect(201);
    const { accessToken } = res.body as TokenPairBody;
    const rows = await dataSource.query<{ id: string }[]>(
      'SELECT id FROM "user" WHERE email = $1',
      [email],
    );
    const userId = rows[0].id;
    return { accessToken, userId, email };
  }

  async function setRoleAndLogin(
    email: string,
    userId: string,
    role: 'ADMIN' | 'DELIVERY',
  ): Promise<string> {
    await dataSource.query('UPDATE "user" SET role = $1 WHERE id = $2', [
      role,
      userId,
    ]);
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: PASSWORD })
      .expect(200);
    return (res.body as TokenPairBody).accessToken;
  }

  it('POST /api/v1/categories con rol USER → 403 (T067)', async () => {
    const user = await registerUser();

    await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ name: 'Laptops', slug: 'laptops' })
      .expect(403);
  });

  it('POST /api/v1/categories con rol DELIVERY → 403 (T067)', async () => {
    const user = await registerUser();
    const deliveryToken = await setRoleAndLogin(
      user.email,
      user.userId,
      'DELIVERY',
    );

    await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${deliveryToken}`)
      .send({ name: 'Laptops', slug: 'laptops' })
      .expect(403);
  });

  it('POST /api/v1/categories sin token → 401', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/categories')
      .send({ name: 'Laptops', slug: 'laptops' })
      .expect(401);
  });

  it('POST /api/v1/categories con rol ADMIN → 201 y queda auditado (T068)', async () => {
    const user = await registerUser();
    const adminToken = await setRoleAndLogin(user.email, user.userId, 'ADMIN');
    const slug = `laptops-${Date.now()}`;

    const res = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Laptops ${slug}`, slug })
      .expect(201);

    const body = res.body as { id: string; name: string; slug: string };
    expect(body.slug).toBe(slug);

    const auditRows = await dataSource.query<{ id: string }[]>(
      `SELECT id FROM audit_log WHERE entity_type = 'Category' AND entity_id = $1 AND operation = 'CREATE'`,
      [body.id],
    );
    expect(auditRows.length).toBe(1);
  });

  it('PATCH /api/v1/categories/:id queda auditado con el diff from/to y GET /audit-log lo muestra legible', async () => {
    const admin = await registerUser();
    const adminToken = await setRoleAndLogin(
      admin.email,
      admin.userId,
      'ADMIN',
    );
    const slug = `diff-target-${Date.now()}`;
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Original ${slug}`, slug })
      .expect(201);
    const categoryId = (createRes.body as { id: string }).id;

    await request(app.getHttpServer())
      .patch(`/api/v1/categories/${categoryId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Renombrada ${slug}` })
      .expect(200);

    const res = await request(app.getHttpServer())
      .get('/api/v1/audit-log')
      .query({ entityType: 'Category', entityId: categoryId })
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const body = res.body as {
      items: Array<{
        operation: string;
        actor: { id: string; name: string; email: string } | null;
        entityLabel: string;
        metadata: Record<string, { from: unknown; to: unknown }> | null;
        changes: Array<{
          field: string;
          label: string;
          from: unknown;
          to: unknown;
        }> | null;
      }>;
    };

    const updateRow = body.items.find((item) => item.operation === 'UPDATE');
    expect(updateRow).toBeDefined();
    expect(updateRow!.actor?.id).toBe(admin.userId);
    expect(updateRow!.entityLabel).toBe(`Renombrada ${slug}`);
    expect(updateRow!.metadata?.name).toEqual({
      from: `Original ${slug}`,
      to: `Renombrada ${slug}`,
    });
    expect(updateRow!.changes).toContainEqual({
      field: 'name',
      label: 'Nombre',
      from: `Original ${slug}`,
      to: `Renombrada ${slug}`,
    });
  });

  it('POST /api/v1/categories con slug duplicado → 409 DUPLICATE_RESOURCE', async () => {
    const user = await registerUser();
    const adminToken = await setRoleAndLogin(user.email, user.userId, 'ADMIN');
    const slug = `dup-${Date.now()}`;

    await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Original ${slug}`, slug })
      .expect(201);

    const res = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Otro nombre ${slug}`, slug })
      .expect(409);

    expect((res.body as { code: string }).code).toBe('DUPLICATE_RESOURCE');
  });

  it('PATCH /api/v1/categories/:id con rol USER → 403', async () => {
    const admin = await registerUser();
    const adminToken = await setRoleAndLogin(
      admin.email,
      admin.userId,
      'ADMIN',
    );
    const slug = `patch-target-${Date.now()}`;
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Patch target ${slug}`, slug })
      .expect(201);
    const categoryId = (createRes.body as { id: string }).id;

    const user = await registerUser();
    await request(app.getHttpServer())
      .patch(`/api/v1/categories/${categoryId}`)
      .set('Authorization', `Bearer ${user.accessToken}`)
      .send({ name: 'Cambiado' })
      .expect(403);
  });

  it('DELETE /api/v1/categories/:id con rol DELIVERY → 403', async () => {
    const admin = await registerUser();
    const adminToken = await setRoleAndLogin(
      admin.email,
      admin.userId,
      'ADMIN',
    );
    const slug = `delete-target-${Date.now()}`;
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Delete target ${slug}`, slug })
      .expect(201);
    const categoryId = (createRes.body as { id: string }).id;

    const deliveryUser = await registerUser();
    const deliveryToken = await setRoleAndLogin(
      deliveryUser.email,
      deliveryUser.userId,
      'DELIVERY',
    );
    await request(app.getHttpServer())
      .delete(`/api/v1/categories/${categoryId}`)
      .set('Authorization', `Bearer ${deliveryToken}`)
      .expect(403);
  });

  it('DELETE /api/v1/categories/:id con rol ADMIN → 200/204', async () => {
    const admin = await registerUser();
    const adminToken = await setRoleAndLogin(
      admin.email,
      admin.userId,
      'ADMIN',
    );
    const slug = `delete-ok-${Date.now()}`;
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/categories')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `Delete ok ${slug}`, slug })
      .expect(201);
    const categoryId = (createRes.body as { id: string }).id;

    const res = await request(app.getHttpServer())
      .delete(`/api/v1/categories/${categoryId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect([200, 204]).toContain(res.status);
  });
});
