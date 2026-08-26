import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Cart } from './cart.entity';
import { ProductVariant } from '../../products/entities/product-variant.entity';

// T044 — reserva de stock de 15 min en checkout (data-model.md §StockHold,
// research.md §3). Creado dentro de una transacción con SELECT ... FOR UPDATE
// sobre ProductVariant; un hold vencido deja de contar sin borrarse activamente.
@Entity('stock_hold')
@Index('idx_stock_hold_cart_variant', ['cartId', 'productVariantId'])
export class StockHold {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'cart_id' })
  cartId: string;

  @ManyToOne(() => Cart, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'cart_id' })
  cart: Cart;

  @Column({ type: 'uuid', name: 'product_variant_id' })
  @Index('idx_stock_hold_variant_active')
  productVariantId: string;

  @ManyToOne(() => ProductVariant, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'product_variant_id' })
  productVariant: ProductVariant;

  @Column({ type: 'integer' })
  quantity: number;

  @Column({ type: 'timestamptz', name: 'expires_at' })
  expiresAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
