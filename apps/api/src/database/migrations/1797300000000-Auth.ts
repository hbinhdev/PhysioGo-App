import type { MigrationInterface, QueryRunner } from 'typeorm';
export class Auth1797300000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `CREATE TABLE users (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email varchar UNIQUE NOT NULL CHECK(email=lower(trim(email))), "passwordHash" varchar NOT NULL, role varchar NOT NULL CHECK(role IN ('OWNER','RECEPTIONIST','TECHNICIAN')), active boolean NOT NULL DEFAULT true)`,
    );
    await q.query(
      `CREATE TABLE auth_sessions (id uuid PRIMARY KEY, "userId" uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, "refreshHash" varchar NOT NULL, "expiresAt" timestamptz NOT NULL)`,
    );
    await q.query(
      'CREATE INDEX idx_auth_session_user ON auth_sessions ("userId")',
    );
    await q.query('CREATE INDEX session_expiry ON auth_sessions ("expiresAt")');
  }
  async down(q: QueryRunner) {
    await q.query('DROP TABLE auth_sessions');
    await q.query('DROP TABLE users');
  }
}
