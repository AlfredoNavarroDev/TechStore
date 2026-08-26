import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

// T085 — registro de auditoría de una redención de cupón (data-model.md
// §CouponRedemption). Insertada por el trigger trg_order_redeem_coupon
// (migración Coupons), nunca directamente desde la app — de ahí que no tenga
// relaciones ManyToOne cargadas por defecto, solo los IDs crudos.
@Entity('coupon_redemption')
export class CouponRedemption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'coupon_id' })
  couponId: string;

  @Column({ type: 'uuid', name: 'user_id' })
  userId: string;

  @Column({ type: 'uuid', name: 'order_id' })
  orderId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
