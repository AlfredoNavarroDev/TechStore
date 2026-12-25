import 'dotenv/config';
import { DataSource } from 'typeorm';

// Red de seguridad: borra basura dejada por e2e specs cuyo afterAll no corrió
// (fallo a mitad de test). Filtra por los mismos patrones que usan los specs
// para generar datos (test-*@techstore.test, slugs/códigos con Date.now()).
//
// Usa TEST_DATABASE_URL si está seteado — igual que DatabaseModule —, en
// vez de AppDataSource (que siempre apunta a DATABASE_URL). Si no, cae a
// DATABASE_URL, mismo comportamiento de antes. Sin este override, con
// TEST_DATABASE_URL seteado esta limpieza pegaba contra la DB de desarrollo
// en vez de la de test — un no-op que nunca protegía la DB de test de verdad.
export default async function globalTeardown(): Promise<void> {
  const ds = await new DataSource({
    type: 'postgres',
    url: process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }, // requerido por Neon
    synchronize: false,
  }).initialize();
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
    // Fixtures de promotions.e2e-spec.ts — category/product/variant creados
    // por repository directo en beforeAll (sin pasar por el controller), con
    // cleanup propio en afterAll. Si beforeAll falla a mitad de camino,
    // afterAll nunca corre (app/dataSource pueden no estar listos) y quedan
    // huérfanos: category 'categoria-prueba-%', product 'Producto de
    // prueba-%'/brand 'TestBrand-%', y las promotion 'Promo-%' que referencian
    // esa category/product (FK RESTRICT, hay que borrarlas primero).
    await qr.query(`
      DELETE FROM promotion WHERE name LIKE 'Promo-%'
        OR category_id IN (SELECT id FROM category WHERE slug LIKE 'categoria-prueba-%')
        OR product_id IN (SELECT id FROM product WHERE name LIKE 'Producto de prueba-%');
    `);
    await qr.query(`
      DELETE FROM product_variant WHERE product_id IN (
        SELECT id FROM product WHERE name LIKE 'Producto de prueba-%'
      );
    `);
    await qr.query(`
      DELETE FROM product WHERE name LIKE 'Producto de prueba-%'
        OR brand LIKE 'TestBrand-%';
    `);
    await qr.query(`
      DELETE FROM category WHERE slug LIKE 'laptops-%' OR slug LIKE 'dup-%'
        OR slug LIKE 'patch-target-%' OR slug LIKE 'delete-target-%'
        OR slug LIKE 'delete-ok-%' OR slug LIKE 'e2e-reco-cat-%'
        OR slug LIKE 'e2e-checkout-cat-%' OR slug LIKE 'diff-target-%'
        OR slug LIKE 'categoria-prueba-%';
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
