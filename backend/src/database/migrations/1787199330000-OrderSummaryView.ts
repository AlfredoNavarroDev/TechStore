import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * OrderSummaryView (T072): v_order_summary respalda el listado de pedidos
 * del panel ADMIN sin que cada endpoint reimplemente el join+agregación
 * (data-model.md §Vistas).
 */
export class OrderSummaryView1787199330000 implements MigrationInterface {
  name = 'OrderSummaryView1787199330000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE VIEW v_order_summary AS
      SELECT
        o.id AS order_id,
        o.status,
        o.fulfillment_type,
        o.total_cents,
        o.currency,
        o.created_at,
        u.email AS user_email,
        COUNT(oi.id) AS item_count,
        SUM(oi.quantity) AS total_units
      FROM "order" o
      JOIN "user" u ON u.id = o.user_id
      JOIN order_item oi ON oi.order_id = o.id
      GROUP BY o.id, u.email;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP VIEW IF EXISTS v_order_summary;`);
  }
}
