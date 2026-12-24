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
  Coupon,
  CouponDiscountType,
} from '../src/coupons/entities/coupon.entity';
import { CouponRedemption } from '../src/coupons/entities/coupon-redemption.entity';
import { Cart, CartStatus } from '../src/cart/entities/cart.entity';
import {
  Order,
  OrderStatus,
  FulfillmentType,
} from '../src/orders/entities/order.entity';

interface TokenPairBody {
  accessToken: string;
  refreshToken: string;
}

interface BusinessErrorBody {
  statusCode: number;
  code: string;
  message: string;
}

const PASSWORD = 'Str0ngPass!';
const uniqueEmail = () =>
  `test-coupons-${Date.now()}-${Math.random().toString(36).slice(2)}@techstore.test`;

// Mouse Inalámbrico Pro negro (CatalogSeed1787199286289, T033) — price_cents
// 8900, stock 50, sobra para no chocar con los tests de checkout de bajo stock.
const AMPLE_STOCK_VARIANT_ID = 'a3f1c8e2-3333-4a33-8a33-000000000003';

// Conexión real a Neon Postgres/Redis Cloud (research.md — sin contenedores
// locales); el arranque de Nest + primera conexión puede superar el timeout
// de hook por defecto (5s) de Jest, igual que en el resto de la suite e2e.
jest.setTimeout(30_000);

/**
 * T082/T083 (US6, "Cupones de descuento"). Escrito y corrido en rojo antes de
 * T084-T090 (Principio III) — en rojo porque ni las entidades/tablas de cupón
 * ni el endpoint /cart/coupon existen todavía.
 */
describe('Coupons (e2e)', () => {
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
    return { accessToken, userId: rows[0].id, email };
  }

  function uniqueCouponCode(prefix: string): string {
    return `${prefix}-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}`.toUpperCase();
  }

  async function seedCoupon(
    overrides: Partial<Coupon> & { code: string },
  ): Promise<Coupon> {
    const repo = dataSource.getRepository(Coupon);
    return repo.save(
      repo.create({
        discountType: CouponDiscountType.FIXED_AMOUNT,
        discountValue: 1000,
        minOrderAmountCents: null,
        maxTotalUses: null,
        maxUsesPerUser: null,
        usedCount: 0,
        validFrom: new Date(Date.now() - 60_000),
        validUntil: new Date(Date.now() + 60 * 60_000),
        active: true,
        ...overrides,
      }),
    );
  }

  async function addAmpleItem(accessToken: string): Promise<void> {
    await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ productVariantId: AMPLE_STOCK_VARIANT_ID, quantity: 1 })
      .expect(201);
  }

  describe('T083 — cupón inválido devuelve el motivo específico correcto', () => {
    it('cupón expirado → 400 COUPON_EXPIRED', async () => {
      const user = await registerUser();
      await addAmpleItem(user.accessToken);
      const code = uniqueCouponCode('EXPIRED');
      await seedCoupon({
        code,
        validFrom: new Date(Date.now() - 2 * 60 * 60_000),
        validUntil: new Date(Date.now() - 60 * 60_000),
      });

      const res = await request(app.getHttpServer())
        .post('/api/v1/cart/coupon')
        .set('Authorization', `Bearer ${user.accessToken}`)
        .send({ code })
        .expect(400);
      expect((res.body as BusinessErrorBody).code).toBe('COUPON_EXPIRED');
    });

    it('cupón desactivado → 400 COUPON_INACTIVE', async () => {
      const user = await registerUser();
      await addAmpleItem(user.accessToken);
      const code = uniqueCouponCode('INACTIVE');
      await seedCoupon({ code, active: false });

      const res = await request(app.getHttpServer())
        .post('/api/v1/cart/coupon')
        .set('Authorization', `Bearer ${user.accessToken}`)
        .send({ code })
        .expect(400);
      expect((res.body as BusinessErrorBody).code).toBe('COUPON_INACTIVE');
    });

    it('carrito bajo el mínimo requerido → 400 COUPON_MIN_AMOUNT_NOT_MET', async () => {
      const user = await registerUser();
      await addAmpleItem(user.accessToken); // subtotal = 8900
      const code = uniqueCouponCode('MINAMT');
      await seedCoupon({ code, minOrderAmountCents: 999_999 });

      const res = await request(app.getHttpServer())
        .post('/api/v1/cart/coupon')
        .set('Authorization', `Bearer ${user.accessToken}`)
        .send({ code })
        .expect(400);
      expect((res.body as BusinessErrorBody).code).toBe(
        'COUPON_MIN_AMOUNT_NOT_MET',
      );
    });
  });

  describe('T082 — dos redenciones concurrentes del último uso disponible', () => {
    it('dos Orders concurrentes con el mismo cupón (maxTotalUses=1) → solo una redención se registra, used_count nunca pasa de 1', async () => {
      // La redención real (trg_order_redeem_coupon) se dispara en el INSERT
      // de "order", no en /checkout (que solo crea el StockHold + Stripe
      // Session) — el mecanismo bajo prueba es el UPDATE condicional atómico
      // del trigger, así que se ejercita con dos INSERT concurrentes contra
      // "order" (mismo patrón de Promise.all de checkout.e2e-spec.ts,
      // adaptado al punto real de la carrera — research.md §12).
      const userA = await registerUser();
      const userB = await registerUser();
      const code = uniqueCouponCode('RACE');
      const coupon = await seedCoupon({ code, maxTotalUses: 1 });

      const cartRepo = dataSource.getRepository(Cart);
      const orderRepo = dataSource.getRepository(Order);

      const makeOrder = async (userId: string) => {
        const cart = await cartRepo.save(
          cartRepo.create({ userId, status: CartStatus.ACTIVE }),
        );
        return orderRepo.save(
          orderRepo.create({
            userId,
            cartId: cart.id,
            fulfillmentType: FulfillmentType.DELIVERY,
            pickupLocationId: null,
            deliveryFeeCents: 1000,
            deliveryFormattedAddress: 'Av. Siempre Viva 742, Lima',
            deliveryLatitude: '-12.0464000',
            deliveryLongitude: '-77.0428000',
            couponCode: code,
            discountCents: 1000,
            status: OrderStatus.PAID,
            totalCents: 9900,
            currency: 'PEN',
          }),
        );
      };

      const [orderA, orderB] = await Promise.all([
        makeOrder(userA.userId),
        makeOrder(userB.userId),
      ]);

      // Ambas Orders se crean con éxito — el trigger NUNCA aborta el INSERT
      // aunque el cupón se agote en esa ventana de milisegundos
      // (data-model.md §Triggers, trg_order_redeem_coupon).
      expect(orderA.id).toBeDefined();
      expect(orderB.id).toBeDefined();

      const redemptions = await dataSource
        .getRepository(CouponRedemption)
        .find({ where: { couponId: coupon.id } });
      expect(redemptions.length).toBe(1);
      expect([orderA.id, orderB.id]).toContain(redemptions[0].orderId);

      const updatedCoupon = await dataSource
        .getRepository(Coupon)
        .findOne({ where: { id: coupon.id } });
      expect(updatedCoupon?.usedCount).toBe(1);
    });
  });
});
