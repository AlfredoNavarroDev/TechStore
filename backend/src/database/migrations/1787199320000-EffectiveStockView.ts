import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * EffectiveStockView (T050): v_product_effective_stock respalda el stock
 * efectivo mostrado en catálogo (stockQuantity - holds activos, research.md §3).
 */
export class EffectiveStockView1787199320000 implements MigrationInterface {
  name = 'EffectiveStockView1787199320000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE VIEW v_product_effective_stock AS
      SELECT
        pv.id AS product_variant_id,
        pv.stock_quantity,
        COALESCE(held.held_quantity, 0) AS held_quantity,
        pv.stock_quantity - COALESCE(held.held_quantity, 0) AS effective_stock
      FROM product_variant pv
      LEFT JOIN LATERAL (
        SELECT SUM(sh.quantity) AS held_quantity
        FROM stock_hold sh
        WHERE sh.product_variant_id = pv.id AND sh.expires_at > now()
      ) held ON true;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP VIEW IF EXISTS v_product_effective_stock;`);
  }
}
