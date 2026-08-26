import { IsEnum } from 'class-validator';
import { OrderStatus } from '../entities/order.entity';

// T079 — PATCH /orders/:id/status (FR-017, FR-018): transición de estado.
export class UpdateOrderStatusDto {
  @IsEnum(OrderStatus)
  status: OrderStatus;
}
