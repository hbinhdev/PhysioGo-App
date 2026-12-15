import type { MigrationInterface, QueryRunner } from 'typeorm';
export class LoginOtp1797300000001 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `CREATE TABLE login_otps ("userId" uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,"challengeId" uuid UNIQUE NOT NULL,mac varchar NOT NULL, attempts integer NOT NULL,"sentAt" timestamptz NOT NULL)`,
    );
  }
  async down(q: QueryRunner) {
    await q.query('DROP TABLE login_otps');
  }
}
