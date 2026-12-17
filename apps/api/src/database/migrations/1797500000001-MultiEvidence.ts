import type { MigrationInterface, QueryRunner } from 'typeorm';
export class MultiEvidence1797500000001 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`DROP INDEX current_evidence;
 CREATE INDEX evidence_application ON provider_documents ("applicationId",status);
 CREATE TABLE document_cleanup (key text PRIMARY KEY, attempted timestamptz);
 ALTER TABLE provider_documents DROP CONSTRAINT document_storage, ADD CONSTRAINT document_storage CHECK ((status='REPLACED' AND content IS NULL AND "cloudinaryId" IS NULL) OR (content IS NOT NULL AND "cloudinaryId" IS NULL) OR (content IS NULL AND "cloudinaryId" IS NOT NULL AND mime IN ('image/jpeg','image/png')))`);
  }
  async down(): Promise<void> {
    throw new Error(
      'Deleted document contents cannot be restored. Restore a backup.',
    );
  }
}
