import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Product } from './entities/product.entity';
import { ProductVariant } from './entities/product-variant.entity';
import { ProductImage } from './entities/product-image.entity';
import { ProductEffectiveStockView } from './entities/product-effective-stock.view';
import { ProductEffectivePriceView } from './entities/product-effective-price.view';
import { ProductsService } from './products.service';
import { ProductsController } from './products.controller';
import { ProductImagesController } from './product-images.controller';
import { ProductImagesService } from './product-images.service';
import { RemoteStorageService } from './remote-storage.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Product,
      ProductVariant,
      ProductImage,
      ProductEffectiveStockView,
      ProductEffectivePriceView,
    ]),
  ],
  controllers: [ProductsController, ProductImagesController],
  providers: [ProductsService, ProductImagesService, RemoteStorageService],
  exports: [ProductsService],
})
export class ProductsModule {}
