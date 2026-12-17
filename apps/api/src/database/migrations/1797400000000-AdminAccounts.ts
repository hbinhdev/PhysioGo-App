import type { MigrationInterface, QueryRunner } from 'typeorm';
export class AdminAccounts1797400000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`LOCK TABLE users IN ACCESS EXCLUSIVE MODE`);
    if (await q.hasTable('audit_logs'))
      throw Error('Review existing audit_logs before migration');
    const legacy: unknown[] = await q.query(
      "SELECT 1 FROM users WHERE role <> 'OWNER' LIMIT 1",
    );
    if (legacy.length)
      throw Error(
        'Review legacy staff accounts before migrating. No staff roles are converted automatically.',
      );
    await q.query(`
 ALTER TABLE users DROP CONSTRAINT users_role_check;
 UPDATE users SET role='ADMIN' WHERE role='OWNER';
 ALTER TABLE users ADD CONSTRAINT users_role_check CHECK(role IN ('ADMIN','CUSTOMER','PROVIDER')),
 ADD COLUMN status varchar NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE','BANNED','SUSPENDED','DEACTIVATED','PENDING_VERIFICATION')),
 ADD COLUMN "suspendedUntil" timestamptz,
 ADD COLUMN "createdAt" timestamptz DEFAULT now(),
 ADD CONSTRAINT suspension_expiry CHECK((status='SUSPENDED')=("suspendedUntil" IS NOT NULL));
 UPDATE users SET status='DEACTIVATED' WHERE NOT active;
 UPDATE users SET "createdAt"=NULL;
 ALTER TABLE users DROP COLUMN active;
 ALTER TABLE auth_sessions ADD COLUMN "verifiedAt" timestamptz;
 CREATE TABLE audit_logs(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), "actorId" uuid NOT NULL, "targetId" uuid NOT NULL, action varchar NOT NULL, reason varchar, "previousStatus" varchar, "newStatus" varchar, "suspendedUntil" timestamptz, "createdAt" timestamptz NOT NULL DEFAULT now());
 CREATE INDEX audit_target ON audit_logs("targetId","createdAt");
 CREATE INDEX audit_time ON audit_logs("createdAt");
 CREATE INDEX users_role_status ON users(role,status)`);
  }
  async down(q: QueryRunner) {
    const rows: unknown[] = await q.query(
      "SELECT 1 FROM users WHERE role <> 'ADMIN' OR status NOT IN ('ACTIVE','DEACTIVATED') UNION ALL SELECT 1 FROM audit_logs LIMIT 1",
    );
    if (rows.length)
      throw Error(
        'Rollback blocked to preserve marketplace accounts or audit history',
      );
    await q.query(`DROP TABLE audit_logs;
 ALTER TABLE auth_sessions DROP COLUMN "verifiedAt";
 ALTER TABLE users DROP CONSTRAINT users_role_check, ADD COLUMN active boolean NOT NULL DEFAULT true;
 UPDATE users SET role='OWNER',active=(status='ACTIVE');
 ALTER TABLE users DROP COLUMN status,DROP COLUMN "suspendedUntil",DROP COLUMN "createdAt",ADD CONSTRAINT users_role_check CHECK(role IN ('OWNER','RECEPTIONIST','TECHNICIAN'))`);
  }
}
