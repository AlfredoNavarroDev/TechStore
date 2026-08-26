import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Promotions (T095/T096, US7): tabla `promotion` + índices parciales por
 * scopeType, y la vista `v_product_effective_price` que resuelve el precio
 * con descuento por precedencia PRODUCT > BRAND > CATEGORY, desempate por
 * mayor descuento (data-model.md §Promotion/§Vistas, research.md §13). SQL
 * de la vista copiado literal de data-model.md — ya viene con la precedencia
 * resuelta vía `ORDER BY specificity ASC, discount_price_cents ASC LIMIT 1`.
 */
export class Promotions1787199350000 implements MigrationInterface {
  name = 'Promotions1787199350000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "promotion_discount_type" AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT');
    `);
    await queryRunner.query(`
      CREATE TYPE "promotion_scope_type" AS ENUM ('PRODUCT', 'BRAND', 'CATEGORY');
    `);

    await queryRunner.query(`
      CREATE TABLE promotion (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(255) NOT NULL,
        discount_type "promotion_discount_type" NOT NULL,
        discount_value integer NOT NULL,
        scope_type "promotion_scope_type" NOT NULL,
        product_id uuid NULL REFERENCES product(id) ON DELETE CASCADE,
        brand varchar(255) NULL,
        category_id uuid NULL REFERENCES category(id) ON DELETE CASCADE,
        valid_from timestamptz NOT NULL,
        valid_until timestamptz NOT NULL,
        active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    // Un índice parcial por scopeType (no uno genérico) — cada rama del LEFT
    // JOIN LATERAL de v_product_effective_price solo toca su propio scope
    // (data-model.md §Índices, research.md §13).
    await queryRunner.query(
      `CREATE INDEX idx_promotion_product ON promotion (product_id) WHERE scope_type = 'PRODUCT' AND active;`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_promotion_brand ON promotion (brand) WHERE scope_type = 'BRAND' AND active;`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_promotion_category ON promotion (category_id) WHERE scope_type = 'CATEGORY' AND active;`,
    );
    await queryRunner.query(`
      CREATE TRIGGER trg_promotion_updated_at
        BEFORE UPDATE ON promotion
        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    `);

    await queryRunner.query(`
      CREATE VIEW v_product_effective_price AS
      SELECT
        pv.id AS product_variant_id,
        pv.product_id,
        pv.price_cents AS base_price_cents,
        COALESCE(best.discount_price_cents, pv.price_cents) AS effective_price_cents,
        best.promotion_id
      FROM product_variant pv
      JOIN product p ON p.id = pv.product_id
      LEFT JOIN LATERAL (
        SELECT
          promo.id AS promotion_id,
          CASE promo.discount_type
            WHEN 'PERCENTAGE'    THEN pv.price_cents - (pv.price_cents * promo.discount_value / 100)
            WHEN 'FIXED_AMOUNT'  THEN GREATEST(pv.price_cents - promo.discount_value, 0)
          END AS discount_price_cents,
          CASE promo.scope_type
            WHEN 'PRODUCT'  THEN 1
            WHEN 'BRAND'    THEN 2
            WHEN 'CATEGORY' THEN 3
          END AS specificity
        FROM promotion promo
        WHERE promo.active
          AND now() BETWEEN promo.valid_from AND promo.valid_until
          AND (
            (promo.scope_type = 'PRODUCT'  AND promo.product_id  = p.id) OR
            (promo.scope_type = 'BRAND'    AND promo.brand       = p.brand) OR
            (promo.scope_type = 'CATEGORY' AND promo.category_id = p.category_id)
          )
        ORDER BY specificity ASC, discount_price_cents ASC
        LIMIT 1
      ) best ON true;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP VIEW IF EXISTS v_product_effective_price;`);
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS trg_promotion_updated_at ON promotion;`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS idx_promotion_category;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_promotion_brand;`);
    await queryRunner.query(`DROP INDEX IF EXISTS idx_promotion_product;`);
    await queryRunner.query(`DROP TABLE IF EXISTS promotion;`);
    await queryRunner.query(`DROP TYPE IF EXISTS "promotion_scope_type";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "promotion_discount_type";`);
  }
}
