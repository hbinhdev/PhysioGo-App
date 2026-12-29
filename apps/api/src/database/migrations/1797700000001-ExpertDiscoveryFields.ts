import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ExpertDiscoveryFields1797700000001 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `ALTER TABLE expert_profiles ADD COLUMN IF NOT EXISTS base_lat double precision`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD COLUMN IF NOT EXISTS base_lng double precision`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD COLUMN IF NOT EXISTS base_address text`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD COLUMN IF NOT EXISTS clinic_address text`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD COLUMN IF NOT EXISTS district varchar(120)`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD COLUMN IF NOT EXISTS free_travel_radius_km integer NOT NULL DEFAULT 3`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD COLUMN IF NOT EXISTS rating_avg numeric(3,2) NOT NULL DEFAULT 0`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD COLUMN IF NOT EXISTS rating_count integer NOT NULL DEFAULT 0`,
    );

    await q.query(
      `ALTER TABLE expert_profiles DROP CONSTRAINT IF EXISTS chk_expert_profiles_coords_pair`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD CONSTRAINT chk_expert_profiles_coords_pair CHECK ((base_lat IS NULL AND base_lng IS NULL) OR (base_lat IS NOT NULL AND base_lng IS NOT NULL))`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP CONSTRAINT IF EXISTS chk_expert_profiles_lat_range`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD CONSTRAINT chk_expert_profiles_lat_range CHECK (base_lat IS NULL OR (base_lat >= -90 AND base_lat <= 90))`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP CONSTRAINT IF EXISTS chk_expert_profiles_lng_range`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD CONSTRAINT chk_expert_profiles_lng_range CHECK (base_lng IS NULL OR (base_lng >= -180 AND base_lng <= 180))`,
    );
    await q.query(
      `UPDATE expert_profiles SET free_travel_radius_km = GREATEST(0, LEAST(free_travel_radius_km, max_radius_km)) WHERE free_travel_radius_km > max_radius_km`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP CONSTRAINT IF EXISTS chk_expert_profiles_free_radius`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD CONSTRAINT chk_expert_profiles_free_radius CHECK (free_travel_radius_km >= 0 AND free_travel_radius_km <= 50 AND free_travel_radius_km <= max_radius_km)`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP CONSTRAINT IF EXISTS chk_expert_profiles_rating`,
    );
    await q.query(
      `ALTER TABLE expert_profiles ADD CONSTRAINT chk_expert_profiles_rating CHECK (rating_avg >= 0 AND rating_avg <= 5 AND rating_count >= 0)`,
    );

    await q.query(
      `CREATE INDEX IF NOT EXISTS idx_expert_profiles_discovery ON expert_profiles (verification_status, accepts_home, accepts_clinic, specialty_tier)`,
    );
    await q.query(
      `CREATE INDEX IF NOT EXISTS idx_expert_profiles_geo ON expert_profiles (base_lat, base_lng) WHERE verification_status = 'APPROVED' AND base_lat IS NOT NULL AND base_lng IS NOT NULL`,
    );
    await q.query(
      `CREATE INDEX IF NOT EXISTS idx_service_packages_active_price ON expert_service_packages (user_id, is_active, home_price_vnd, clinic_price_vnd)`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(`DROP INDEX IF EXISTS idx_service_packages_active_price`);
    await q.query(`DROP INDEX IF EXISTS idx_expert_profiles_geo`);
    await q.query(`DROP INDEX IF EXISTS idx_expert_profiles_discovery`);

    await q.query(
      `ALTER TABLE expert_profiles DROP CONSTRAINT IF EXISTS chk_expert_profiles_rating`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP CONSTRAINT IF EXISTS chk_expert_profiles_free_radius`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP CONSTRAINT IF EXISTS chk_expert_profiles_lng_range`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP CONSTRAINT IF EXISTS chk_expert_profiles_lat_range`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP CONSTRAINT IF EXISTS chk_expert_profiles_coords_pair`,
    );

    await q.query(
      `ALTER TABLE expert_profiles DROP COLUMN IF EXISTS rating_count`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP COLUMN IF EXISTS rating_avg`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP COLUMN IF EXISTS free_travel_radius_km`,
    );
    await q.query(`ALTER TABLE expert_profiles DROP COLUMN IF EXISTS district`);
    await q.query(
      `ALTER TABLE expert_profiles DROP COLUMN IF EXISTS clinic_address`,
    );
    await q.query(
      `ALTER TABLE expert_profiles DROP COLUMN IF EXISTS base_address`,
    );
    await q.query(`ALTER TABLE expert_profiles DROP COLUMN IF EXISTS base_lng`);
    await q.query(`ALTER TABLE expert_profiles DROP COLUMN IF EXISTS base_lat`);
  }
}
