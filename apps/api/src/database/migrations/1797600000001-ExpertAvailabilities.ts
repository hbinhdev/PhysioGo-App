import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ExpertAvailabilities1797600000001
  implements MigrationInterface
{
  async up(q: QueryRunner) {
    await q.query(
      `ALTER TABLE expert_profiles ADD COLUMN IF NOT EXISTS accepts_home boolean NOT NULL DEFAULT true`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD COLUMN IF NOT EXISTS accepts_clinic boolean NOT NULL DEFAULT true`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD COLUMN IF NOT EXISTS max_radius_km integer NOT NULL DEFAULT 10`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD COLUMN IF NOT EXISTS extra_km_fee_vnd integer NOT NULL DEFAULT 15000`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD COLUMN IF NOT EXISTS buffer_minutes integer NOT NULL DEFAULT 15`,
    );

    await q.query(
      `CREATE TABLE expert_availabilities (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
        enabled boolean NOT NULL DEFAULT true,
        start_time varchar(5) NOT NULL,
        end_time varchar(5) NOT NULL,
        service_mode varchar NOT NULL DEFAULT 'BOTH' CHECK (service_mode IN ('HOME','CLINIC','BOTH')),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (user_id, day_of_week)
      )`,
    );
    await q.query(
      `CREATE INDEX idx_expert_availabilities_user ON expert_availabilities (user_id, enabled)`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(`DROP TABLE IF EXISTS expert_availabilities`);
    await q.query(
      `ALTER TABLE expert_profiles DROP COLUMN IF EXISTS buffer_minutes`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP COLUMN IF EXISTS extra_km_fee_vnd`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP COLUMN IF EXISTS max_radius_km`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP COLUMN IF EXISTS accepts_clinic`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP COLUMN IF EXISTS accepts_home`,
    );
  }
}

