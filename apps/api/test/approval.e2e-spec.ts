import { randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { ConfigService } from '@nestjs/config';
import { DataSource, type MigrationInterface, type QueryRunner } from 'typeorm';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it } from 'vitest';
import { Role, User } from '../src/modules/auth/entities/user.entity.js';
import { ProvidersService } from '../src/modules/providers/providers.service.js';
import { ReviewService } from '../src/modules/providers/review.service.js';
import { Provider } from '../src/modules/providers/entities/providers.entity.js';
import { Application } from '../src/modules/providers/entities/provider-applications.entity.js';
import { Specialty } from '../src/modules/providers/entities/specialties.entity.js';
import { Document } from '../src/modules/providers/entities/provider-documents.entity.js';
import { ReviewEvent } from '../src/modules/providers/entities/provider-review-histories.entity.js';
import { ReviewNotice } from '../src/modules/providers/entities/provider-notifications.entity.js';
import { AuditLog } from '../src/modules/users/entities/audit-log.entity.js';
import { DocumentStorage } from '../src/modules/providers/document-storage.js';
import { ExpertProfile } from '../src/modules/users/entities/expert-profile.entity.js';

const db = new DataSource({
  type: 'postgres',
  host: process.env.PGHOST,
  port: Number(process.env.PGPORT ?? 5432),
  username: process.env.PGUSER,
  password: process.env.PGPASSWORD,
  database: process.env.PGDATABASE,
  entities: [User, ExpertProfile, Provider, Application, Specialty, Document, ReviewEvent, ReviewNotice, AuditLog],
  installExtensions: false,
  synchronize: false,
});
let runner: QueryRunner;
let providers: ProvidersService;
let reviews: ReviewService;
const admin = randomUUID();
const userId = randomUUID();
let stretch: string;
let physio: string;
let legacy: string;

beforeAll(async () => {
  if (!process.env.PGHOST) throw new Error('Use a disposable PGHOST');
  await db.initialize();
  runner = db.createQueryRunner();
  await runner.startTransaction();
  const schema = `"test_${randomUUID()}"`;
  await runner.query(`CREATE SCHEMA ${schema}; SET LOCAL search_path TO ${schema}`);
  const migrations = await readdir(new URL('../src/database/migrations/', import.meta.url));
  for (const file of migrations.filter((name) => name.endsWith('.ts')).sort()) {
    const mod = await import(`../src/database/migrations/${file.slice(0, -3)}.ts`);
    const Migration = Object.values(mod)[0] as new () => MigrationInterface;
    await new Migration().up(runner);
  }
  const m = runner.manager;
  const scoped = Object.create(db, {
    transaction: { value: m.transaction.bind(m) },
    getRepository: { value: m.getRepository.bind(m) },
  }) as DataSource;
  providers = new ProvidersService(scoped);
  reviews = new ReviewService(scoped, providers, new DocumentStorage(new ConfigService({ NODE_ENV: 'test' })));
  await m.insert(User, [
    { id: admin, email: 'admin@example.org', role: Role.Admin },
    { id: userId, email: 'review@example.org', role: Role.Expert },
  ]);
  await m.insert(ExpertProfile, {
    userId,
    specialtyTier: 'STRETCHING',
    serviceMode: 'BOTH',
    idCardNumber: '123456789',
    idCardFrontKey: 'front',
    idCardBackKey: 'back',
  });
  stretch = (await m.findOneByOrFail(Specialty, { name: 'Giãn cơ thể thao' })).id;
  physio = (await m.findOneByOrFail(Specialty, { name: 'Vật lý trị liệu' })).id;
  legacy = (await providers.addSpecialty(admin, { name: 'Other', requiresCertificate: false })).id;
});

beforeEach(async () => { await runner.startTransaction(); });
afterEach(async () => { await runner.rollbackTransaction(); });
afterAll(async () => {
  if (runner?.isTransactionActive) await runner.rollbackTransaction();
  await runner?.release();
  if (db.isInitialized) await db.destroy();
});

async function ready(requested: string[]) {
  const m = runner.manager;
  const { provider, application } = await providers.create(admin, {
    userId, type: 'INDIVIDUAL', displayName: 'Reviewer', specialtyIds: requested,
  });
  await m.update(Application, application.id, { status: 'IN_REVIEW', reviewerId: admin });
  for (const specialtyId of [null, ...requested]) {
    for (const kind of specialtyId ? ['CERTIFICATE'] : ['IDENTITY_FRONT', 'IDENTITY_BACK']) {
      await m.insert(Document, {
        applicationId: application.id, kind, specialtyId, status: 'APPROVED',
        mime: 'application/pdf', content: Buffer.from('%PDF-file'),
      });
    }
  }
  return { id: application.id, providerId: provider.id };
}
function approve(id: string, approvedSpecialtyIds: string[], version = 1) {
  return reviews.run(admin, id, { action: 'APPROVED', data: { version, approvedSpecialtyIds } });
}

it('rejects mixed or unmapped approvals even with fully approved certificates', async () => {
  const { id } = await ready([stretch, physio, legacy]);
  await expect(approve(id, [stretch, physio])).rejects.toThrow('SPECIALTY_TIER_MISMATCH');
  await expect(approve(id, [legacy])).rejects.toThrow('SPECIALTY_TIER_MISMATCH');
  expect(await providers.detail(id, true)).toMatchObject({
    specialtyTier: 'STRETCHING', eligible: false, application: { version: 1, approved: [] },
  });
  await approve(id, [stretch]);
  expect((await providers.detail(id, true)).eligible).toBe(true);
});

it('hides stale eligibility and blocks resuming a legacy approval on another tier', async () => {
  const { id, providerId } = await ready([stretch]);
  await approve(id, [stretch]);
  await runner.manager.update(ExpertProfile, { userId }, { specialtyTier: 'PHYSIOTHERAPY' });
  expect((await providers.detail(providerId)).eligible).toBe(false);
  await providers.operation(admin, providerId, { version: 2, reason: 'hold' }, true);
  await expect(providers.operation(admin, providerId, { version: 3, reason: 'resume' }, false)).rejects.toThrow('REVIEW_REQUIRED');
});

it('does not reactivate an expert missing the approved required certificate', async () => {
  await runner.manager.update(ExpertProfile, { userId }, { specialtyTier: 'PHYSIOTHERAPY' });
  const { id, providerId } = await ready([physio]);
  await approve(id, [physio]);
  await providers.operation(admin, providerId, { version: 2, reason: 'hold' }, true);
  await runner.manager.update(Document, { applicationId: id, specialtyId: physio }, { status: 'PENDING' });
  await expect(providers.operation(admin, providerId, { version: 3, reason: 'resume' }, false)).rejects.toThrow('REVIEW_REQUIRED');
});

it('preserves approval and reactivation without tier mapping for PROVIDER accounts', async () => {
  await runner.manager.delete(ExpertProfile, { userId });
  await runner.manager.update(User, userId, { role: Role.Provider });
  const { id, providerId } = await ready([legacy]);
  await approve(id, [legacy]);
  await providers.operation(admin, providerId, { version: 2, reason: 'hold' }, true);
  await providers.operation(admin, providerId, { version: 3, reason: 'resume' }, false);
  expect((await providers.detail(providerId)).eligible).toBe(true);
});
