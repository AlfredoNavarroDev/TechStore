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
import { Order, OrderStatus } from '../src/orders/entities/order.entity';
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
  assignedDeliveryUserId: string | null;
  status: string;
}

const PASSWORD = 'Str0ngPass!';
const uniqueEmail = () =>
  `test-delivery-${Date.now()}-${Math.random().toString(36).slice(2)}@techstore.test`;

// Conexión real a Neon Postgres/Redis Cloud (research.md — sin contenedores
// locales); el arranque de Nest + primera conexión puede superar el timeout
// de hook por defecto (5s) de Jest, igual que en el resto de la suite e2e.
jest.setTimeout(30_000);

/**
 * T077/T078/T079 (US5, FR-017/018/022): asignación de repartidor y
 * transición de estado de pedidos. DELIVERY solo puede hacer
 * OUT_FOR_DELIVERY→DELIVERED en pedidos propios — cualquier otro intento
 * (pedido no asignado, transición inválida) → OrderAccessDeniedException
 * (Principio III — rojo antes de implementar).
 */
describe('Delivery — assign & status (e2e)', () => {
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

  // ---- T078: PATCH /orders/:id/assign ----

  it('PATCH /orders/:id/assign: ADMIN asigna un repartidor válido (rol DELIVERY) → 200 con OrderView', async () => {
    const customer = await registerUser();
    const admin = await registerUser();
    const adminToken = await setRoleAndLogin(
      admin.email,
      admin.userId,
      'ADMIN',
    );
    const delivery = await registerUser();
    await setRoleAndLogin(delivery.email, delivery.userId, 'DELIVERY');
    const order = await seedOrder({ userId: customer.userId });

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${order.id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedDeliveryUserId: delivery.userId })
      .expect(200);

    const body = res.body as OrderBody;
    expect(body.id).toBe(order.id);
    expect(body.assignedDeliveryUserId).toBe(delivery.userId);
  });

  it('PATCH /orders/:id/assign: ADMIN intenta asignar a un usuario que NO tiene rol DELIVERY → 400', async () => {
    const customer = await registerUser();
    const admin = await registerUser();
    const adminToken = await setRoleAndLogin(
      admin.email,
      admin.userId,
      'ADMIN',
    );
    const notDelivery = await registerUser(); // rol USER por defecto
    const order = await seedOrder({ userId: customer.userId });

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${order.id}/assign`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ assignedDeliveryUserId: notDelivery.userId })
      .expect(400);

    expect(res.body).toBeDefined();
  });

  it('PATCH /orders/:id/assign: USER (no ADMIN) → 403', async () => {
    const customer = await registerUser();
    const delivery = await registerUser();
    await setRoleAndLogin(delivery.email, delivery.userId, 'DELIVERY');
    const order = await seedOrder({ userId: customer.userId });

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${order.id}/assign`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ assignedDeliveryUserId: delivery.userId })
      .expect(403);
  });

  // ---- T079: PATCH /orders/:id/status ----

  it('PATCH /orders/:id/status: ADMIN puede avanzar PAID→PREPARING → 200', async () => {
    const customer = await registerUser();
    const admin = await registerUser();
    const adminToken = await setRoleAndLogin(
      admin.email,
      admin.userId,
      'ADMIN',
    );
    const order = await seedOrder({
      userId: customer.userId,
      status: OrderStatus.PAID,
    });

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${order.id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: OrderStatus.PREPARING })
      .expect(200);

    expect((res.body as OrderBody).status).toBe(OrderStatus.PREPARING);
  });

  it('PATCH /orders/:id/status: DELIVERY puede marcar OUT_FOR_DELIVERY→DELIVERED en un pedido propio de tipo DELIVERY → 200', async () => {
    const customer = await registerUser();
    const delivery = await registerUser();
    const deliveryToken = await setRoleAndLogin(
      delivery.email,
      delivery.userId,
      'DELIVERY',
    );
    const order = await seedOrder({
      userId: customer.userId,
      status: OrderStatus.OUT_FOR_DELIVERY,
      assignedDeliveryUserId: delivery.userId,
    });

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${order.id}/status`)
      .set('Authorization', `Bearer ${deliveryToken}`)
      .send({ status: OrderStatus.DELIVERED })
      .expect(200);

    expect((res.body as OrderBody).status).toBe(OrderStatus.DELIVERED);
  });

  it('PATCH /orders/:id/status: DELIVERY intenta actualizar un pedido NO asignado a él → 403 ORDER_ACCESS_DENIED', async () => {
    const customer = await registerUser();
    const delivery = await registerUser();
    const deliveryToken = await setRoleAndLogin(
      delivery.email,
      delivery.userId,
      'DELIVERY',
    );
    const order = await seedOrder({
      userId: customer.userId,
      status: OrderStatus.OUT_FOR_DELIVERY,
      assignedDeliveryUserId: null, // no asignado
    });

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${order.id}/status`)
      .set('Authorization', `Bearer ${deliveryToken}`)
      .send({ status: OrderStatus.DELIVERED })
      .expect(403);

    expect((res.body as BusinessErrorBody).code).toBe('ORDER_ACCESS_DENIED');
  });

  it('PATCH /orders/:id/status: DELIVERY intenta actualizar un pedido asignado a OTRO repartidor → 403 ORDER_ACCESS_DENIED', async () => {
    const customer = await registerUser();
    const delivery = await registerUser();
    const deliveryToken = await setRoleAndLogin(
      delivery.email,
      delivery.userId,
      'DELIVERY',
    );
    const otherDelivery = await registerUser();
    await setRoleAndLogin(
      otherDelivery.email,
      otherDelivery.userId,
      'DELIVERY',
    );

    const order = await seedOrder({
      userId: customer.userId,
      status: OrderStatus.OUT_FOR_DELIVERY,
      assignedDeliveryUserId: otherDelivery.userId,
    });

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${order.id}/status`)
      .set('Authorization', `Bearer ${deliveryToken}`)
      .send({ status: OrderStatus.DELIVERED })
      .expect(403);

    expect((res.body as BusinessErrorBody).code).toBe('ORDER_ACCESS_DENIED');
  });

  it('PATCH /orders/:id/status: DELIVERY intenta una transición inválida en un pedido propio (PREPARING→DELIVERED) → 403 ORDER_ACCESS_DENIED', async () => {
    const customer = await registerUser();
    const delivery = await registerUser();
    const deliveryToken = await setRoleAndLogin(
      delivery.email,
      delivery.userId,
      'DELIVERY',
    );
    const order = await seedOrder({
      userId: customer.userId,
      status: OrderStatus.PREPARING,
      assignedDeliveryUserId: delivery.userId,
    });

    const res = await request(app.getHttpServer())
      .patch(`/api/v1/orders/${order.id}/status`)
      .set('Authorization', `Bearer ${deliveryToken}`)
      .send({ status: OrderStatus.DELIVERED })
      .expect(403);

    expect((res.body as BusinessErrorBody).code).toBe('ORDER_ACCESS_DENIED');
  });

  it('PATCH /orders/:id/status: USER (dueño del pedido, no ADMIN ni DELIVERY) → 403', async () => {
    const customer = await registerUser();
    const order = await seedOrder({
      userId: customer.userId,
      status: OrderStatus.PAID,
    });

    await request(app.getHttpServer())
      .patch(`/api/v1/orders/${order.id}/status`)
      .set('Authorization', `Bearer ${customer.accessToken}`)
      .send({ status: OrderStatus.PREPARING })
      .expect(403);
  });
});
