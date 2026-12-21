import type { MigrationInterface, QueryRunner } from 'typeorm';
export class ProviderReview1797400000002 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(`
CREATE TABLE providers (
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
"userId" uuid NOT NULL UNIQUE,
"displayName" varchar NOT NULL,
"type" varchar NOT NULL,
"operation" varchar NOT NULL,
"version" integer NOT NULL,
"createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE provider_applications (
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
"providerId" uuid NOT NULL UNIQUE,
"status" varchar NOT NULL,
"reviewerId" uuid,
"version" integer NOT NULL,
"requested" uuid[] NOT NULL,
"approved" uuid[] NOT NULL,
"required" text[] NOT NULL,
"createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE provider_documents (
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
"applicationId" uuid NOT NULL,
"kind" varchar NOT NULL,
"status" varchar NOT NULL,
"mime" varchar NOT NULL,
"content" bytea NOT NULL,
"expiresAt" timestamptz,
"specialtyId" uuid,
"createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE specialties (
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
"name" varchar NOT NULL UNIQUE,
"requiresCertificate" boolean NOT NULL,
"createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE provider_review_histories (
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
"applicationId" uuid NOT NULL,
"actorId" uuid NOT NULL,
"action" varchar NOT NULL,
"version" integer NOT NULL,
"documentId" uuid,
"reason" varchar,
"internalNote" varchar,
"details" jsonb NOT NULL,
"createdAt" timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE provider_notifications (
id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
"eventId" uuid NOT NULL UNIQUE,
"userId" uuid NOT NULL,
"message" varchar NOT NULL,
"state" varchar NOT NULL,
"createdAt" timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE providers ADD FOREIGN KEY ("userId") REFERENCES users(id), ADD CHECK(type IN ('INDIVIDUAL','BUSINESS')), ADD CHECK(operation IN ('PAUSED','ACTIVE','SUSPENDED'));
ALTER TABLE provider_applications ADD FOREIGN KEY ("providerId") REFERENCES providers(id),ADD FOREIGN KEY ("reviewerId") REFERENCES users(id), ADD CHECK(status IN ('DRAFT','PENDING','IN_REVIEW','NEEDS_UPDATE','REJECTED','APPROVED'));
ALTER TABLE provider_documents ADD FOREIGN KEY ("applicationId") REFERENCES provider_applications(id),ADD FOREIGN KEY ("specialtyId") REFERENCES specialties(id), ADD CHECK(status IN ('PENDING','APPROVED','REJECTED','REPLACED'));
CREATE UNIQUE INDEX current_evidence ON provider_documents ("applicationId",kind,COALESCE("specialtyId"::text,'')) WHERE status<>'REPLACED';
ALTER TABLE provider_review_histories ADD FOREIGN KEY ("applicationId") REFERENCES provider_applications(id),ADD FOREIGN KEY ("actorId") REFERENCES users(id),ADD FOREIGN KEY ("documentId") REFERENCES provider_documents(id), ADD UNIQUE("applicationId",version);
ALTER TABLE provider_notifications ADD FOREIGN KEY ("eventId") REFERENCES provider_review_histories(id),ADD FOREIGN KEY ("userId") REFERENCES users(id);
CREATE UNIQUE INDEX specialty_name ON specialties(lower(name));
INSERT INTO specialties(name,"requiresCertificate") VALUES ('Giãn cơ thể thao',false),('Vật lý trị liệu',true),('Phục hồi chức năng',true),('Nắn chỉnh',true);
`);
  }
  async down(q: QueryRunner) {
    const rows: unknown[] = await q.query(
      'SELECT 1 FROM providers UNION ALL SELECT 1 FROM specialties OFFSET 4 LIMIT 1',
    );
    if (rows.length) throw Error('Preserve provider data before rollback');
    await q.query(
      'DROP TABLE provider_notifications,provider_review_histories,provider_documents,provider_applications,providers,specialties',
    );
  }
}
