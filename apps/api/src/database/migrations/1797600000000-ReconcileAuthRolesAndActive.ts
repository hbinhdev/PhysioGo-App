import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ReconcileAuthRolesAndActive1797600000000
  implements MigrationInterface
{
  async up(q: QueryRunner) {
    await q.query(
      `ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check`,
    );
    await q.query(
      `ALTER TABLE users ADD CONSTRAINT users_role_check CHECK(role IN ('ADMIN','CUSTOMER','PROVIDER','CLIENT','EXPERT','OWNER','RECEPTIONIST','TECHNICIAN'))`,
    );
    await q.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true`,
    );
    await q.query(`UPDATE users SET active = (status = 'ACTIVE')`);
  }

  async down(q: QueryRunner) {
    await q.query(`ALTER TABLE users DROP COLUMN IF EXISTS active`);
    await q.query(
      `ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check`,
    );
    await q.query(
      `ALTER TABLE users ADD CONSTRAINT users_role_check CHECK(role IN ('ADMIN','CUSTOMER','PROVIDER'))`,
    );
  }
}

