import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * RemovePickup: la tienda pasa a ser 100% delivery — se elimina la opción de
 * retiro en tienda por completo (pickup_location, fulfillment_type, los
 * estados READY_FOR_PICKUP/PICKED_UP, y chk_fulfillment_consistency).
 *
 * Antes de tocar el esquema, borra los pedidos PICKUP existentes (y en
 * cascada sus order_item/payment) — son todos fixtures del seed de
 * desarrollo (ver verificación manual previa a esta migración), nunca
 * pedidos reales: correr esto contra una base con pedidos PICKUP reales
 * perdería esos registros sin aviso.
 */
export class RemovePickup1787199380000 implements MigrationInterface {
  name = 'RemovePickup1787199380000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // v_order_summary depende de o.fulfillment_type — hay que soltarla antes
    // de poder alterar esa columna, se recrea al final sin ese campo.
    await queryRunner.query(`DROP VIEW IF EXISTS v_order_summary;`);

    await queryRunner.query(`
      DELETE FROM "order"
      WHERE fulfillment_type = 'PICKUP'
         OR pickup_location_id IS NOT NULL
         OR status IN ('READY_FOR_PICKUP', 'PICKED_UP');
    `);

    await queryRunner.query(
      `ALTER TABLE "order" DROP CONSTRAINT chk_fulfillment_consistency;`,
    );
    await queryRunner.query(
      `ALTER TABLE "order" DROP COLUMN pickup_location_id;`,
    );
    await queryRunner.query(
      `ALTER TABLE "order" DROP COLUMN fulfillment_type;`,
    );
    await queryRunner.query(`DROP TYPE "fulfillment_type";`);

    // Postgres no permite DROP VALUE de un enum — se reconstruye el tipo sin
    // READY_FOR_PICKUP/PICKED_UP (mismo patrón que cualquier migración de
    // enum en Postgres: renombrar, crear el nuevo, migrar la columna, soltar
    // el viejo).
    await queryRunner.query(
      `ALTER TYPE "order_status" RENAME TO "order_status_old";`,
    );
    await queryRunner.query(`
      CREATE TYPE "order_status" AS ENUM (
        'PENDING_PAYMENT', 'PAID', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'
      );
    `);
    await queryRunner.query(
      `ALTER TABLE "order" ALTER COLUMN status DROP DEFAULT;`,
    );
    await queryRunner.query(`
      ALTER TABLE "order" ALTER COLUMN status
        TYPE "order_status" USING status::text::"order_status";
    `);
    await queryRunner.query(
      `ALTER TABLE "order" ALTER COLUMN status SET DEFAULT 'PENDING_PAYMENT';`,
    );
    await queryRunner.query(`DROP TYPE "order_status_old";`);

    await queryRunner.query(`DROP TABLE pickup_location;`);

    await queryRunner.query(`
      CREATE VIEW v_order_summary AS
      SELECT
        o.id AS order_id,
        o.status,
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

    await queryRunner.query(`
      CREATE TABLE pickup_location (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(255) NOT NULL,
        address varchar(500) NOT NULL,
        active boolean NOT NULL DEFAULT true
      );
    `);

    await queryRunner.query(
      `ALTER TYPE "order_status" RENAME TO "order_status_old";`,
    );
    await queryRunner.query(`
      CREATE TYPE "order_status" AS ENUM (
        'PENDING_PAYMENT', 'PAID', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED',
        'READY_FOR_PICKUP', 'PICKED_UP', 'CANCELLED'
      );
    `);
    await queryRunner.query(
      `ALTER TABLE "order" ALTER COLUMN status DROP DEFAULT;`,
    );
    await queryRunner.query(`
      ALTER TABLE "order" ALTER COLUMN status
        TYPE "order_status" USING status::text::"order_status";
    `);
    await queryRunner.query(
      `ALTER TABLE "order" ALTER COLUMN status SET DEFAULT 'PENDING_PAYMENT';`,
    );
    await queryRunner.query(`DROP TYPE "order_status_old";`);

    await queryRunner.query(`
      CREATE TYPE "fulfillment_type" AS ENUM ('DELIVERY', 'PICKUP');
    `);
    await queryRunner.query(`
      ALTER TABLE "order" ADD COLUMN fulfillment_type "fulfillment_type" NOT NULL DEFAULT 'DELIVERY';
    `);
    await queryRunner.query(
      `ALTER TABLE "order" ALTER COLUMN fulfillment_type DROP DEFAULT;`,
    );
    await queryRunner.query(`
      ALTER TABLE "order" ADD COLUMN pickup_location_id uuid NULL
        REFERENCES pickup_location(id) ON DELETE RESTRICT;
    `);
    await queryRunner.query(`
      ALTER TABLE "order" ADD CONSTRAINT chk_fulfillment_consistency CHECK (
        (fulfillment_type = 'PICKUP'   AND pickup_location_id IS NOT NULL AND delivery_formatted_address IS NULL) OR
        (fulfillment_type = 'DELIVERY' AND delivery_formatted_address IS NOT NULL AND pickup_location_id IS NULL)
      );
    `);
    await queryRunner.query(
      `CREATE INDEX idx_order_pickup_location ON "order" (pickup_location_id) WHERE pickup_location_id IS NOT NULL;`,
    );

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
}
