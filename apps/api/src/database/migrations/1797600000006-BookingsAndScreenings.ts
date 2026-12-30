import type { MigrationInterface, QueryRunner } from 'typeorm';

export class BookingsAndScreenings1797600000006 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `CREATE TABLE expert_bookings (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        client_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expert_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        service_package_id uuid REFERENCES expert_service_packages(id) ON DELETE SET NULL,
        service_name varchar(120) NOT NULL,
        duration_minutes integer NOT NULL,
        service_mode varchar NOT NULL CHECK (service_mode IN ('HOME','CLINIC')),
        status varchar NOT NULL DEFAULT 'CONFIRMED' CHECK (status IN ('CONFIRMED','ON_THE_WAY','CHECKED_IN','COMPLETED','CANCELLED')),
        scheduled_start timestamptz NOT NULL,
        scheduled_end timestamptz NOT NULL,
        address_text text NOT NULL,
        target_lat double precision,
        target_lng double precision,
        total_price_vnd integer NOT NULL,
        departed_at timestamptz,
        checked_in_at timestamptz,
        checked_in_lat double precision,
        checked_in_lng double precision,
        checked_in_distance_meters integer,
        checked_out_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`,
    );
    await q.query(
      `CREATE INDEX idx_expert_bookings_expert_schedule ON expert_bookings (expert_id, status, scheduled_start)`,
    );

    await q.query(
      `CREATE TABLE booking_screenings (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        booking_id uuid NOT NULL UNIQUE REFERENCES expert_bookings(id) ON DELETE CASCADE,
        pain_areas jsonb NOT NULL DEFAULT '[]'::jsonb,
        pain_level smallint NOT NULL CHECK (pain_level BETWEEN 1 AND 10),
        medical_alerts jsonb NOT NULL DEFAULT '[]'::jsonb,
        notes text,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(`DROP TABLE IF EXISTS booking_screenings`);
    await q.query(`DROP TABLE IF EXISTS expert_bookings`);
  }
}

