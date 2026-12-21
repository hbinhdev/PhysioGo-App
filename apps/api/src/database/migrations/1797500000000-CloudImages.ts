import type { MigrationInterface, QueryRunner } from 'typeorm';
export class CloudImages1797500000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(
      `ALTER TABLE provider_documents ALTER COLUMN content DROP NOT NULL, ADD COLUMN "cloudinaryId" varchar UNIQUE, ADD CONSTRAINT document_storage CHECK ((content IS NOT NULL AND "cloudinaryId" IS NULL) OR (content IS NULL AND "cloudinaryId" IS NOT NULL AND mime IN ('image/jpeg','image/png')))`,
    );
  }
  async down(q: QueryRunner) {
    await q.query(
      `ALTER TABLE provider_documents ALTER COLUMN content SET NOT NULL, DROP CONSTRAINT document_storage, DROP COLUMN "cloudinaryId"`,
    );
  }
}
