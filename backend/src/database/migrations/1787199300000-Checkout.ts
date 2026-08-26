import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Checkout (T047): tablas cart/cart_item/stock_hold/order/order_item/payment,
 * sus índices, chk_fulfillment_consistency, y trg_order_updated_at (reusa
 * set_updated_at() de la migración Foundational). data-model.md §Índices.
 */
export class Checkout1787199300000 implements MigrationInterface {
  name = 'Checkout1787199300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "cart_status" AS ENUM ('ACTIVE', 'CONVERTED', 'ABANDONED');
    `);
    await queryRunner.query(`
      CREATE TYPE "fulfillment_type" AS ENUM ('DELIVERY', 'PICKUP');
    `);
    await queryRunner.query(`
      CREATE TYPE "order_status" AS ENUM (
        'PENDING_PAYMENT', 'PAID', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED',
        'READY_FOR_PICKUP', 'PICKED_UP', 'CANCELLED'
      );
    `);
    await queryRunner.query(`
      CREATE TYPE "payment_status" AS ENUM ('PENDING', 'SUCCEEDED', 'FAILED');
    `);

    await queryRunner.query(`
      CREATE TABLE cart (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NULL REFERENCES "user"(id) ON DELETE CASCADE,
        status "cart_status" NOT NULL DEFAULT 'ACTIVE'
      );
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX idx_cart_user_active ON cart (user_id) WHERE status = 'ACTIVE';`,
    );

    await queryRunner.query(`
      CREATE TABLE cart_item (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        cart_id uuid NOT NULL REFERENCES cart(id) ON DELETE CASCADE,
        product_variant_id uuid NOT NULL REFERENCES product_variant(id) ON DELETE RESTRICT,
        quantity integer NOT NULL CHECK (quantity > 0)
      );
    `);
    await queryRunner.query(
      `CREATE INDEX idx_cart_item_cart ON cart_item (cart_id);`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_cart_item_variant ON cart_item (product_variant_id);`,
    );

    await queryRunner.query(`
      CREATE TABLE stock_hold (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        cart_id uuid NOT NULL REFERENCES cart(id) ON DELETE CASCADE,
        product_variant_id uuid NOT NULL REFERENCES product_variant(id) ON DELETE CASCADE,
        quantity integer NOT NULL CHECK (quantity > 0),
        expires_at timestamptz NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    // data-model.md propone WHERE expires_at > now() como índice parcial, pero
    // Postgres rechaza now() en un predicado de índice (no es IMMUTABLE, 42P17)
    // — se resuelve con un índice compuesto normal, mismo objetivo de acceso.
    await queryRunner.query(
      `CREATE INDEX idx_stock_hold_variant_active ON stock_hold (product_variant_id, expires_at);`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_stock_hold_cart_variant ON stock_hold (cart_id, product_variant_id);`,
    );

    await queryRunner.query(`
      CREATE TABLE "order" (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
        cart_id uuid NOT NULL REFERENCES cart(id) ON DELETE RESTRICT,
        fulfillment_type "fulfillment_type" NOT NULL,
        pickup_location_id uuid NULL REFERENCES pickup_location(id) ON DELETE RESTRICT,
        delivery_fee_cents integer NOT NULL DEFAULT 0,
        delivery_formatted_address varchar(500) NULL,
        delivery_latitude decimal(10, 7) NULL,
        delivery_longitude decimal(10, 7) NULL,
        assigned_delivery_user_id uuid NULL REFERENCES "user"(id) ON DELETE SET NULL,
        coupon_code varchar(50) NULL,
        discount_cents integer NOT NULL DEFAULT 0,
        status "order_status" NOT NULL DEFAULT 'PENDING_PAYMENT',
        total_cents integer NOT NULL,
        currency varchar(3) NOT NULL DEFAULT 'PEN',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_fulfillment_consistency CHECK (
          (fulfillment_type = 'PICKUP'   AND pickup_location_id IS NOT NULL AND delivery_formatted_address IS NULL) OR
          (fulfillment_type = 'DELIVERY' AND delivery_formatted_address IS NOT NULL AND pickup_location_id IS NULL)
        )
      );
    `);
    await queryRunner.query(
      `CREATE INDEX idx_order_user ON "order" (user_id, created_at DESC);`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_order_delivery_status ON "order" (assigned_delivery_user_id, status) WHERE assigned_delivery_user_id IS NOT NULL;`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_order_pickup_location ON "order" (pickup_location_id) WHERE pickup_location_id IS NOT NULL;`,
    );
    await queryRunner.query(`
      CREATE TRIGGER trg_order_updated_at
        BEFORE UPDATE ON "order"
        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    `);

    await queryRunner.query(`
      CREATE TABLE order_item (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id uuid NOT NULL REFERENCES "order"(id) ON DELETE CASCADE,
        product_variant_id uuid NOT NULL REFERENCES product_variant(id) ON DELETE RESTRICT,
        quantity integer NOT NULL CHECK (quantity > 0),
        unit_price_cents integer NOT NULL
      );
    `);
    await queryRunner.query(
      `CREATE INDEX idx_order_item_order ON order_item (order_id);`,
    );

    await queryRunner.query(`
      CREATE TABLE payment (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id uuid NOT NULL REFERENCES "order"(id) ON DELETE CASCADE,
        provider varchar(50) NOT NULL DEFAULT 'stripe',
        provider_session_id varchar(255) NOT NULL,
        status "payment_status" NOT NULL,
        amount_cents integer NOT NULL,
        CONSTRAINT "UQ_payment_provider_session_id" UNIQUE (provider_session_id)
      );
    `);
    await queryRunner.query(
      `CREATE INDEX idx_payment_order ON payment (order_id);`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS payment;`);
    await queryRunner.query(`DROP TABLE IF EXISTS order_item;`);
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS trg_order_updated_at ON "order";`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "order";`);
    await queryRunner.query(`DROP TABLE IF EXISTS stock_hold;`);
    await queryRunner.query(`DROP TABLE IF EXISTS cart_item;`);
    await queryRunner.query(`DROP TABLE IF EXISTS cart;`);
    await queryRunner.query(`DROP TYPE IF EXISTS "payment_status";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "order_status";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "fulfillment_type";`);
    await queryRunner.query(`DROP TYPE IF EXISTS "cart_status";`);
  }
}
