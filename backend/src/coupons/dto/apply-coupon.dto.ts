import { IsNotEmpty, IsString } from 'class-validator';

// T088 — POST /api/v1/cart/coupon (previsualización).
export class ApplyCouponDto {
  @IsString()
  @IsNotEmpty()
  code: string;
}
