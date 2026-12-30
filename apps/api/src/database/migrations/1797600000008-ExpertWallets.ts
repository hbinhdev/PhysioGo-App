import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ExpertWallets1797600000008 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `CREATE TABLE expert_wallets (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        balance_vnd integer NOT NULL DEFAULT 0 CHECK (balance_vnd >= 0),
        pending_withdraw_vnd integer NOT NULL DEFAULT 0 CHECK (pending_withdraw_vnd >= 0),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`,
    );

    await q.query(
      `CREATE TABLE wallet_transactions (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        wallet_id uuid NOT NULL REFERENCES expert_wallets(id) ON DELETE CASCADE,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        booking_id uuid REFERENCES expert_bookings(id) ON DELETE SET NULL,
        type varchar NOT NULL CHECK (type IN ('BOOKING_EARNING','TOP_UP','WITHDRAW')),
        amount_vnd integer NOT NULL CHECK (amount_vnd > 0),
        status varchar NOT NULL DEFAULT 'COMPLETED' CHECK (status IN ('COMPLETED','PENDING','REJECTED')),
        bank_name varchar(100),
        bank_account_number varchar(40),
        bank_account_name varchar(120),
        note text,
        created_at timestamptz NOT NULL DEFAULT now()
      )`,
    );

    await q.query(
      `CREATE INDEX idx_wallet_transactions_user_created ON wallet_transactions (user_id, created_at DESC)`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(`DROP TABLE IF EXISTS wallet_transactions`);
    await q.query(`DROP TABLE IF EXISTS expert_wallets`);
  }
}

