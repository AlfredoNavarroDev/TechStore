import { IsOptional, IsString, IsUUID, IsNotEmpty } from 'class-validator';

// T069 — edición parcial de producto.
export class UpdateProductDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  name?: string;

  @IsOptional()
  @IsString()
  description?: string;

  @IsOptional()
  @IsString()
  brand?: string;

  @IsOptional()
  @IsUUID()
  categoryId?: string;
}
