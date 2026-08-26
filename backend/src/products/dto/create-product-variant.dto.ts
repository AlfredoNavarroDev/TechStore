import { IsInt, IsObject, IsOptional, Min } from 'class-validator';

// T069 — creación de variante (data-model.md §ProductVariant). attributes es
// jsonb libre (ej. { color, capacidad }) — no se valida su forma interna.
export class CreateProductVariantDto {
  @IsOptional()
  @IsObject()
  attributes?: Record<string, string>;

  @IsInt()
  @Min(0)
  priceCents: number;

  @IsInt()
  @Min(0)
  stockQuantity: number;
}
