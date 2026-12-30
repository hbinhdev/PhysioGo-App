import type { MigrationInterface, QueryRunner } from 'typeorm';

export class BookingCheckInPhoto1797600000007 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `ALTER TABLE expert_bookings ADD COLUMN IF NOT EXISTS check_in_photo_url text`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(
      `ALTER TABLE expert_bookings DROP COLUMN IF EXISTS check_in_photo_url`,
    );
  }
}

