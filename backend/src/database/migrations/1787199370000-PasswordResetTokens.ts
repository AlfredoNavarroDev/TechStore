import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Soporte para POST /auth/forgot-password + /auth/reset-password. Mismo
 * patrón que refresh_token (Foundational): solo se guarda el hash del
 * token, expira, se marca usado en vez de borrarse.
 */
export class PasswordResetTokens1787199370000 implements MigrationInterface {
  name = 'PasswordResetTokens1787199370000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE password_reset_token (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
        token_hash varchar(255) NOT NULL,
        expires_at timestamptz NOT NULL,
        used_at timestamptz NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX idx_password_reset_token_hash ON password_reset_token (token_hash);`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_password_reset_token_user ON password_reset_token (user_id);`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE password_reset_token;`);
  }
}
