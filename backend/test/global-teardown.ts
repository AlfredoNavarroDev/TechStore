import { AppDataSource } from '../src/database/data-source';

// Red de seguridad: borra basura dejada por e2e specs cuyo afterAll no corrió
// (fallo a mitad de test). Filtra por los mismos patrones que usan los specs
// para generar datos (test-*@techstore.test, slugs/códigos con Date.now()).
export default async function globalTeardown(): Promise<void> {
  const ds = await AppDataSource.initialize();
  const qr = ds.createQueryRunner();
  await qr.connect();
  await qr.startTransaction();
  try {
    await qr.query(`
      DELETE FROM "order" WHERE user_id IN (
        SELECT id FROM "user" WHERE email LIKE 'test-%@techstore.test'
      );
    `);
    await qr.query(`
      DELETE FROM audit_log WHERE actor_user_id IN (
        SELECT id FROM "user" WHERE email LIKE 'test-%@techstore.test'
      );
    `);
    await qr.query(
      `DELETE FROM "user" WHERE email LIKE 'test-%@techstore.test';`,
    );
    await qr.query(`
      DELETE FROM coupon WHERE code LIKE 'EXPIRED-%'
        OR code LIKE 'INACTIVE-%' OR code LIKE 'MINAMT-%' OR code LIKE 'RACE-%';
    `);
    await qr.query(`DELETE FROM pickup_location WHERE name LIKE 'Sucursal %';`);
    // Fixtures de recommendations.e2e-spec.ts / checkout.e2e-spec.ts (Task 4
    // del fix wave — productos de prueba con categoría/marca propias, para
    // evitar la tautología del fallback por categoría/marca compartida del
    // catálogo sembrado). order_item/cart_item → variant → product →
    // category, por las FK RESTRICT de product_variant.id y
    // product.category_id (el de checkout.e2e-spec.ts se compra de verdad,
    // así que puede dejar filas en order_item/cart_item apuntando a la
    // variante si su afterAll no llegó a correr).
    await qr.query(`
      DELETE FROM order_item WHERE product_variant_id IN (
        SELECT pv.id FROM product_variant pv
        JOIN product p ON p.id = pv.product_id
        WHERE p.name LIKE 'E2E Reco Product%' OR p.name LIKE 'E2E Checkout Product%'
      );
    `);
    await qr.query(`
      DELETE FROM cart_item WHERE product_variant_id IN (
        SELECT pv.id FROM product_variant pv
        JOIN product p ON p.id = pv.product_id
        WHERE p.name LIKE 'E2E Reco Product%' OR p.name LIKE 'E2E Checkout Product%'
      );
    `);
    await qr.query(`
      DELETE FROM product_variant WHERE product_id IN (
        SELECT id FROM product WHERE name LIKE 'E2E Reco Product%'
          OR name LIKE 'E2E Checkout Product%'
      );
    `);
    await qr.query(`
      DELETE FROM product WHERE name LIKE 'E2E Reco Product%'
        OR name LIKE 'E2E Checkout Product%';
    `);
    await qr.query(`
      DELETE FROM category WHERE slug LIKE 'laptops-%' OR slug LIKE 'dup-%'
        OR slug LIKE 'patch-target-%' OR slug LIKE 'delete-target-%'
        OR slug LIKE 'delete-ok-%' OR slug LIKE 'e2e-reco-cat-%'
        OR slug LIKE 'e2e-checkout-cat-%';
    `);
    await qr.commitTransaction();
  } catch (e) {
    await qr.rollbackTransaction();
    throw e;
  } finally {
    await qr.release();
    await ds.destroy();
  }
}
