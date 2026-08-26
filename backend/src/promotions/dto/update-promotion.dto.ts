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
} from 'class-validator';
import {
  PromotionDiscountType,
  PromotionScopeType,
} from '../entities/promotion.entity';

// T098 — PATCH /api/v1/promotions/:id (ADMIN, ej. activar/desactivar o
// editar vigencia). Todos opcionales — a diferencia del create, acá no se
// fuerza la coherencia scopeType/referencia con @ValidateIf porque una edición
// parcial (ej. solo `active`) no debería exigir repetir productId/brand/etc.
export class UpdatePromotionDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsEnum(PromotionDiscountType)
  discountType?: PromotionDiscountType;

  @IsOptional()
  @IsInt()
  @Min(1)
  discountValue?: number;

  @IsOptional()
  @IsEnum(PromotionScopeType)
  scopeType?: PromotionScopeType;

  @IsOptional()
  @IsUUID()
  productId?: string | null;

  @IsOptional()
  @IsString()
  brand?: string | null;

  @IsOptional()
  @IsUUID()
  categoryId?: string | null;

  @IsOptional()
  @IsISO8601()
  validFrom?: string;

  @IsOptional()
  @IsISO8601()
  validUntil?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
