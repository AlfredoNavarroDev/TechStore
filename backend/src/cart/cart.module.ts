import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Cart } from './entities/cart.entity';
import { CartItem } from './entities/cart-item.entity';
import { StockHold } from './entities/stock-hold.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { ProductEffectiveStockView } from '../products/entities/product-effective-stock.view';
import { ProductEffectivePriceView } from '../products/entities/product-effective-price.view';
import { CartService } from './cart.service';
import { CartController } from './cart.controller';
import { CartCouponController } from './coupon.controller';
import { CheckoutService } from './checkout.service';
import { CheckoutController } from './checkout.controller';
import { PaymentsModule } from '../payments/payments.module';
import { CouponsModule } from '../coupons/coupons.module';
import { RecommendationsModule } from '../recommendations/recommendations.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      Cart,
      CartItem,
      StockHold,
      ProductVariant,
      ProductEffectiveStockView,
      ProductEffectivePriceView,
    ]),
    PaymentsModule,
    CouponsModule,
    RecommendationsModule,
  ],
  controllers: [CartController, CartCouponController, CheckoutController],
  providers: [CartService, CheckoutService],
  exports: [CartService],
})
export class CartModule {}
