import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * CatalogSeed (T033): datos mínimos para el catálogo público (quickstart.md
 * prerrequisito 4) — 2 categorías, 2 productos con variantes y stock. Sin fotos
 * todavía (Product.images vacío es un estado válido, data-model.md §Product).
 */
export class CatalogSeed1787199286289 implements MigrationInterface {
  name = 'CatalogSeed1787199286289';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO category (id, name, slug) VALUES
        ('a3f1c8e2-1111-4a11-8a11-000000000001', 'Laptops', 'laptops'),
        ('a3f1c8e2-1111-4a11-8a11-000000000002', 'Periféricos', 'perifericos');
    `);

    await queryRunner.query(`
      INSERT INTO product (id, name, description, brand, category_id) VALUES
        (
          'a3f1c8e2-2222-4a22-8a22-000000000001',
          'Laptop Pro 14"',
          'Laptop de 14 pulgadas para desarrollo y diseño, pantalla de alta resolución.',
          'TechBrand',
          'a3f1c8e2-1111-4a11-8a11-000000000001'
        ),
        (
          'a3f1c8e2-2222-4a22-8a22-000000000002',
          'Mouse Inalámbrico Pro',
          'Mouse ergonómico inalámbrico con sensor de alta precisión.',
          'TechBrand',
          'a3f1c8e2-1111-4a11-8a11-000000000002'
        );
    `);

    await queryRunner.query(`
      INSERT INTO product_variant (id, product_id, attributes, price_cents, stock_quantity) VALUES
        (
          'a3f1c8e2-3333-4a33-8a33-000000000001',
          'a3f1c8e2-2222-4a22-8a22-000000000001',
          '{"color": "Gris espacial", "ram": "16GB", "almacenamiento": "512GB SSD"}',
          549900,
          10
        ),
        (
          'a3f1c8e2-3333-4a33-8a33-000000000002',
          'a3f1c8e2-2222-4a22-8a22-000000000001',
          '{"color": "Plateado", "ram": "32GB", "almacenamiento": "1TB SSD"}',
          699900,
          5
        ),
        (
          'a3f1c8e2-3333-4a33-8a33-000000000003',
          'a3f1c8e2-2222-4a22-8a22-000000000002',
          '{"color": "Negro"}',
          8900,
          50
        ),
        (
          'a3f1c8e2-3333-4a33-8a33-000000000004',
          'a3f1c8e2-2222-4a22-8a22-000000000002',
          '{"color": "Blanco"}',
          8900,
          30
        );
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM product_variant WHERE product_id IN ('a3f1c8e2-2222-4a22-8a22-000000000001', 'a3f1c8e2-2222-4a22-8a22-000000000002');`,
    );
    await queryRunner.query(
      `DELETE FROM product WHERE id IN ('a3f1c8e2-2222-4a22-8a22-000000000001', 'a3f1c8e2-2222-4a22-8a22-000000000002');`,
    );
    await queryRunner.query(
      `DELETE FROM category WHERE id IN ('a3f1c8e2-1111-4a11-8a11-000000000001', 'a3f1c8e2-1111-4a11-8a11-000000000002');`,
    );
  }
}
