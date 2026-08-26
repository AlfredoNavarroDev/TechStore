import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum CouponDiscountType {
  PERCENTAGE = 'PERCENTAGE',
  FIXED_AMOUNT = 'FIXED_AMOUNT',
}

// T084 — cupón de descuento (data-model.md §Coupon, FR-027/FR-029). `code` es
// único case-insensitive vía índice funcional UQ_coupon_code sobre UPPER(code)
// (migración Coupons) — la búsqueda en CouponsService replica el mismo UPPER().
@Entity('coupon')
export class Coupon {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50 })
  code: string;

  @Column({
    type: 'enum',
    enum: CouponDiscountType,
    enumName: 'coupon_discount_type',
    name: 'discount_type',
  })
  discountType: CouponDiscountType;

  @Column({ type: 'integer', name: 'discount_value' })
  discountValue: number;

  @Column({ type: 'integer', name: 'min_order_amount_cents', nullable: true })
  minOrderAmountCents: number | null;

  @Column({ type: 'integer', name: 'max_total_uses', nullable: true })
  maxTotalUses: number | null;

  @Column({ type: 'integer', name: 'max_uses_per_user', nullable: true })
  maxUsesPerUser: number | null;

  @Column({ type: 'integer', name: 'used_count', default: 0 })
  usedCount: number;

  @Column({ type: 'timestamptz', name: 'valid_from' })
  validFrom: Date;

  @Column({ type: 'timestamptz', name: 'valid_until' })
  validUntil: Date;

  @Column({ type: 'boolean', default: true })
  active: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
