import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { CouponDiscountType } from '../entities/coupon.entity';

// T089 — POST /api/v1/coupons (ADMIN).
export class CreateCouponDto {
  @IsString()
  @IsNotEmpty()
  code: string;

  @IsEnum(CouponDiscountType)
  discountType: CouponDiscountType;

  @IsInt()
  @Min(1)
  discountValue: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  minOrderAmountCents?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxTotalUses?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  maxUsesPerUser?: number;

  @IsISO8601()
  validFrom: string;

  @IsISO8601()
  validUntil: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
