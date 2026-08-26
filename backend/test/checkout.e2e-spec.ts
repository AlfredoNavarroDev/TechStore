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
import { StripeService } from '../src/payments/stripe.service';

interface TokenPairBody {
  accessToken: string;
  refreshToken: string;
}

interface BusinessErrorBody {
  statusCode: number;
  code: string;
  message: string;
}

interface CartItemView {
  id: string;
  productVariantId: string;
  quantity: number;
  unitPriceCents: number;
  productName: string;
  effectiveStock: number;
}

interface CartViewBody {
  id: string;
  guest: boolean;
  items: CartItemView[];
  subtotalCents: number;
}

interface CheckoutResultBody {
  checkoutUrl: string;
}

// Ids sembrados por CatalogSeed1787199286289 (T033).
const LOW_STOCK_VARIANT_ID = 'a3f1c8e2-3333-4a33-8a33-000000000002'; // Laptop Pro 14" 32GB/1TB, stock 5
const AMPLE_STOCK_VARIANT_ID = 'a3f1c8e2-3333-4a33-8a33-000000000003'; // Mouse negro, stock 50

const uniqueEmail = () =>
  `test-${Date.now()}-${Math.random().toString(36).slice(2)}@techstore.test`;

const deliveryBody = (fulfillmentType: 'DELIVERY' = 'DELIVERY') => ({
  fulfillmentType,
  deliveryAddress: {
    formattedAddress: 'Av. Siempre Viva 742, Lima',
    latitude: -12.0464,
    longitude: -77.0428,
  },
});

// Conexión real a Neon Postgres (research.md — sin contenedores locales); el
// arranque de Nest + reserveStock ahora también consulta v_product_effective_price
// por ítem (FR-035, checkout.service.ts) — puede superar el timeout de hook
// por defecto (5s) de Jest, igual que el resto de la suite e2e.
jest.setTimeout(30_000);

/**
 * T039/T040/T041 — checkout (US2, Principio III NON-NEGOTIABLE): stock
 * insuficiente al momento del checkout (no del add-to-cart), pago fallido con
 * carrito intacto (FR-010), y concurrencia por la última unidad de stock.
 */
describe('Checkout (e2e)', () => {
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

  // Los StockHold sobre la variante de bajo stock (id ...0002, stock=5) tienen
  // TTL de 15 min y NO se auto-borran (research.md §3, "un hold vencido deja
  // de contar sin borrarse activamente") — sin este cleanup, un hold creado
  // por un test (ej. el checkout exitoso de User B en T039) sigue contando
  // como reservado para el siguiente test (T041), o para una re-corrida de
  // esta misma suite dentro de la ventana de 15 min, y contamina la
  // disponibilidad efectiva. Se limpia antes de cada test para aislar casos.
  beforeEach(async () => {
    await dataSource.query(
      'DELETE FROM stock_hold WHERE product_variant_id = $1',
      [LOW_STOCK_VARIANT_ID],
    );
  });

  async function registerUser(): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: uniqueEmail(),
        password: 'Str0ngPass!',
        name: 'Test User',
      })
      .expect(201);
    return (res.body as TokenPairBody).accessToken;
  }

  async function addItem(
    accessToken: string,
    productVariantId: string,
    quantity: number,
  ): Promise<CartViewBody> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ productVariantId, quantity })
      .expect(201);
    return res.body as CartViewBody;
  }

  it('POST /api/v1/checkout: stock suficiente al agregar pero consumido por otro carrito antes del checkout → 409 INSUFFICIENT_STOCK (T039)', async () => {
    const userAToken = await registerUser();
    const userBToken = await registerUser();

    // User A reserva toda la disponibilidad visible (stock = 5) en su carrito.
    await addItem(userAToken, LOW_STOCK_VARIANT_ID, 5);

    // User B toma una porción (3) y llega primero al checkout → crea un
    // StockHold de 3 sobre la misma variante, reduciendo la disponibilidad
    // efectiva para cualquier otro carrito a 5 - 3 = 2.
    await addItem(userBToken, LOW_STOCK_VARIANT_ID, 3);
    const userBCheckoutRes = await request(app.getHttpServer())
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${userBToken}`)
      .send(deliveryBody())
      .expect(201);
    expect(
      (userBCheckoutRes.body as CheckoutResultBody).checkoutUrl,
    ).toBeDefined();

    // User A pide 5, pero ya solo quedan 2 disponibles → InsufficientStockException.
    const userACheckoutRes = await request(app.getHttpServer())
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${userAToken}`)
      .send(deliveryBody())
      .expect(409);
    expect((userACheckoutRes.body as BusinessErrorBody).code).toBe(
      'INSUFFICIENT_STOCK',
    );
  }, 20_000);

  it('POST /api/v1/checkout: dos requests concurrentes por la última unidad de stock → solo uno gana (T041)', async () => {
    const userAToken = await registerUser();
    const userBToken = await registerUser();

    // Ambos usuarios agregan toda la disponibilidad (5) a su propio carrito —
    // el add-to-cart solo valida stock efectivo, no reserva nada todavía.
    await addItem(userAToken, LOW_STOCK_VARIANT_ID, 5);
    await addItem(userBToken, LOW_STOCK_VARIANT_ID, 5);

    const [resA, resB] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/checkout')
        .set('Authorization', `Bearer ${userAToken}`)
        .send(deliveryBody()),
      request(app.getHttpServer())
        .post('/api/v1/checkout')
        .set('Authorization', `Bearer ${userBToken}`)
        .send(deliveryBody()),
    ]);

    const results = [resA, resB];
    const successes = results.filter((r) => r.status >= 200 && r.status < 300);
    const failures = results.filter((r) => r.status === 409);

    expect(successes.length).toBe(1);
    expect(failures.length).toBe(1);
    expect((successes[0].body as CheckoutResultBody).checkoutUrl).toBeDefined();
    expect((failures[0].body as BusinessErrorBody).code).toBe(
      'INSUFFICIENT_STOCK',
    );
  }, 20_000);
});

/**
 * T040 — Stripe falla al crear la sesión → PaymentFailedException (402), y el
 * carrito no se toca (FR-010). Módulo de test separado con StripeService
 * mockeado — el resto de la app (Postgres, Redis) sigue siendo real.
 */
describe('Checkout con Stripe caído (e2e)', () => {
  let app: INestApplication<App>;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(StripeService)
      .useValue({
        createCheckoutSession: jest
          .fn()
          .mockRejectedValue(new Error('stripe down')),
        constructWebhookEvent: jest.fn(),
      })
      .compile();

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

  it('POST /api/v1/checkout: pago fallido → 402 PAYMENT_FAILED y el carrito sigue intacto (T040, FR-010)', async () => {
    const registerRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: uniqueEmail(),
        password: 'Str0ngPass!',
        name: 'Test User',
      })
      .expect(201);
    const accessToken = (registerRes.body as TokenPairBody).accessToken;

    const addRes = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ productVariantId: AMPLE_STOCK_VARIANT_ID, quantity: 2 })
      .expect(201);
    const cartBefore = addRes.body as CartViewBody;

    const checkoutRes = await request(app.getHttpServer())
      .post('/api/v1/checkout')
      .set('Authorization', `Bearer ${accessToken}`)
      .send(deliveryBody())
      .expect(402);
    expect((checkoutRes.body as BusinessErrorBody).code).toBe('PAYMENT_FAILED');

    const cartAfterRes = await request(app.getHttpServer())
      .get('/api/v1/cart')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    const cartAfter = cartAfterRes.body as CartViewBody;

    expect(cartAfter.items.length).toBe(cartBefore.items.length);
    const itemAfter = cartAfter.items.find(
      (i) => i.productVariantId === AMPLE_STOCK_VARIANT_ID,
    );
    expect(itemAfter).toBeDefined();
    expect(itemAfter?.quantity).toBe(2);
  });
});
