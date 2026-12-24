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
import {
  Order,
  OrderStatus,
  FulfillmentType,
} from '../src/orders/entities/order.entity';
import { Cart, CartStatus } from '../src/cart/entities/cart.entity';

interface TokenPairBody {
  accessToken: string;
  refreshToken: string;
}

interface BusinessErrorBody {
  statusCode: number;
  code: string;
  message: string;
}

interface OrderBody {
  id: string;
  userId: string;
  status: string;
}

const PASSWORD = 'Str0ngPass!';
const uniqueEmail = () =>
  `test-orders-${Date.now()}-${Math.random().toString(36).slice(2)}@techstore.test`;

// Conexión real a Neon Postgres/Redis Cloud (research.md — sin contenedores
// locales); el arranque de Nest + primera conexión puede superar el timeout
// de hook por defecto (5s) de Jest, igual que en el resto de la suite e2e.
jest.setTimeout(30_000);

/**
 * T061/T063 — GET /orders y GET /orders/:id (US3, FR-012/018): filtrado por
 * rol (USER propios, ADMIN todos, DELIVERY asignados) y 403 fuera de alcance
 * (Principio III — el test se escribe/corre en rojo antes de la implementación).
 */
describe('Orders (e2e)', () => {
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

  async function seedOrder(params: {
    userId: string;
    status?: OrderStatus;
    assignedDeliveryUserId?: string | null;
  }): Promise<Order> {
    const cartRepo = dataSource.getRepository(Cart);
    const cart = await cartRepo.save(
      cartRepo.create({ userId: params.userId, status: CartStatus.ACTIVE }),
    );

    const orderRepo = dataSource.getRepository(Order);
    return orderRepo.save(
      orderRepo.create({
        userId: params.userId,
        cartId: cart.id,
        fulfillmentType: FulfillmentType.DELIVERY,
        pickupLocationId: null,
        deliveryFeeCents: 500,
        deliveryFormattedAddress: 'Av. Siempre Viva 742, Lima',
        deliveryLatitude: '-12.0464000',
        deliveryLongitude: '-77.0428000',
        assignedDeliveryUserId: params.assignedDeliveryUserId ?? null,
        couponCode: null,
        discountCents: 0,
        status: params.status ?? OrderStatus.PAID,
        totalCents: 10500,
        currency: 'PEN',
      }),
    );
  }

  it('GET /api/v1/orders/:id de un pedido ajeno (ni dueño, ni asignado, ni admin) → 403 ORDER_ACCESS_DENIED (T061)', async () => {
    const userA = await registerUser();
    const userB = await registerUser();
    const orderA = await seedOrder({ userId: userA.userId });

    const res = await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderA.id}`)
      .set('Authorization', `Bearer ${userB.accessToken}`)
      .expect(403);

    expect((res.body as BusinessErrorBody).code).toBe('ORDER_ACCESS_DENIED');
  });

  it('GET /api/v1/orders/:id el dueño puede ver su propio pedido → 200', async () => {
    const userA = await registerUser();
    const orderA = await seedOrder({ userId: userA.userId });

    const res = await request(app.getHttpServer())
      .get(`/api/v1/orders/${orderA.id}`)
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);

    expect((res.body as OrderBody).id).toBe(orderA.id);
  });

  it('GET /api/v1/orders/:id con id inexistente → 404', async () => {
    const userA = await registerUser();
    await request(app.getHttpServer())
      .get('/api/v1/orders/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(404);
  });

  it('GET /api/v1/orders sin token → 401', async () => {
    await request(app.getHttpServer()).get('/api/v1/orders').expect(401);
  });

  it('GET /api/v1/orders: USER ve solo sus propios pedidos', async () => {
    const userA = await registerUser();
    const userB = await registerUser();
    const orderA = await seedOrder({ userId: userA.userId });
    await seedOrder({ userId: userB.userId });

    const res = await request(app.getHttpServer())
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${userA.accessToken}`)
      .expect(200);

    const orders = res.body as OrderBody[];
    expect(orders.length).toBeGreaterThanOrEqual(1);
    expect(orders.every((o) => o.userId === userA.userId)).toBe(true);
    expect(orders.some((o) => o.id === orderA.id)).toBe(true);
  });

  it('GET /api/v1/orders: ADMIN ve todos los pedidos (FR-012)', async () => {
    const userA = await registerUser();
    const admin = await registerUser();
    const adminToken = await setRoleAndLogin(
      admin.email,
      admin.userId,
      'ADMIN',
    );
    const orderA = await seedOrder({ userId: userA.userId });

    const res = await request(app.getHttpServer())
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const orders = res.body as OrderBody[];
    expect(orders.some((o) => o.id === orderA.id)).toBe(true);
  });

  it('GET /api/v1/orders: DELIVERY ve solo los pedidos que tiene asignados (FR-018)', async () => {
    const userA = await registerUser();
    const delivery = await registerUser();
    const deliveryToken = await setRoleAndLogin(
      delivery.email,
      delivery.userId,
      'DELIVERY',
    );

    const assignedOrder = await seedOrder({
      userId: userA.userId,
      status: OrderStatus.OUT_FOR_DELIVERY,
      assignedDeliveryUserId: delivery.userId,
    });
    const unassignedOrder = await seedOrder({ userId: userA.userId });

    const res = await request(app.getHttpServer())
      .get('/api/v1/orders')
      .set('Authorization', `Bearer ${deliveryToken}`)
      .expect(200);

    const orders = res.body as OrderBody[];
    expect(orders.some((o) => o.id === assignedOrder.id)).toBe(true);
    expect(orders.some((o) => o.id === unassignedOrder.id)).toBe(false);
  });

  it('GET /api/v1/orders/:id: DELIVERY puede ver el detalle de un pedido asignado', async () => {
    const userA = await registerUser();
    const delivery = await registerUser();
    const deliveryToken = await setRoleAndLogin(
      delivery.email,
      delivery.userId,
      'DELIVERY',
    );
    const assignedOrder = await seedOrder({
      userId: userA.userId,
      status: OrderStatus.OUT_FOR_DELIVERY,
      assignedDeliveryUserId: delivery.userId,
    });

    const res = await request(app.getHttpServer())
      .get(`/api/v1/orders/${assignedOrder.id}`)
      .set('Authorization', `Bearer ${deliveryToken}`)
      .expect(200);

    expect((res.body as OrderBody).id).toBe(assignedOrder.id);
  });
});
