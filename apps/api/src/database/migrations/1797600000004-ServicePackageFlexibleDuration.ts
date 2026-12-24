import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ServicePackageFlexibleDuration1797600000004
  implements MigrationInterface
{
  async up(q: QueryRunner) {
    await q.query(
      `ALTER TABLE expert_service_packages DROP CONSTRAINT IF EXISTS expert_service_packages_duration_minutes_check`,
    );
    await q.query(
      `ALTER TABLE expert_service_packages ADD CONSTRAINT expert_service_packages_duration_minutes_check CHECK (duration_minutes >= 15 AND duration_minutes <= 240)`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(
      `ALTER TABLE expert_service_packages DROP CONSTRAINT IF EXISTS expert_service_packages_duration_minutes_check`,
    );
    await q.query(
      `ALTER TABLE expert_service_packages ADD CONSTRAINT expert_service_packages_duration_minutes_check CHECK (duration_minutes IN (60, 90))`,
    );
  }
}

