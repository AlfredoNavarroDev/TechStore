import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum PromotionDiscountType {
  PERCENTAGE = 'PERCENTAGE',
  FIXED_AMOUNT = 'FIXED_AMOUNT',
}

export enum PromotionScopeType {
  PRODUCT = 'PRODUCT',
  BRAND = 'BRAND',
  CATEGORY = 'CATEGORY',
}

// T094 — promoción automática (data-model.md §Promotion, FR-032/034). Solo uno
// de productId/brand/categoryId es relevante según scopeType — validado en
// CreateProductDto/UpdateProductDto vía class-validator, no acá (la entidad
// permite los tres nullable porque solo uno aplica por fila).
@Entity('promotion')
@Index('idx_promotion_product', ['productId'], {
  where: "scope_type = 'PRODUCT' AND active",
})
@Index('idx_promotion_brand', ['brand'], {
  where: "scope_type = 'BRAND' AND active",
})
@Index('idx_promotion_category', ['categoryId'], {
  where: "scope_type = 'CATEGORY' AND active",
})
export class Promotion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({
    type: 'enum',
    enum: PromotionDiscountType,
    enumName: 'promotion_discount_type',
    name: 'discount_type',
  })
  discountType: PromotionDiscountType;

  @Column({ type: 'integer', name: 'discount_value' })
  discountValue: number;

  @Column({
    type: 'enum',
    enum: PromotionScopeType,
    enumName: 'promotion_scope_type',
    name: 'scope_type',
  })
  scopeType: PromotionScopeType;

  @Column({ type: 'uuid', name: 'product_id', nullable: true })
  productId: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  brand: string | null;

  @Column({ type: 'uuid', name: 'category_id', nullable: true })
  categoryId: string | null;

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
