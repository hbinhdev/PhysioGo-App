import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ExpertServicePackages1797600000003
  implements MigrationInterface
{
  async up(q: QueryRunner) {
    await q.query(
      `CREATE TABLE expert_service_packages (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name varchar(120) NOT NULL,
        description text,
        specialty_tier varchar NOT NULL CHECK (specialty_tier IN ('STRETCHING','PHYSIOTHERAPY')),
        duration_minutes integer NOT NULL CHECK (duration_minutes IN (60, 90)),
        clinic_price_vnd integer CHECK (clinic_price_vnd IS NULL OR (clinic_price_vnd >= 50000 AND clinic_price_vnd <= 10000000)),
        home_price_vnd integer CHECK (home_price_vnd IS NULL OR (home_price_vnd >= 50000 AND home_price_vnd <= 10000000)),
        is_active boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CHECK (clinic_price_vnd IS NOT NULL OR home_price_vnd IS NOT NULL)
      )`,
    );
    await q.query(
      `CREATE INDEX idx_expert_service_packages_user ON expert_service_packages (user_id, is_active)`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(`DROP TABLE IF EXISTS expert_service_packages`);
  }
}

