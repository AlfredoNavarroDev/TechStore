import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Coupons (T086/T087, US6): tablas `coupon`/`coupon_redemption`, columna
 * `cart.coupon_code` (cupón aplicado en previsualización, aún no redimido),
 * y el trigger `trg_order_redeem_coupon` que hace la redención atómica al
 * insertar un Order con `coupon_code` (data-model.md §Coupon/§CouponRedemption,
 * research.md §12). Los nombres `UQ_coupon_code` y `chk_coupon_usage` deben
 * coincidir exactamente con los ya mapeados en global-exception.filter.ts (T018).
 */
export class Coupons1787199340000 implements MigrationInterface {
  name = 'Coupons1787199340000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TYPE "coupon_discount_type" AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT');
    `);

    await queryRunner.query(`
      CREATE TABLE coupon (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        code varchar(50) NOT NULL,
        discount_type "coupon_discount_type" NOT NULL,
        discount_value integer NOT NULL,
        min_order_amount_cents integer NULL,
        max_total_uses integer NULL,
        max_uses_per_user integer NULL,
        used_count integer NOT NULL DEFAULT 0,
        valid_from timestamptz NOT NULL,
        valid_until timestamptz NOT NULL,
        active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT chk_coupon_usage CHECK (max_total_uses IS NULL OR used_count <= max_total_uses)
      );
    `);
    // Único case-insensitive (data-model.md §Coupon) — índice funcional sobre
    // UPPER(code) en vez de una CONSTRAINT UNIQUE normal (esta sí valida
    // case-sensitive); CouponsService busca con el mismo UPPER() para que
    // ambos lados coincidan siempre.
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_coupon_code" ON coupon (UPPER(code));`,
    );
    await queryRunner.query(`
      CREATE TRIGGER trg_coupon_updated_at
        BEFORE UPDATE ON coupon
        FOR EACH ROW EXECUTE FUNCTION set_updated_at();
    `);

    await queryRunner.query(`
      CREATE TABLE coupon_redemption (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        coupon_id uuid NOT NULL REFERENCES coupon(id) ON DELETE RESTRICT,
        user_id uuid NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
        order_id uuid NOT NULL REFERENCES "order"(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_coupon_redemption_coupon_order" UNIQUE (coupon_id, order_id)
      );
    `);
    await queryRunner.query(
      `CREATE INDEX idx_coupon_redemption_coupon_user ON coupon_redemption (coupon_id, user_id);`,
    );

    // Cupón aplicado en el carrito (previsualización, FR-028) — se copia a
    // Order.coupon_code (ya existe desde la migración Checkout) recién al
    // confirmar el pago; ver CheckoutService/PaymentsService (T090).
    await queryRunner.query(
      `ALTER TABLE cart ADD COLUMN coupon_code varchar(50) NULL;`,
    );

    // research.md §12 — UPDATE condicional atómico: la fila de `coupon` queda
    // lockeada por el propio UPDATE, así que dos INSERT concurrentes en
    // "order" con el mismo código se serializan acá; el segundo, al re-evaluar
    // el WHERE tras el commit del primero, ve used_count ya incrementado y no
    // matchea la condición → 0 filas afectadas, no redime, y el INSERT en
    // "order" NUNCA se aborta (el cupón agotado no es motivo para tirar el
    // pedido, la validación fuerte ya pasó en /cart/coupon antes de llegar acá).
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION redeem_coupon_on_order()
      RETURNS TRIGGER AS $$
      DECLARE
        v_coupon_id uuid;
      BEGIN
        IF NEW.coupon_code IS NULL THEN
          RETURN NEW;
        END IF;

        UPDATE coupon
        SET used_count = used_count + 1
        WHERE UPPER(code) = UPPER(NEW.coupon_code)
          AND active = true
          AND now() BETWEEN valid_from AND valid_until
          AND (max_total_uses IS NULL OR used_count < max_total_uses)
          AND (
            max_uses_per_user IS NULL
            OR (
              SELECT COUNT(*) FROM coupon_redemption cr
              WHERE cr.coupon_id = coupon.id AND cr.user_id = NEW.user_id
            ) < max_uses_per_user
          )
        RETURNING id INTO v_coupon_id;

        IF v_coupon_id IS NOT NULL THEN
          INSERT INTO coupon_redemption (coupon_id, user_id, order_id)
          VALUES (v_coupon_id, NEW.user_id, NEW.id);
        END IF;

        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await queryRunner.query(`
      CREATE TRIGGER trg_order_redeem_coupon
        AFTER INSERT ON "order"
        FOR EACH ROW EXECUTE FUNCTION redeem_coupon_on_order();
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS trg_order_redeem_coupon ON "order";`,
    );
    await queryRunner.query(
      `DROP FUNCTION IF EXISTS redeem_coupon_on_order();`,
    );
    await queryRunner.query(
      `ALTER TABLE cart DROP COLUMN IF EXISTS coupon_code;`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS idx_coupon_redemption_coupon_user;`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS coupon_redemption;`);
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS trg_coupon_updated_at ON coupon;`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_coupon_code";`);
    await queryRunner.query(`DROP TABLE IF EXISTS coupon;`);
    await queryRunner.query(`DROP TYPE IF EXISTS "coupon_discount_type";`);
  }
}
