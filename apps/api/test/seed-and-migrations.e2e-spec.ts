import { randomUUID } from 'node:crypto';
import { readdir } from 'node:fs/promises';
import { DataSource, type MigrationInterface, type QueryRunner } from 'typeorm';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ExpertDiscoveryFields1797700000001 } from '../src/database/migrations/1797700000001-ExpertDiscoveryFields.js';
import { ExpertClinicDistrict1797700000002 } from '../src/database/migrations/1797700000002-ExpertClinicDistrict.js';
import { User } from '../src/modules/auth/entities/user.entity.js';
import { ScheduleOnlySlotProvider } from '../src/modules/experts/availability-slot.provider.js';
import { ExpertsService } from '../src/modules/experts/experts.service.js';
import { Application } from '../src/modules/providers/entities/provider-applications.entity.js';
import { Document } from '../src/modules/providers/entities/provider-documents.entity.js';
import { Provider } from '../src/modules/providers/entities/providers.entity.js';
import { Specialty } from '../src/modules/providers/entities/specialties.entity.js';
import { ExpertServicePackageEntity } from '../src/modules/services/entities/expert-service-package.entity.js';
import { ExpertAvailability } from '../src/modules/users/entities/expert-availability.entity.js';
import { ExpertProfile } from '../src/modules/users/entities/expert-profile.entity.js';

const db = new DataSource({
  type: 'postgres',
  host: process.env.PGHOST,
  port: Number(process.env.PGPORT ?? 5432),
  username: process.env.PGUSER,
  password: process.env.PGPASSWORD,
  database: process.env.PGDATABASE,
  entities: [
    User,
    ExpertProfile,
    ExpertAvailability,
    ExpertServicePackageEntity,
    Provider,
    Application,
    Specialty,
    Document,
  ],
  installExtensions: false,
  synchronize: false,
});

let runner: QueryRunner;
let schema: string;

beforeAll(async () => {
  if (!process.env.PGHOST) {
    throw new Error('Use pg_virtualenv or a disposable PGHOST');
  }
  await db.initialize();
  runner = db.createQueryRunner();
  schema = `"test_${randomUUID()}"`;
  await runner.startTransaction();
  await runner.query(`CREATE SCHEMA ${schema}; SET LOCAL search_path TO ${schema}`);
  const migrations = await readdir(
    new URL('../src/database/migrations/', import.meta.url),
  );
  for (const file of migrations.filter((name) => name.endsWith('.ts')).sort()) {
    const mod = await import(
      `../src/database/migrations/${file.slice(0, -3)}.ts`
    );
    const Migration = Object.values(mod)[0] as new () => MigrationInterface;
    await new Migration().up(runner);
  }
});

afterAll(async () => {
  if (runner?.isTransactionActive) await runner.rollbackTransaction();
  await runner?.release();
  if (db.isInitialized) await db.destroy();
});

it('runs down() and up() cleanly for ExpertDiscoveryFields and ExpertClinicDistrict migrations', async () => {
  const clinicMig = new ExpertClinicDistrict1797700000002();
  const discoveryMig = new ExpertDiscoveryFields1797700000001();

  await clinicMig.down(runner);
  await discoveryMig.down(runner);

  const afterDown: Array<{ column_name: string }> = await runner.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND table_name = 'expert_profiles'
       AND column_name IN ('base_lat', 'base_lng', 'clinic_district', 'free_travel_radius_km')`,
  );
  expect(afterDown).toHaveLength(0);

  await discoveryMig.up(runner);
  await clinicMig.up(runner);

  const afterUp: Array<{ column_name: string }> = await runner.query(
    `SELECT column_name FROM information_schema.columns
     WHERE table_schema = current_schema()
       AND table_name = 'expert_profiles'
       AND column_name IN ('base_lat', 'base_lng', 'clinic_district', 'free_travel_radius_km')`,
  );
  expect(afterUp).toHaveLength(4);
});

it('seeds 6 Da Nang experts idempotently with valid provider approval links visible via ExpertsService', async () => {
  const { seedExperts } = await import('../src/database/seed-experts.js');
  const m = runner.manager;
  const scoped = Object.create(db, {
    transaction: { value: m.transaction.bind(m) },
    getRepository: { value: m.getRepository.bind(m) },
  }) as DataSource;

  await seedExperts(scoped);
  await seedExperts(scoped);

  const [{ count: expertCount }] = (await runner.query(
    `SELECT count(*)::int AS count FROM users WHERE email LIKE 'seed.%@physiogo.local'`,
  )) as Array<{ count: number }>;
  expect(expertCount).toBe(6);

  const [{ count: pkgCount }] = (await runner.query(
    `SELECT count(*)::int AS count FROM expert_service_packages p
     JOIN users u ON u.id = p.user_id WHERE u.email LIKE 'seed.%@physiogo.local'`,
  )) as Array<{ count: number }>;
  expect(pkgCount).toBe(10);

  const expertsService = new ExpertsService(
    m.getRepository(ExpertProfile),
    m.getRepository(Document),
    m.getRepository(ExpertAvailability),
    m.getRepository(ExpertServicePackageEntity),
    m.getRepository(User),
    new ScheduleOnlySlotProvider(),
  );

  const homeRes = await expertsService.searchExperts({
    serviceMode: 'HOME',
    lat: 16.0604,
    lng: 108.2216,
    limit: 50,
  });
  const clinicRes = await expertsService.searchExperts({
    serviceMode: 'CLINIC',
    limit: 50,
  });

  expect(homeRes.total).toBe(5);
  expect(clinicRes.total).toBe(4);

  const uniqueIds = new Set([
    ...homeRes.items.map((i) => i.id),
    ...clinicRes.items.map((i) => i.id),
  ]);
  expect(uniqueIds.size).toBe(6);

  for (const id of uniqueIds) {
    const detail = await expertsService.getExpertDetail(id);
    expect(detail.verifiedBadge).toBe(true);
    if (detail.acceptsClinic) {
      expect(detail.clinicDistrict).toBeTruthy();
    }
  }
});
