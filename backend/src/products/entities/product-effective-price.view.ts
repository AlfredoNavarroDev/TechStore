import { ViewColumn, ViewEntity } from 'typeorm';

// T096/T097 — respalda v_product_effective_price (creada a mano en la
// migración Promotions, no vía `expression`: mismo motivo que
// ProductEffectiveStockView, el LEFT JOIN LATERAL con precedencia no se
// modela bien desde el query builder de TypeORM). Solo lectura.
@ViewEntity({ name: 'v_product_effective_price', synchronize: false })
export class ProductEffectivePriceView {
  @ViewColumn({ name: 'product_variant_id' })
  productVariantId: string;

  @ViewColumn({ name: 'base_price_cents' })
  basePriceCents: number;

  @ViewColumn({ name: 'effective_price_cents' })
  effectivePriceCents: number;

  @ViewColumn({ name: 'promotion_id' })
  promotionId: string | null;
}
