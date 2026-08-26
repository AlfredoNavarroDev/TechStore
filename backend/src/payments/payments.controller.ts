import {
  BadRequestException,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { Request } from 'express';
import Stripe from 'stripe';
import { StripeService } from './stripe.service';
import { PaymentsService } from './payments.service';
import { Public } from '../common/decorators/public.decorator';

// T057 — POST /payments/webhook: firma verificada con STRIPE_WEBHOOK_SECRET
// (research.md §4). Requiere el body crudo (sin parsear) — ver main.ts
// (`rawBody: true`) — la verificación de firma HMAC necesita los bytes exactos.
@Controller({ path: 'payments', version: '1' })
export class PaymentsController {
  constructor(
    private readonly stripeService: StripeService,
    private readonly paymentsService: PaymentsService,
  ) {}

  @Public()
  @HttpCode(HttpStatus.OK)
  @Post('webhook')
  async handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string | undefined,
  ): Promise<{ received: true }> {
    if (!signature || !req.rawBody) {
      throw new BadRequestException('Falta la firma o el body de Stripe.');
    }

    let event: Stripe.Event;
    try {
      event = this.stripeService.constructWebhookEvent(req.rawBody, signature);
    } catch {
      throw new BadRequestException('Firma de Stripe inválida.');
    }

    if (event.type === 'checkout.session.completed') {
      await this.paymentsService.confirmCheckoutSession(event.data.object);
    }

    return { received: true };
  }
}
