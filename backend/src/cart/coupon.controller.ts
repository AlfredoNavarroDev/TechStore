import {
  Body,
  Controller,
  Delete,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { CartService, CartView } from './cart.service';
import { ApplyCouponDto } from '../coupons/dto/apply-coupon.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtPayload } from '../common/types/jwt-payload.interface';

// T088 — POST/DELETE /api/v1/cart/coupon: previsualiza y aplica (o quita) un
// cupón sobre el carrito autenticado. Sin @Public(): requiere JWT válido (el
// guard global de CommonModule), a diferencia del resto de /cart que sí
// admite invitados — aplicar un cupón sin cuenta no tiene sentido (FR-021).
@Controller({ path: 'cart', version: '1' })
export class CartCouponController {
  constructor(private readonly cartService: CartService) {}

  @Post('coupon')
  apply(
    @CurrentUser() user: JwtPayload | undefined,
    @Body() dto: ApplyCouponDto,
  ): Promise<CartView> {
    if (!user?.sub) {
      throw new UnauthorizedException(
        'Autenticación requerida para aplicar un cupón.',
      );
    }
    return this.cartService.applyCoupon(user.sub, dto.code);
  }

  @Delete('coupon')
  remove(@CurrentUser() user: JwtPayload | undefined): Promise<CartView> {
    if (!user?.sub) {
      throw new UnauthorizedException(
        'Autenticación requerida para quitar un cupón.',
      );
    }
    return this.cartService.removeCoupon(user.sub);
  }
}
