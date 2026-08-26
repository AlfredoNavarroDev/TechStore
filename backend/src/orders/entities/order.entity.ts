import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Cart } from '../../cart/entities/cart.entity';
import { PickupLocation } from '../../pickup-locations/entities/pickup-location.entity';

export enum FulfillmentType {
  DELIVERY = 'DELIVERY',
  PICKUP = 'PICKUP',
}

// Máquina de estados (data-model.md §Order):
// PENDING_PAYMENT → PAID → PREPARING → (DELIVERY: OUT_FOR_DELIVERY → DELIVERED)
//                                       (PICKUP: READY_FOR_PICKUP → PICKED_UP)
// PENDING_PAYMENT → CANCELLED
export enum OrderStatus {
  PENDING_PAYMENT = 'PENDING_PAYMENT',
  PAID = 'PAID',
  PREPARING = 'PREPARING',
  OUT_FOR_DELIVERY = 'OUT_FOR_DELIVERY',
  DELIVERED = 'DELIVERED',
  READY_FOR_PICKUP = 'READY_FOR_PICKUP',
  PICKED_UP = 'PICKED_UP',
  CANCELLED = 'CANCELLED',
}

// T045 — pedido (data-model.md §Order). Registro financiero: FKs a User/Cart/
// PickupLocation son RESTRICT (data-model.md §Estrategia ON DELETE).
@Entity('order')
export class Order {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'user_id' })
  @Index('idx_order_user')
  userId: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column({ type: 'uuid', name: 'cart_id' })
  cartId: string;

  @ManyToOne(() => Cart, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'cart_id' })
  cart: Cart;

  @Column({
    type: 'enum',
    enum: FulfillmentType,
    enumName: 'fulfillment_type',
    name: 'fulfillment_type',
  })
  fulfillmentType: FulfillmentType;

  @Column({ type: 'uuid', name: 'pickup_location_id', nullable: true })
  @Index('idx_order_pickup_location')
  pickupLocationId: string | null;

  @ManyToOne(() => PickupLocation, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'pickup_location_id' })
  pickupLocation: PickupLocation | null;

  @Column({ type: 'integer', name: 'delivery_fee_cents', default: 0 })
  deliveryFeeCents: number;

  @Column({
    type: 'varchar',
    length: 500,
    name: 'delivery_formatted_address',
    nullable: true,
  })
  deliveryFormattedAddress: string | null;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 7,
    name: 'delivery_latitude',
    nullable: true,
  })
  deliveryLatitude: string | null;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 7,
    name: 'delivery_longitude',
    nullable: true,
  })
  deliveryLongitude: string | null;

  @Column({ type: 'uuid', name: 'assigned_delivery_user_id', nullable: true })
  assignedDeliveryUserId: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_delivery_user_id' })
  assignedDeliveryUser: User | null;

  @Column({ type: 'varchar', length: 50, name: 'coupon_code', nullable: true })
  couponCode: string | null;

  @Column({ type: 'integer', name: 'discount_cents', default: 0 })
  discountCents: number;

  @Column({ type: 'enum', enum: OrderStatus, enumName: 'order_status' })
  status: OrderStatus;

  @Column({ type: 'integer', name: 'total_cents' })
  totalCents: number;

  @Column({ type: 'varchar', length: 3, default: 'PEN' })
  currency: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
