import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { DataSource, In, QueryFailedError } from 'typeorm';
import Stripe from 'stripe';
import {
  Order,
  OrderStatus,
  FulfillmentType,
} from '../orders/entities/order.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { Payment, PaymentStatus } from './entities/payment.entity';
import { CartItem } from '../cart/entities/cart-item.entity';
import { ProductEffectivePriceView } from '../products/entities/product-effective-price.view';
import { RedisService } from '../cache/redis.service';
import { RecommendationsService } from '../recommendations/recommendations.service';
import { UsersService } from '../users/users.service';
import { EmailService } from '../email/email.service';
import { orderConfirmationEmail } from '../email/templates/order-confirmation';

interface PgDriverError {
  code?: string;
  constraint?: string;
}

// T057 — confirma el pago dentro de UNA transacción: INSERT Order → INSERT
// Payment (constraint único = idempotencia ante reintentos del webhook) →
// INSERT OrderItem por ítem (dispara trg_order_item_settle_inventory +
// trg_cart_convert_on_order, data-model.md §Triggers, research.md §§4, 6).
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly redis: RedisService,
    private readonly recommendations: RecommendationsService,
    private readonly usersService: UsersService,
    private readonly emailService: EmailService,
    private readonly config: ConfigService,
  ) {}

  async confirmCheckoutSession(
    session: Stripe.Checkout.Session,
  ): Promise<void> {
    if (session.payment_status !== 'paid') {
      // Sesión no pagada (expirada/cancelada) — no se crea Order, el carrito
      // sigue intacto (FR-010). Nada que hacer.
      return;
    }

    const metadata = session.metadata ?? {};
    const cartId = metadata.cartId;
    const userId = metadata.userId;
    if (!cartId || !userId) {
      this.logger.error(
        `Checkout Session ${session.id} sin metadata cartId/userId — no se puede confirmar.`,
      );
      return;
    }

    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    // Declarado afuera del try: el email post-transacción (después del
    // try/catch/finally) necesita leer order.* — y un `const` adentro del
    // try queda fuera de alcance ahí. El `!` es seguro porque la única forma
    // de llegar al código después del bloque es que el try haya terminado
    // sin lanzar (el catch siempre retorna o relanza), y la asignación real
    // ocurre antes del primer `await` que podría fallar después de ella.
    let order!: Order;

    try {
      const cartItems = await queryRunner.manager
        .getRepository(CartItem)
        .find({ where: { cartId } });

      // FR-035 — el precio congelado en OrderItem.unitPriceCents debe reflejar
      // la Promotion vigente (v_product_effective_price), no el precio base
      // de ProductVariant (mismo criterio ya aplicado en checkout.service.ts
      // al crear la Stripe Checkout Session).
      const variantIds = cartItems.map((item) => item.productVariantId);
      const effectivePrices = variantIds.length
        ? await queryRunner.manager
            .getRepository(ProductEffectivePriceView)
            .find({ where: { productVariantId: In(variantIds) } })
        : [];
      const priceByVariantId = new Map(
        effectivePrices.map((v) => [v.productVariantId, v.effectivePriceCents]),
      );

      const deliveryFeeCents = Number(metadata.deliveryFeeCents ?? '0');
      const discountCents = Number(metadata.discountCents ?? '0');
      const couponCode = metadata.couponCode || null;
      const itemsTotalCents = cartItems.reduce(
        (sum, item) =>
          sum +
          (priceByVariantId.get(item.productVariantId) ?? 0) * item.quantity,
        0,
      );

      // T090 — couponCode viajó en la metadata de la Checkout Session
      // (checkout.service.ts) ya revalidado; al insertarse acá con el código
      // presente, trg_order_redeem_coupon (migración Coupons) hace la
      // redención atómica (incrementa Coupon.usedCount + inserta
      // CouponRedemption) — o la salta en silencio si el cupón se agotó justo
      // en esta ventana, sin abortar el Order (data-model.md §Triggers).
      order = await queryRunner.manager.getRepository(Order).save({
        userId,
        cartId,
        fulfillmentType: metadata.fulfillmentType as FulfillmentType,
        pickupLocationId: metadata.pickupLocationId || null,
        deliveryFeeCents,
        deliveryFormattedAddress: metadata.deliveryFormattedAddress || null,
        deliveryLatitude: metadata.deliveryLatitude || null,
        deliveryLongitude: metadata.deliveryLongitude || null,
        couponCode,
        discountCents,
        status: OrderStatus.PAID,
        totalCents: itemsTotalCents - discountCents + deliveryFeeCents,
        currency: 'PEN',
      });

      await queryRunner.manager.getRepository(Payment).save({
        orderId: order.id,
        provider: 'stripe',
        providerSessionId: session.id,
        status: PaymentStatus.SUCCEEDED,
        amountCents: session.amount_total ?? itemsTotalCents + deliveryFeeCents,
      });

      const orderItemRepo = queryRunner.manager.getRepository(OrderItem);
      for (const item of cartItems) {
        await orderItemRepo.save({
          orderId: order.id,
          productVariantId: item.productVariantId,
          quantity: item.quantity,
          unitPriceCents: priceByVariantId.get(item.productVariantId) ?? 0,
        });
      }

      await queryRunner.commitTransaction();
      // Stock recién descontado (trg_order_item_settle_inventory) — el
      // catálogo cacheado por ProductsService debe reflejarlo ya, no esperar
      // el TTL (RedisService.getCatalogVersion).
      await this.redis.bumpCatalogVersion();
      await this.recommendations.recordPurchase(
        userId,
        cartItems.map((item) => item.productVariantId),
      );
    } catch (error) {
      await queryRunner.rollbackTransaction();
      if (this.isDuplicatePaymentError(error)) {
        this.logger.log(
          `Checkout Session ${session.id} ya procesada — reintento de webhook ignorado (idempotencia).`,
        );
        return;
      }
      throw error;
    } finally {
      await queryRunner.release();
    }

    try {
      const user = await this.usersService.findById(userId);
      if (user) {
        const itemsWithNames = await this.dataSource
          .getRepository(OrderItem)
          .find({
            where: { orderId: order.id },
            relations: { productVariant: { product: true } },
          });
        const frontendUrl =
          this.config.get<string>('FRONTEND_URL') ?? 'http://localhost:3000';
        await this.emailService.send({
          to: user.email,
          ...orderConfirmationEmail({
            customerName: user.name,
            orderId: order.id,
            items: itemsWithNames.map((item) => ({
              name: item.productVariant.product.name,
              quantity: item.quantity,
              unitPriceCents: item.unitPriceCents,
            })),
            deliveryFeeCents: order.deliveryFeeCents,
            discountCents: order.discountCents,
            totalCents: order.totalCents,
            deliveryAddress: order.deliveryFormattedAddress,
            orderUrl: `${frontendUrl}/orders`,
          }),
        });
      }
    } catch (error) {
      // El Order ya está commiteado en este punto — una falla acá (p.ej. un
      // hiccup de DB al re-consultar OrderItem o al buscar el User) nunca
      // debe propagarse: dejaría el webhook de Stripe respondiendo no-2xx
      // para un pago ya exitoso, y el reintento de Stripe caería en
      // isDuplicatePaymentError y retornaría temprano sin reintentar el
      // email. Se loguea y se traga.
      this.logger.error(
        `Fallo al enviar confirmación de pedido ${order.id}`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  private isDuplicatePaymentError(error: unknown): boolean {
    if (!(error instanceof QueryFailedError)) return false;
    const driverError = error.driverError as PgDriverError | undefined;
    return (
      driverError?.code === '23505' &&
      driverError?.constraint === 'UQ_payment_provider_session_id'
    );
  }
}
