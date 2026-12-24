import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ServicePackageMinPrice10k1797600000005
  implements MigrationInterface
{
  async up(q: QueryRunner) {
    await q.query(
      `ALTER TABLE expert_service_packages DROP CONSTRAINT IF EXISTS expert_service_packages_clinic_price_vnd_check`,
    );
    await q.query(
      `ALTER TABLE expert_service_packages ADD CONSTRAINT expert_service_packages_clinic_price_vnd_check CHECK (clinic_price_vnd IS NULL OR (clinic_price_vnd >= 10000 AND clinic_price_vnd <= 10000000))`,
    );
    await q.query(
      `ALTER TABLE expert_service_packages DROP CONSTRAINT IF EXISTS expert_service_packages_home_price_vnd_check`,
    );
    await q.query(
      `ALTER TABLE expert_service_packages ADD CONSTRAINT expert_service_packages_home_price_vnd_check CHECK (home_price_vnd IS NULL OR (home_price_vnd >= 10000 AND home_price_vnd <= 10000000))`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(
      `ALTER TABLE expert_service_packages DROP CONSTRAINT IF EXISTS expert_service_packages_clinic_price_vnd_check`,
    );
    await q.query(
      `ALTER TABLE expert_service_packages ADD CONSTRAINT expert_service_packages_clinic_price_vnd_check CHECK (clinic_price_vnd IS NULL OR (clinic_price_vnd >= 50000 AND clinic_price_vnd <= 10000000))`,
    );
    await q.query(
      `ALTER TABLE expert_service_packages DROP CONSTRAINT IF EXISTS expert_service_packages_home_price_vnd_check`,
    );
    await q.query(
      `ALTER TABLE expert_service_packages ADD CONSTRAINT expert_service_packages_home_price_vnd_check CHECK (home_price_vnd IS NULL OR (home_price_vnd >= 50000 AND home_price_vnd <= 10000000))`,
    );
  }
}

