import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WishlistItem } from './entities/wishlist-item.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { ProductEffectiveStockView } from '../products/entities/product-effective-stock.view';
import { ProductEffectivePriceView } from '../products/entities/product-effective-price.view';
import { WishlistService } from './wishlist.service';
import { WishlistController } from './wishlist.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      WishlistItem,
      ProductVariant,
      ProductEffectiveStockView,
      ProductEffectivePriceView,
    ]),
  ],
  controllers: [WishlistController],
  providers: [WishlistService],
})
export class WishlistModule {}
