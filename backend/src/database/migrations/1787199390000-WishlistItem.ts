import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Wishlist (data-model.md §WishlistItem) — fuera de las historias P1/P2 del
 * MVP pero ya soportada por el modelo (contracts/api.md §Wishlist): guardar
 * un producto para después, sin pasar por el carrito.
 */
export class WishlistItem1787199390000 implements MigrationInterface {
  name = 'WishlistItem1787199390000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE wishlist_item (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        product_variant_id uuid NOT NULL REFERENCES product_variant(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX idx_wishlist_user_variant ON wishlist_item (user_id, product_variant_id);`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE wishlist_item;`);
  }
}
