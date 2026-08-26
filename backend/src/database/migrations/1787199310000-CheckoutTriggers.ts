import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * CheckoutTriggers (T048, T049): trg_order_item_settle_inventory (decremento
 * atómico de stock + borrado del StockHold consumido, aborta con ERRCODE TS001
 * si el stock ya no alcanza) y trg_cart_convert_on_order (marca Cart.status =
 * 'CONVERTED'). data-model.md §Triggers, research.md §§3, 6.
 */
export class CheckoutTriggers1787199310000 implements MigrationInterface {
  name = 'CheckoutTriggers1787199310000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION settle_inventory_on_order_item()
      RETURNS TRIGGER AS $$
      DECLARE
        v_cart_id uuid;
        v_remaining int;
      BEGIN
        SELECT cart_id INTO v_cart_id FROM "order" WHERE id = NEW.order_id;

        UPDATE product_variant
        SET stock_quantity = stock_quantity - NEW.quantity
        WHERE id = NEW.product_variant_id
          AND stock_quantity >= NEW.quantity
        RETURNING stock_quantity INTO v_remaining;

        IF NOT FOUND THEN
          RAISE EXCEPTION 'stock insuficiente para variante % (pedido %)', NEW.product_variant_id, NEW.order_id
            USING ERRCODE = 'TS001';
        END IF;

        DELETE FROM stock_hold
        WHERE cart_id = v_cart_id AND product_variant_id = NEW.product_variant_id;

        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_order_item_settle_inventory
        AFTER INSERT ON order_item
        FOR EACH ROW EXECUTE FUNCTION settle_inventory_on_order_item();
    `);

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION convert_cart_on_order()
      RETURNS TRIGGER AS $$
      BEGIN
        UPDATE cart SET status = 'CONVERTED' WHERE id = NEW.cart_id;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_cart_convert_on_order
        AFTER INSERT ON "order"
        FOR EACH ROW EXECUTE FUNCTION convert_cart_on_order();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS trg_cart_convert_on_order ON "order";`,
    );
    await queryRunner.query(`DROP FUNCTION IF EXISTS convert_cart_on_order();`);
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS trg_order_item_settle_inventory ON order_item;`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS settle_inventory_on_order_item();`,
    );
  }
}
