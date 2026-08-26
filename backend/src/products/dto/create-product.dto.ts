import { IsOptional, IsString, IsUUID, IsNotEmpty } from 'class-validator';

// T069 — creación de producto (sin variantes aún, se agregan vía POST /:id/variants).
export class CreateProductDto {
  @IsString()
  @IsNotEmpty()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsUUID()
  categoryId: string;
}
