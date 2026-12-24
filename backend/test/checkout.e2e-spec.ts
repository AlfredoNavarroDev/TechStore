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
import Stripe from 'stripe';
import { AppModule } from './../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { StripeService } from '../src/payments/stripe.service';
import { PaymentsService } from '../src/payments/payments.service';
import { RedisService } from '../src/cache/redis.service';
import { EmailService, SendEmailInput } from '../src/email/email.service';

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
  let paymentsService: PaymentsService;
  let redis: RedisService;
  const fakeEmailService = { send: jest.fn().mockResolvedValue(undefined) };

  // Fixture propio de este archivo (Task 4 del fix wave): LAPTOP_PRODUCT_ID y
  // AMPLE_STOCK_VARIANT_ID (mouse) comparten brand 'TechBrand' (ver
  // CatalogSeed1787199286289), así que el test de abajo que compra ambos y
  // luego chequea /cart/suggestions pasaría igual vía el fallback por
  // categoría/marca de Postgres aunque el camino real de related:{id} en
  // Redis estuviera roto — era tan tautológico como el de
  // recommendations.e2e-spec.ts. Se reemplaza el mouse por este producto
  // nuevo, sin categoría ni marca en común con el laptop, para que la
  // aserción solo pueda pasar por la escritura real de recordPurchase.
  const fixtureSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  let fixtureCategoryId: string;
  let fixtureProductId: string;
  let fixtureVariantId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(EmailService)
      .useValue(fakeEmailService)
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
    dataSource = app.get(DataSource);
    paymentsService = moduleFixture.get(PaymentsService);
    redis = moduleFixture.get(RedisService);

    fixtureCategoryId = randomUUID();
    fixtureProductId = randomUUID();
    fixtureVariantId = randomUUID();
    await dataSource.query(
      `INSERT INTO category (id, name, slug) VALUES ($1, $2, $3)`,
      [
        fixtureCategoryId,
        `E2E Checkout Cat ${fixtureSuffix}`,
        `e2e-checkout-cat-${fixtureSuffix}`,
      ],
    );
    await dataSource.query(
      `INSERT INTO product (id, name, description, brand, category_id) VALUES ($1, $2, NULL, $3, $4)`,
      [
        fixtureProductId,
        `E2E Checkout Product ${fixtureSuffix}`,
        `Brand-E2E-Checkout-${fixtureSuffix}`,
        fixtureCategoryId,
      ],
    );
    await dataSource.query(
      `INSERT INTO product_variant (id, product_id, attributes, price_cents, stock_quantity) VALUES ($1, $2, '{}'::jsonb, 1000, 1000)`,
      [fixtureVariantId, fixtureProductId],
    );
  });

  afterAll(async () => {
    // El test de abajo compra fixtureVariantId de verdad (confirmCheckoutSession)
    // — eso deja filas en order_item y cart_item (trg_cart_convert_on_order
    // solo marca Cart.status = CONVERTED, no borra cart_item) apuntando a la
    // variante con ON DELETE RESTRICT. Sin borrarlas primero, el DELETE de
    // product_variant de abajo falla con una violación de FK.
    await dataSource.query(
      `DELETE FROM order_item WHERE product_variant_id = $1`,
      [fixtureVariantId],
    );
    await dataSource.query(
      `DELETE FROM cart_item WHERE product_variant_id = $1`,
      [fixtureVariantId],
    );
    await dataSource.query(`DELETE FROM product_variant WHERE id = $1`, [
      fixtureVariantId,
    ]);
    await dataSource.query(`DELETE FROM product WHERE id = $1`, [
      fixtureProductId,
    ]);
    await dataSource.query(`DELETE FROM category WHERE id = $1`, [
      fixtureCategoryId,
    ]);
    await app.close();
  });

  // Los StockHold sobre la variante de bajo stock (id ...0002, stock=5) tienen
  // TTL de 15 min y NO se auto-borran (research.md §3, "un hold vencido deja
  // de contar sin borrarse activamente") — sin este cleanup, un hold creado
  // por un test (ej. el checkout exitoso de User B en T039) sigue contando
  // como reservado para el siguiente test (T041), o para una re-corrida de
  // esta misma suite dentro de la ventana de 15 min, y contamina la
  // disponibilidad efectiva. Se limpia antes de cada test para aislar casos.
  // T2 (recomendaciones) — confirmCheckoutSession llamado directamente crea un
  // Order/OrderItem real y dispara trg_order_item_settle_inventory, que
  // decrementa product_variant.stock_quantity de forma permanente (no hay
  // trigger de reversión al borrar el Order, y global-teardown.ts solo borra
  // filas, no restaura stock). Sin este reset, una corrida de ese test deja el
  // fixture compartido (stock sembrado por CatalogSeed1787199286289: 5 y 50)
  // por debajo de lo que T039/T041 asumen. Se reestablece acá para que la
  // suite sea idempotente sin importar cuántas veces se corra.
  beforeEach(async () => {
    await dataSource.query(
      'DELETE FROM stock_hold WHERE product_variant_id = $1',
      [LOW_STOCK_VARIANT_ID],
    );
    await dataSource.query(
      'UPDATE product_variant SET stock_quantity = 5 WHERE id = $1',
      [LOW_STOCK_VARIANT_ID],
    );
    await dataSource.query(
      'UPDATE product_variant SET stock_quantity = 50 WHERE id = $1',
      [AMPLE_STOCK_VARIANT_ID],
    );
  });

  async function registerUser(): Promise<string> {
    const res = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: uniqueEmail(),
        password: 'Str0ngPass!',
        name: 'Test User',
        phone: '+51999999999',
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

  it('tras confirmar el pago, related:{id} suma el par de productos comprados y popular:global crece (hook de recomendaciones)', async () => {
    const email = uniqueEmail();
    const registerRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email,
        password: 'Str0ngPass!',
        name: 'Test User',
        phone: '+51999999999',
      })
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

    const relatedBefore =
      (await redis.client.zScore(
        `related:${laptopProductId}`,
        mouseProductId,
      )) ?? 0;
    const popularBefore =
      (await redis.client.zScore('popular:global', laptopProductId)) ?? 0;

    const fakeSession = {
      id: `e2e-confirm-${Date.now()}`,
      payment_status: 'paid',
      amount_total: 100,
      metadata: {
        cartId: cart.id,
        userId,
        fulfillmentType: 'DELIVERY',
        deliveryFormattedAddress: 'Av. Siempre Viva 742, Lima',
      },
    } as unknown as Stripe.Checkout.Session;
    await paymentsService.confirmCheckoutSession(fakeSession);

    const relatedScore = await redis.client.zScore(
      `related:${laptopProductId}`,
      mouseProductId,
    );
    expect((relatedScore ?? 0) - relatedBefore).toBe(1);
    const popularAfter = await redis.client.zScore(
      'popular:global',
      laptopProductId,
    );
    expect(popularAfter).toBe(popularBefore + 1);

    // Este confirmCheckoutSession real decrementó stock_quantity vía
    // trg_order_item_settle_inventory (ver comentario en el beforeEach) — se
    // repone acá además del reset del próximo beforeEach, para que el fixture
    // quede en su valor sembrado incluso si esta suite no se vuelve a correr.
    await dataSource.query(
      'UPDATE product_variant SET stock_quantity = stock_quantity + 1 WHERE id = $1',
      [LOW_STOCK_VARIANT_ID],
    );
    await dataSource.query(
      'UPDATE product_variant SET stock_quantity = stock_quantity + 1 WHERE id = $1',
      [AMPLE_STOCK_VARIANT_ID],
    );
  }, 20_000);

  it('confirmCheckoutSession envía el email de confirmación con el nombre del producto comprado (Task 7)', async () => {
    const email = uniqueEmail();
    const registerRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email,
        password: 'Str0ngPass!',
        name: 'Test User',
        phone: '+51999999999',
      })
      .expect(201);
    const accessToken = (registerRes.body as TokenPairBody).accessToken;
    const userRows = await dataSource.query<{ id: string }[]>(
      'SELECT id FROM "user" WHERE email = $1',
      [email],
    );
    const userId = userRows[0].id;

    const cart = await addItem(accessToken, fixtureVariantId, 1);

    fakeEmailService.send.mockClear();
    const fakeSession = {
      id: `e2e-confirm-email-${Date.now()}`,
      payment_status: 'paid',
      amount_total: 1000,
      metadata: {
        cartId: cart.id,
        userId,
        fulfillmentType: 'DELIVERY',
        deliveryFormattedAddress: 'Av. Siempre Viva 742, Lima',
      },
    } as unknown as Stripe.Checkout.Session;
    await paymentsService.confirmCheckoutSession(fakeSession);

    const calls = fakeEmailService.send.mock.calls as [SendEmailInput][];
    const confirmationCall = calls.find((call) => call[0].to === email);
    expect(confirmationCall).toBeDefined();
    expect(confirmationCall?.[0].html).toContain(
      `E2E Checkout Product ${fixtureSuffix}`,
    );
  }, 20_000);

  it('POST /api/v1/cart/items actualiza recent:user:{id} con el producto agregado', async () => {
    const email = uniqueEmail();
    const registerRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email,
        password: 'Str0ngPass!',
        name: 'Test User',
        phone: '+51999999999',
      })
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

    // userId es fresco (registrado en este test) — recent:user:{id} no es un
    // fixture compartido con otras specs, así que del()+valor absoluto acá es
    // seguro (a diferencia de related:{id}, ver nota del test siguiente).
    await redis.del(`recent:user:${userId}`);
    await addItem(accessToken, AMPLE_STOCK_VARIANT_ID, 1);

    const score = await redis.client.zScore(
      `recent:user:${userId}`,
      mouseProductId,
    );
    expect(score).not.toBeNull();

    await redis.del(`recent:user:${userId}`);
  });

  it('GET /api/v1/cart/suggestions refleja related:{id} tras una compra real (hook de recomendaciones) — no el fallback por categoría/marca', async () => {
    // Fix (Task 4, test-tautología): esta prueba compraba laptop + mouse, y
    // ambos comparten brand 'TechBrand' (CatalogSeed1787199286289) — el
    // fallback por categoría/marca de getRelatedForProducts devuelve el mouse
    // igual aunque el related:{id} real nunca se hubiera escrito, así que la
    // aserción original no probaba el hook de recomendaciones en absoluto.
    // fixtureProductId no comparte categoría ni marca con el laptop, así que
    // solo puede aparecer acá vía el related:{id} que recordPurchase escribió
    // de verdad tras confirmCheckoutSession.
    //
    // related:{laptopProductId} es el mismo fixture compartido que usa
    // recommendations.e2e-spec.ts (Task 1) para este mismo producto, y Jest
    // corre specs en paralelo sin serializar. Escribir directo en esa key
    // (incluso con zIncrBy + reverso) sigue siendo inseguro: sin try/finally
    // una aserción fallida deja el +N sin revertir para siempre, y aunque
    // hubiera try/finally, un del() destructivo de recommendations.e2e-spec.ts
    // intercalado entre el incremento y la lectura (falso negativo acá) o
    // entre la lectura y el reverso (resta sobre una key recién vaciada, deja
    // un miembro con score negativo para la siguiente corrida de esa suite)
    // sigue rompiendo ambos archivos. En vez de escribir la key a mano, se
    // genera el par con una compra real (mismo mecanismo que el test "hook de
    // recomendaciones" de arriba) — recordPurchase solo suma, nunca hace
    // falta revertir ni hacer cleanup, y la aserción de presencia (toContain)
    // tolera cualquier incremento concurrente de otras corridas/archivos
    // sobre la misma key.
    const buyerEmail = uniqueEmail();
    const buyerRegisterRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        email: buyerEmail,
        password: 'Str0ngPass!',
        name: 'Test User',
        phone: '+51999999999',
      })
      .expect(201);
    const buyerToken = (buyerRegisterRes.body as TokenPairBody).accessToken;
    const buyerRows = await dataSource.query<{ id: string }[]>(
      'SELECT id FROM "user" WHERE email = $1',
      [buyerEmail],
    );
    const buyerId = buyerRows[0].id;

    const buyerCart = await addItem(buyerToken, LOW_STOCK_VARIANT_ID, 1);
    await addItem(buyerToken, fixtureVariantId, 1);

    const fakeSession = {
      id: `e2e-suggestions-${Date.now()}`,
      payment_status: 'paid',
      amount_total: 100,
      metadata: {
        cartId: buyerCart.id,
        userId: buyerId,
        fulfillmentType: 'DELIVERY',
        deliveryFormattedAddress: 'Av. Siempre Viva 742, Lima',
      },
    } as unknown as Stripe.Checkout.Session;
    await paymentsService.confirmCheckoutSession(fakeSession);

    // Usuario distinto, cuyo carrito solo tiene el laptop — getSuggestions
    // debe reflejar el par que la compra de arriba acaba de reforzar.
    const accessToken = await registerUser();
    await addItem(accessToken, LOW_STOCK_VARIANT_ID, 1);

    const res = await request(app.getHttpServer())
      .get('/api/v1/cart/suggestions')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect((res.body as { id: string }[]).map((p) => p.id)).toContain(
      fixtureProductId,
    );
  }, 20_000);

  it('POST /api/v1/cart/items sin x-guest-cart-id (invitado nuevo) deja recent:guest:{id} no vacío con el id que el backend minteó (fix: señal de cold-start ya no se pierde)', async () => {
    // No se manda x-guest-cart-id — addItem() mintea un guestCartId nuevo
    // internamente (crypto.randomUUID()) y lo devuelve en CartView.id. Antes
    // del fix, recordCartAdd recibía el actor original (sin guestCartId), así
    // que actorKey() devolvía null y la escritura en recent:guest:{id} se
    // perdía en silencio justo en el caso de cold-start que la
    // personalización más necesita.
    const res = await request(app.getHttpServer())
      .post('/api/v1/cart/items')
      .send({ productVariantId: AMPLE_STOCK_VARIANT_ID, quantity: 1 })
      .expect(201);
    const cart = res.body as CartViewBody;
    expect(cart.guest).toBe(true);

    const mouseRows = await dataSource.query<{ product_id: string }[]>(
      'SELECT product_id FROM product_variant WHERE id = $1',
      [AMPLE_STOCK_VARIANT_ID],
    );
    const mouseProductId = mouseRows[0].product_id;

    const score = await redis.client.zScore(
      `recent:guest:${cart.id}`,
      mouseProductId,
    );
    expect(score).not.toBeNull();

    await redis.del(`recent:guest:${cart.id}`);
  });

  it('GET /api/v1/cart/suggestions responde [] si el carrito está vacío', async () => {
    const accessToken = await registerUser();
    const res = await request(app.getHttpServer())
      .get('/api/v1/cart/suggestions')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(res.body).toEqual([]);
  });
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
        phone: '+51999999999',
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
