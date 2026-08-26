import {
  Body,
  Controller,
  Delete,
  Param,
  ParseArrayPipe,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { ProductImagesService } from './product-images.service';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { Audited } from '../audit/audited.decorator';

// Tipos de imagen permitidos para subir a la galería de producto.
const ALLOWED_IMAGE_CONTENT_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/avif',
  'image/gif',
] as const;

class PresignImageDto {
  @IsString()
  @IsNotEmpty()
  fileName: string;

  @IsString()
  @IsIn(ALLOWED_IMAGE_CONTENT_TYPES)
  contentType: string;
}

class CreateProductImageDto {
  @IsString()
  @IsNotEmpty()
  url: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;
}

class ReorderImageItemDto {
  @IsString()
  @IsNotEmpty()
  imageId: string;

  @IsInt()
  @Min(0)
  position: number;
}

// T069A/T069B — galería de imágenes de producto (ADMIN/INVENTORY_MANAGER).
// Flujo: presign → PUT directo del browser a R2 → confirmar (crea ProductImage).
// El binario nunca pasa por este controller (contracts/api.md §Imágenes de producto).
@Controller({ path: 'products/:id/images', version: '1' })
export class ProductImagesController {
  constructor(private readonly productImagesService: ProductImagesService) {}

  @Post('presign')
  @Roles(Role.ADMIN, Role.INVENTORY_MANAGER)
  presign(
    @Param('id', ParseUUIDPipe) productId: string,
    @Body() dto: PresignImageDto,
  ) {
    return this.productImagesService.presign(
      productId,
      dto.fileName,
      dto.contentType,
    );
  }

  @Post()
  @Roles(Role.ADMIN, Role.INVENTORY_MANAGER)
  @Audited('Product')
  create(
    @Param('id', ParseUUIDPipe) productId: string,
    @Body() dto: CreateProductImageDto,
  ) {
    return this.productImagesService.create(productId, dto.url, dto.position);
  }

  @Delete(':imageId')
  @Roles(Role.ADMIN, Role.INVENTORY_MANAGER)
  @Audited('Product')
  remove(
    @Param('id', ParseUUIDPipe) productId: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ) {
    return this.productImagesService.remove(productId, imageId);
  }

  // Body es un array plano `[{ imageId, position }]` (contracts/api.md), no un
  // objeto — el ValidationPipe global no valida arrays raíz, de ahí ParseArrayPipe acá.
  @Patch('reorder')
  @Roles(Role.ADMIN, Role.INVENTORY_MANAGER)
  @Audited('Product')
  reorder(
    @Param('id', ParseUUIDPipe) productId: string,
    @Body(
      new ParseArrayPipe({
        items: ReorderImageItemDto,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    items: ReorderImageItemDto[],
  ) {
    return this.productImagesService.reorder(productId, items);
  }
}
