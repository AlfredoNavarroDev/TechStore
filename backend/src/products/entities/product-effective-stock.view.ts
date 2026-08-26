import { ViewColumn, ViewEntity } from 'typeorm';

// T050 — respalda v_product_effective_stock (creada a mano en la migración
// EffectiveStockView, no vía `expression`: TypeORM no modela bien el LEFT JOIN
// LATERAL de la vista real, data-model.md §Vistas). Solo lectura.
@ViewEntity({ name: 'v_product_effective_stock', synchronize: false })
export class ProductEffectiveStockView {
  @ViewColumn({ name: 'product_variant_id' })
  productVariantId: string;

  @ViewColumn({ name: 'stock_quantity' })
  stockQuantity: number;

  @ViewColumn({ name: 'held_quantity' })
  heldQuantity: number;

  @ViewColumn({ name: 'effective_stock' })
  effectiveStock: number;
}
