import type { MigrationInterface, QueryRunner } from 'typeorm';

export class BookingWorkflowAndFees1797600000009
  implements MigrationInterface
{
  async up(q: QueryRunner) {
    await q.query(
      `ALTER TABLE expert_bookings DROP CONSTRAINT IF EXISTS bookings_status_check`,
    );
    await q.query(
      `ALTER TABLE expert_bookings DROP CONSTRAINT IF EXISTS expert_bookings_status_check`,
    );
    await q.query(
      `ALTER TABLE expert_bookings ADD CONSTRAINT expert_bookings_status_check CHECK (status IN ('PENDING_ACCEPTANCE','CONFIRMED','ON_THE_WAY','CHECKED_IN','COMPLETED','REJECTED','CANCELLED'))`,
    );
    await q.query(
      `ALTER TABLE expert_bookings ADD COLUMN IF NOT EXISTS payment_method varchar NOT NULL DEFAULT 'ONLINE' CHECK (payment_method IN ('ONLINE','CASH'))`,
    );
    await q.query(
      `ALTER TABLE expert_bookings ADD COLUMN IF NOT EXISTS platform_fee_vnd integer NOT NULL DEFAULT 0`,
    );
    await q.query(
      `ALTER TABLE expert_bookings ADD COLUMN IF NOT EXISTS expert_earning_vnd integer NOT NULL DEFAULT 0`,
    );
    await q.query(
      `ALTER TABLE expert_bookings ADD COLUMN IF NOT EXISTS rejection_reason text`,
    );
    await q.query(
      `ALTER TABLE expert_bookings ADD COLUMN IF NOT EXISTS post_session_notes text`,
    );

    await q.query(
      `ALTER TABLE wallet_transactions DROP CONSTRAINT IF EXISTS wallet_transactions_type_check`,
    );
    await q.query(
      `ALTER TABLE wallet_transactions ADD CONSTRAINT wallet_transactions_type_check CHECK (type IN ('BOOKING_EARNING','TOP_UP','WITHDRAW','PLATFORM_FEE'))`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(
      `ALTER TABLE wallet_transactions DROP CONSTRAINT IF EXISTS wallet_transactions_type_check`,
    );
    await q.query(
      `ALTER TABLE wallet_transactions ADD CONSTRAINT wallet_transactions_type_check CHECK (type IN ('BOOKING_EARNING','TOP_UP','WITHDRAW'))`,
    );
    await q.query(
      `ALTER TABLE expert_bookings DROP COLUMN IF EXISTS post_session_notes`,
    );
    await q.query(
      `ALTER TABLE expert_bookings DROP COLUMN IF EXISTS rejection_reason`,
    );
    await q.query(
      `ALTER TABLE expert_bookings DROP COLUMN IF EXISTS expert_earning_vnd`,
    );
    await q.query(
      `ALTER TABLE expert_bookings DROP COLUMN IF EXISTS platform_fee_vnd`,
    );
    await q.query(`ALTER TABLE expert_bookings DROP COLUMN IF EXISTS payment_method`);
    await q.query(
      `ALTER TABLE expert_bookings DROP CONSTRAINT IF EXISTS expert_bookings_status_check`,
    );
    await q.query(
      `ALTER TABLE expert_bookings ADD CONSTRAINT expert_bookings_status_check CHECK (status IN ('CONFIRMED','ON_THE_WAY','CHECKED_IN','COMPLETED','CANCELLED'))`,
    );
  }
}

