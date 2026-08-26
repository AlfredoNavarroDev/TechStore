import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Product } from './product.entity';

@Entity('product_variant')
export class ProductVariant {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', name: 'product_id' })
  @Index('idx_product_variant_product')
  productId: string;

  @ManyToOne(() => Product, (product) => product.variants, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'product_id' })
  product: Product;

  @Column({ type: 'jsonb' })
  attributes: Record<string, string>;

  @Column({ type: 'integer', name: 'price_cents' })
  priceCents: number;

  @Column({ type: 'integer', name: 'stock_quantity' })
  stockQuantity: number;

  // No persistido — completado en ProductsService desde v_product_effective_stock
  // (stockQuantity - holds activos, research.md §3). undefined si no se calculó.
  effectiveStock?: number;

  // No persistido — completado en ProductsService desde v_product_effective_price
  // (precedencia PRODUCT > BRAND > CATEGORY, research.md §13). Igual a priceCents
  // si no hay ninguna Promotion vigente aplicable.
  effectivePriceCents?: number;
}
