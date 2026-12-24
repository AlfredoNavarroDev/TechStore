import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Payment } from './entities/payment.entity';
import { Order } from '../orders/entities/order.entity';
import { OrderItem } from '../orders/entities/order-item.entity';
import { StripeService } from './stripe.service';
import { PaymentsService } from './payments.service';
import { PaymentsController } from './payments.controller';
import { RecommendationsModule } from '../recommendations/recommendations.module';
import { UsersModule } from '../users/users.module';
import { EmailModule } from '../email/email.module';

// Order/OrderItem se registran acá (no hay OrdersModule todavía, US3/T063) —
// PaymentsService los usa por queryRunner.manager, pero TypeORM igual necesita
// que algún forFeature() los declare para construir sus entity metadata.
@Module({
  imports: [
    TypeOrmModule.forFeature([Payment, Order, OrderItem]),
    RecommendationsModule,
    UsersModule,
    EmailModule,
  ],
  controllers: [PaymentsController],
  providers: [StripeService, PaymentsService],
  exports: [StripeService],
})
export class PaymentsModule {}
