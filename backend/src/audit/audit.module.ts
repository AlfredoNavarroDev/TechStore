import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AuditLog } from './entities/audit-log.entity';
import { AuditService } from './audit.service';
import { AuditInterceptor } from './audit.interceptor';
import { AuditController } from './audit.controller';
import { User } from '../users/entities/user.entity';
import { Product } from '../products/entities/product.entity';
import { ProductVariant } from '../products/entities/product-variant.entity';
import { Category } from '../categories/entities/category.entity';
import { Coupon } from '../coupons/entities/coupon.entity';
import { Promotion } from '../promotions/entities/promotion.entity';
import { Order } from '../orders/entities/order.entity';

// AuditInterceptor global (APP_INTERCEPTOR): corre en cada request pero se
// auto-descarta de inmediato si el handler no tiene @Audited() — más simple que
// requerir @UseInterceptors(AuditInterceptor) repetido en cada controller mutante
// (research.md §14, Principio V).
@Module({
  imports: [
    TypeOrmModule.forFeature([
      AuditLog,
      User,
      Product,
      ProductVariant,
      Category,
      Coupon,
      Promotion,
      Order,
    ]),
  ],
  controllers: [AuditController],
  providers: [
    AuditService,
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
  exports: [AuditService],
})
export class AuditModule {}
