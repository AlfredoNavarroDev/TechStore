import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { CheckoutService, CheckoutResult } from './checkout.service';
import { CheckoutDto } from './dto/checkout.dto';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtPayload } from '../common/types/jwt-payload.interface';
import { UserThrottlerGuard } from '../common/guards/user-throttler.guard';

// T056 — POST /checkout (FR-008..010, FR-021, FR-024..026). Solo USER
// autenticado (checkout siempre requiere cuenta, FR-021); rate-limited por
// userId (research.md §9 — mitigación de hoarding de stock).
@Controller({ path: 'checkout', version: '1' })
@Roles(Role.USER)
export class CheckoutController {
  constructor(
    private readonly checkoutService: CheckoutService,
    private readonly config: ConfigService,
  ) {}

  @Post()
  @UseGuards(UserThrottlerGuard)
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  checkout(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CheckoutDto,
  ): Promise<CheckoutResult> {
    const frontendOrigin = this.config.get<string>('CORS_ORIGIN');
    return this.checkoutService.checkout({
      userId: user.sub,
      fulfillmentType: dto.fulfillmentType,
      pickupLocationId: dto.pickupLocationId,
      deliveryAddress: dto.deliveryAddress,
      successUrl: `${frontendOrigin}/orders/confirmation?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${frontendOrigin}/cart`,
    });
  }
}
