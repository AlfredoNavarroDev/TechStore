import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Catalog (T032): tablas category/product/product_variant/product_image, sus índices
 * (incluye idx_product_name_trgm GIN, research.md §3/13, data-model.md §Índices),
 * chk_stock_non_negative, y trg_product_updated_at (reusa set_updated_at() de la
 * migración Foundational).
 */
export class Catalog1787199253941 implements MigrationInterface {
  name = 'Catalog1787199253941';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE category (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(255) NOT NULL,
        slug varchar(255) NOT NULL,
        CONSTRAINT "UQ_category_name" UNIQUE (name),
        CONSTRAINT "UQ_category_slug" UNIQUE (slug)
      );
    `);

    await queryRunner.query(`
      CREATE TABLE product (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(255) NOT NULL,
        description text NULL,
        brand varchar(255) NULL,
        category_id uuid NOT NULL REFERENCES category(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(
      `CREATE INDEX idx_product_category ON product (category_id);`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_product_brand ON product (brand) WHERE brand IS NOT NULL;`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_product_name_trgm ON product USING gin (name gin_trgm_ops);`,
    );

    await queryRunner.query(`
      CREATE TABLE product_variant (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        product_id uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,
        attributes jsonb NOT NULL DEFAULT '{}',
        price_cents integer NOT NULL,
        stock_quantity integer NOT NULL DEFAULT 0,
        CONSTRAINT chk_stock_non_negative CHECK (stock_quantity >= 0)
      );
    `);
    await queryRunner.query(
      `CREATE INDEX idx_product_variant_product ON product_variant (product_id);`,
    );

    await queryRunner.query(`
      CREATE TABLE product_image (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        product_id uuid NOT NULL REFERENCES product(id) ON DELETE CASCADE,
        url varchar(2048) NOT NULL,
        position integer NOT NULL DEFAULT 0,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(
      `CREATE INDEX idx_product_image_product ON product_image (product_id, position);`,
    );

    // trg_set_updated_at (data-model.md §Triggers) — set_updated_at() ya existe
    // desde la migración Foundational.
    await queryRunner.query(`
      CREATE TRIGGER trg_product_updated_at
        BEFORE UPDATE ON product
        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS trg_product_updated_at ON product;`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS product_image;`);
    await queryRunner.query(`DROP TABLE IF EXISTS product_variant;`);
    await queryRunner.query(`DROP TABLE IF EXISTS product;`);
    await queryRunner.query(`DROP TABLE IF EXISTS category;`);
  }
}
