import type { MigrationInterface, QueryRunner } from 'typeorm';

export class FirebaseDevices1797300000002 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `ALTER TABLE users ALTER COLUMN "passwordHash" DROP NOT NULL`,
    );
    await q.query(
      `ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check`,
    );
    await q.query(
      `ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('OWNER','RECEPTIONIST','TECHNICIAN','CLIENT','EXPERT','ADMIN'))`,
    );
    await q.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS firebase_uid varchar UNIQUE`,
    );
    await q.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider varchar NOT NULL DEFAULT 'LOCAL'`,
    );

    await q.query(
      `CREATE TABLE user_devices (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        fcm_token varchar UNIQUE NOT NULL,
        device_type varchar NOT NULL CHECK (device_type IN ('WEB_PWA','IOS','ANDROID')),
        last_active_at timestamptz NOT NULL DEFAULT now(),
        created_at timestamptz NOT NULL DEFAULT now()
      )`,
    );
    await q.query(
      `CREATE INDEX idx_user_devices_user ON user_devices (user_id)`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(`DROP TABLE IF EXISTS user_devices`);
    await q.query(`ALTER TABLE users DROP COLUMN IF EXISTS auth_provider`);
    await q.query(`ALTER TABLE users DROP COLUMN IF EXISTS firebase_uid`);
    await q.query(
      `ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check`,
    );
    await q.query(
      `ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('OWNER','RECEPTIONIST','TECHNICIAN'))`,
    );
    await q.query(
      `ALTER TABLE users ALTER COLUMN "passwordHash" SET NOT NULL`,
    );
  }
}

