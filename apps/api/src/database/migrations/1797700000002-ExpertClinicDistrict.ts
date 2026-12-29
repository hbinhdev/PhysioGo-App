import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ExpertClinicDistrict1797700000002 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `ALTER TABLE expert_profiles ADD COLUMN IF NOT EXISTS clinic_district varchar(120)`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(
      `ALTER TABLE expert_profiles DROP COLUMN IF EXISTS clinic_district`,
    );
  }
}
