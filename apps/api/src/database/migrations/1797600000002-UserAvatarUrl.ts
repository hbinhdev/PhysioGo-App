import type { MigrationInterface, QueryRunner } from 'typeorm';

export class UserAvatarUrl1797600000002 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url varchar`,
    );
  }

  async down(q: QueryRunner) {
    await q.query(`ALTER TABLE users DROP COLUMN IF EXISTS avatar_url`);
  }
}

