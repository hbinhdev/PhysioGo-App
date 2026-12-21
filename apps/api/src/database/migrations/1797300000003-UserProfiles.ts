import type { MigrationInterface, QueryRunner } from 'typeorm';

export class UserProfiles1797300000003 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS full_name varchar`,
    );
    await q.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS phone varchar`);
    await q.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS gender varchar`);
    await q.query(
      `ALTER TABLE users DROP CONSTRAINT IF EXISTS users_gender_check`,
    );
    await q.query(
      `ALTER TABLE users ADD CONSTRAINT users_gender_check CHECK (gender IS NULL OR gender IN ('MALE','FEMALE','OTHER'))`,
    );
    await q.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS district varchar`,
    );
    await q.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS care_goals jsonb NOT NULL DEFAULT '[]'`,
    );
    await q.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_completed boolean NOT NULL DEFAULT false`,
    );

    await q.query(
      `CREATE TABLE expert_profiles (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        specialty_tier varchar NOT NULL CHECK (specialty_tier IN ('STRETCHING','PHYSIOTHERAPY')),
        years_of_experience integer NOT NULL DEFAULT 0,
        service_mode varchar NOT NULL CHECK (service_mode IN ('HOME','CLINIC','BOTH')),
        id_card_number varchar NOT NULL,
        id_card_front_key varchar NOT NULL,
        id_card_back_key varchar NOT NULL,
        bio text,
        verification_status varchar NOT NULL DEFAULT 'PENDING' CHECK (verification_status IN ('PENDING','APPROVED','REJECTED')),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`,
    );

    await q.query(
      `CREATE TABLE expert_credentials (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        expert_profile_id uuid NOT NULL REFERENCES expert_profiles(id) ON DELETE CASCADE,
        title varchar NOT NULL,
        file_key varchar,
        created_at timestamptz NOT NULL DEFAULT now()
      )`,
    );
    await q.query(
      `CREATE INDEX idx_expert_credentials_profile ON expert_credentials (expert_profile_id)`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(`DROP TABLE IF EXISTS expert_credentials`);
    await q.query(`DROP TABLE IF EXISTS expert_profiles`);
    await q.query(`ALTER TABLE users DROP COLUMN IF EXISTS profile_completed`);
    await q.query(`ALTER TABLE users DROP COLUMN IF EXISTS care_goals`);
    await q.query(`ALTER TABLE users DROP COLUMN IF EXISTS district`);
    await q.query(
      `ALTER TABLE users DROP CONSTRAINT IF EXISTS users_gender_check`,
    );
    await q.query(`ALTER TABLE users DROP COLUMN IF EXISTS gender`);
    await q.query(`ALTER TABLE users DROP COLUMN IF EXISTS phone`);
    await q.query(`ALTER TABLE users DROP COLUMN IF EXISTS full_name`);
  }
}

