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
    await qr.query(`
      DELETE FROM category WHERE slug LIKE 'laptops-%' OR slug LIKE 'dup-%'
        OR slug LIKE 'patch-target-%' OR slug LIKE 'delete-target-%'
        OR slug LIKE 'delete-ok-%';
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
