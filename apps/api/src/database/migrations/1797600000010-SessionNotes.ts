import type { MigrationInterface, QueryRunner } from 'typeorm';

export class SessionNotes1797600000010 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `CREATE TABLE session_notes (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        booking_id uuid NOT NULL UNIQUE REFERENCES expert_bookings(id) ON DELETE CASCADE,
        expert_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        muscle_joint_assessment text NOT NULL,
        techniques_performed text NOT NULL,
        home_exercises text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      )`,
    );
    await q.query(
      `CREATE INDEX idx_session_notes_expert_created ON session_notes (expert_id, created_at DESC)`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(`DROP TABLE IF EXISTS session_notes`);
  }
}

