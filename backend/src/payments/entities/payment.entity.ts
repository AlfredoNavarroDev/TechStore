import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Order } from '../../orders/entities/order.entity';

export enum PaymentStatus {
  PENDING = 'PENDING',
  SUCCEEDED = 'SUCCEEDED',
  FAILED = 'FAILED',
}

// T046 — pago (data-model.md §Payment). providerSessionId es UNIQUE: garantiza
// idempotencia del webhook de Stripe (research.md §4).
@Entity('payment')
@Unique('UQ_payment_provider_session_id', ['providerSessionId'])
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'order_id' })
  @Index('idx_payment_order')
  orderId: string;

  @ManyToOne(() => Order, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order: Order;

  @Column({ type: 'varchar', length: 50, default: 'stripe' })
  provider: string;

  @Column({ type: 'varchar', length: 255, name: 'provider_session_id' })
  providerSessionId: string;

  @Column({ type: 'enum', enum: PaymentStatus, enumName: 'payment_status' })
  status: PaymentStatus;

  @Column({ type: 'integer', name: 'amount_cents' })
  amountCents: number;
}
