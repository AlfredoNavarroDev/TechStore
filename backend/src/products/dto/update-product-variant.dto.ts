import { IsInt, IsObject, IsOptional, Min } from 'class-validator';

// T069 — edición parcial de variante, incluye stock (data-model.md §ProductVariant).
// Cualquier violación de chk_stock_non_negative se traduce vía GlobalExceptionFilter.
export class UpdateProductVariantDto {
  @IsOptional()
  @IsObject()
  attributes?: Record<string, string>;

  @IsOptional()
  @IsInt()
  @Min(0)
  priceCents?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  stockQuantity?: number;
}
