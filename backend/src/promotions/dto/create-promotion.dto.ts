import {
  IsBoolean,
  IsEnum,
  IsISO8601,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  PromotionDiscountType,
  PromotionScopeType,
} from '../entities/promotion.entity';

// T098 — POST /api/v1/promotions (ADMIN). Solo uno de productId/brand/categoryId
// aplica según scopeType (data-model.md §Promotion) — @ValidateIf exige
// exactamente ese campo y prohíbe los otros dos.
export class CreatePromotionDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsEnum(PromotionDiscountType)
  discountType: PromotionDiscountType;

  @IsInt()
  @Min(1)
  discountValue: number;

  @IsEnum(PromotionScopeType)
  scopeType: PromotionScopeType;

  @ValidateIf(
    (o: CreatePromotionDto) => o.scopeType === PromotionScopeType.PRODUCT,
  )
  @IsUUID()
  productId?: string;

  @ValidateIf(
    (o: CreatePromotionDto) => o.scopeType === PromotionScopeType.BRAND,
  )
  @IsString()
  @IsNotEmpty()
  brand?: string;

  @ValidateIf(
    (o: CreatePromotionDto) => o.scopeType === PromotionScopeType.CATEGORY,
  )
  @IsUUID()
  categoryId?: string;

  @IsISO8601()
  validFrom: string;

  @IsISO8601()
  validUntil: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
