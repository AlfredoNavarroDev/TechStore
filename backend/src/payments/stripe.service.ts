import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';

export interface CheckoutLineItem {
  name: string;
  quantity: number;
  unitPriceCents: number;
}

export interface CreateCheckoutSessionInput {
  orderReference: string; // cartId — enlaza la sesión con el checkout que la originó
  lineItems: CheckoutLineItem[];
  deliveryFeeCents: number;
  discountCents: number;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
}

// T055 — integración Stripe Checkout Session en PEN (research.md §4). El Order
// solo se crea al confirmar el webhook (payments.controller.ts, T057), nunca acá.
@Injectable()
export class StripeService {
  private readonly stripe: Stripe;

  constructor(private readonly config: ConfigService) {
    this.stripe = new Stripe(
      this.config.getOrThrow<string>('STRIPE_SECRET_KEY'),
    );
  }

  async createCheckoutSession(
    input: CreateCheckoutSessionInput,
  ): Promise<Stripe.Checkout.Session> {
    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] =
      input.lineItems.map((item) => ({
        price_data: {
          currency: 'pen',
          product_data: { name: item.name },
          unit_amount: item.unitPriceCents,
        },
        quantity: item.quantity,
      }));

    if (input.deliveryFeeCents > 0) {
      lineItems.push({
        price_data: {
          currency: 'pen',
          product_data: { name: 'Delivery' },
          unit_amount: input.deliveryFeeCents,
        },
        quantity: 1,
      });
    }

    // Stripe no soporta un descuento negativo como line item — se aplica como
    // coupon inline con un monto fijo (el % o monto fijo del Coupon ya se
    // resolvió a céntimos de PEN antes de llegar acá).
    const discountCouponId =
      input.discountCents > 0
        ? (
            await this.stripe.coupons.create({
              amount_off: input.discountCents,
              currency: 'pen',
              duration: 'once',
            })
          ).id
        : null;

    return this.stripe.checkout.sessions.create({
      mode: 'payment',
      client_reference_id: input.orderReference,
      line_items: lineItems,
      discounts: discountCouponId ? [{ coupon: discountCouponId }] : undefined,
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      metadata: input.metadata,
    });
  }

  constructWebhookEvent(payload: Buffer, signature: string): Stripe.Event {
    return this.stripe.webhooks.constructEvent(
      payload,
      signature,
      this.config.getOrThrow<string>('STRIPE_WEBHOOK_SECRET'),
    );
  }
}
