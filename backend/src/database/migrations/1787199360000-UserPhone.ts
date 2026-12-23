import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Agrega `phone` a `user` (gap detectado en US5: el repartidor no tenía
 * forma de contactar al cliente — OrderView solo traía `userId` crudo, sin
 * nombre ni teléfono). Nullable: usuarios existentes y los creados por
 * Google OAuth (sin passwordHash tampoco) no tienen teléfono.
 */
export class UserPhone1787199360000 implements MigrationInterface {
  name = 'UserPhone1787199360000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user" ADD COLUMN phone varchar(30) NULL;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user" DROP COLUMN phone;
    `);
  }
}
