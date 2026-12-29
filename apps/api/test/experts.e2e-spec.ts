import { randomUUID } from 'node:crypto';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { readdir } from 'node:fs/promises';
import request from 'supertest';
import { DataSource, type MigrationInterface, type QueryRunner } from 'typeorm';
import { afterAll, afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import {
  Role,
  User,
  UserStatus,
} from '../src/modules/auth/entities/user.entity.js';
import { ProvidersService } from '../src/modules/providers/providers.service.js';
import { ReviewService } from '../src/modules/providers/review.service.js';
import { Provider } from '../src/modules/providers/entities/providers.entity.js';
import { Application } from '../src/modules/providers/entities/provider-applications.entity.js';
import { Specialty } from '../src/modules/providers/entities/specialties.entity.js';
import { Document } from '../src/modules/providers/entities/provider-documents.entity.js';
import { ReviewEvent } from '../src/modules/providers/entities/provider-review-histories.entity.js';
import { ReviewNotice } from '../src/modules/providers/entities/provider-notifications.entity.js';
import { AuditLog } from '../src/modules/users/entities/audit-log.entity.js';
import { UserDevice } from '../src/modules/users/entities/user-device.entity.js';
import { UsersService } from '../src/modules/users/users.service.js';
import { DocumentStorage } from '../src/modules/providers/document-storage.js';
import { ExpertProfile } from '../src/modules/users/entities/expert-profile.entity.js';
import { ExpertCredential } from '../src/modules/users/entities/expert-credential.entity.js';
import { ExpertAvailability } from '../src/modules/users/entities/expert-availability.entity.js';
import { ExpertServicePackageEntity } from '../src/modules/services/entities/expert-service-package.entity.js';
import { ScheduleOnlySlotProvider } from '../src/modules/experts/availability-slot.provider.js';
import { ExpertsController } from '../src/modules/experts/experts.controller.js';
import { ExpertsService } from '../src/modules/experts/experts.service.js';
import { PlacesService } from '../src/modules/experts/places.service.js';
import { ServicesService } from '../src/modules/services/services.service.js';

// pg_virtualenv npm run test:e2e -- experts. No application database configuration.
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
    ExpertCredential,
    ExpertAvailability,
    ExpertServicePackageEntity,
    Provider,
    Application,
    Specialty,
    Document,
    ReviewEvent,
    ReviewNotice,
    AuditLog,
    UserDevice,
  ],
  installExtensions: false,
  synchronize: false,
});
let runner: QueryRunner;
let service: ExpertsService;
const ids = Array.from({ length: 5 }, () => randomUUID()).sort();
const oldPackage = randomUUID();
const certificate = randomUUID();
const coords = { lat: 16, lng: 108 };

beforeAll(async () => {
  if (!process.env.PGHOST)
    throw new Error('Use pg_virtualenv or a disposable PGHOST');
  await db.initialize();
  runner = db.createQueryRunner();
  await runner.startTransaction();
  const schema = `"test_${randomUUID()}"`;
  await runner.query(
    `CREATE SCHEMA ${schema}; SET LOCAL search_path TO ${schema}`,
  );
  const migrations = await readdir(
    new URL('../src/database/migrations/', import.meta.url),
  );
  // Discover the migration registry at runtime, including future migrations.
  for (const file of migrations.filter((name) => name.endsWith('.ts')).sort()) {
    const mod = await import(
      `../src/database/migrations/${file.slice(0, -3)}.ts`
    );
    const Migration = Object.values(mod)[0] as new () => MigrationInterface;
    await new Migration().up(runner);
  }
  const m = runner.manager;
  service = new ExpertsService(
    m.getRepository(ExpertProfile),
    m.getRepository(Document),
    m.getRepository(ExpertAvailability),
    m.getRepository(ExpertServicePackageEntity),
    m.getRepository(User),
    new ScheduleOnlySlotProvider(),
  );
  for (const [i, id] of ids.entries()) {
    await m.insert(User, {
      id,
      email: `${i}@example.org`,
      role: Role.Expert,
      gender: 'MALE',
      fullName: `BS 100%_test ${i}`,
      district: 'Hải Châu',
    });
    await m.insert(ExpertProfile, {
      id,
      userId: id,
      verificationStatus: 'APPROVED',
      specialtyTier: 'STRETCHING',
      idCardNumber: '123456789',
      idCardFrontKey: 'front',
      idCardBackKey: 'back',
      serviceMode: 'BOTH',
      acceptsHome: true,
      acceptsClinic: true,
      maxRadiusKm: 10,
      ratingAvg: String(i === 1 ? 5 : 4),
      baseLat: i === 2 ? null : 16 + [0.04, 0, 0, 0.0902, 0][i],
      baseLng: i === 2 ? null : 108,
    });
    if (i !== 4)
      await m.insert(ExpertServicePackageEntity, {
        userId: id,
        name: 'Stretching',
        specialtyTier: 'STRETCHING',
        durationMinutes: 60,
        clinicPriceVnd: 200000 + i * 10000,
        homePriceVnd: 300000 + i * 10000,
        isActive: true,
      });
  }
  for (const userId of [ids[0], ids[4]]) {
    await m.insert(ExpertServicePackageEntity, {
      id: userId === ids[0] ? oldPackage : randomUUID(),
      userId,
      name: 'Former tier',
      specialtyTier: 'PHYSIOTHERAPY',
      durationMinutes: 60,
      clinicPriceVnd: 10000,
      homePriceVnd: 10000,
      isActive: true,
    });
  }
  await m.insert(ExpertCredential, {
    expertProfileId: ids[0],
    title: 'Self-reported, no evidence',
  });
  await runner.query(
    `INSERT INTO providers(id,"userId","displayName",type,operation,version)
     SELECT user_id,user_id,'A','INDIVIDUAL','ACTIVE',1 FROM expert_profiles`,
  );
  await runner.query(
    `INSERT INTO provider_applications(id,"providerId",status,version,requested,approved,required)
    SELECT p.id,p.id,'APPROVED',1,ARRAY[s.id],ARRAY[s.id],'{}'
    FROM providers p CROSS JOIN specialties s WHERE s.name='Giãn cơ thể thao'`,
  );
  await runner.query(
    `INSERT INTO provider_documents("applicationId",kind,status,mime,content)
     SELECT id,kind,'APPROVED','image/png','x' FROM provider_applications
     CROSS JOIN (VALUES ('IDENTITY_FRONT'), ('IDENTITY_BACK')) AS docs(kind)`,
  );
  await runner.query(
    `INSERT INTO provider_documents(id,"applicationId",kind,status,mime,content,"specialtyId","expiresAt")
    SELECT CASE WHEN name='Giãn cơ thể thao' AND state='valid' THEN $2::uuid ELSE gen_random_uuid() END,
    $1,'CERTIFICATE',CASE state WHEN 'pending' THEN 'PENDING' WHEN 'expired' THEN 'REPLACED' ELSE 'APPROVED' END,'image/png','x',id,
    CASE WHEN state='expired' THEN now()-interval '1 day' END FROM specialties CROSS JOIN (VALUES ('valid'), ('pending'), ('expired')) AS states(state)`,
    [ids[0], certificate],
  );
});

beforeEach(async () => {
  await runner.startTransaction();
});
afterEach(async () => {
  await runner.rollbackTransaction();
});

afterAll(async () => {
  if (runner?.isTransactionActive) await runner.rollbackTransaction();
  await runner?.release();
  if (db.isInitialized) await db.destroy();
});

async function unlink(userId: string) {
  await runner.query(`DELETE FROM provider_documents WHERE "applicationId"=$1`, [userId]);
  await runner.query(`DELETE FROM provider_applications WHERE id=$1`, [userId]);
  await runner.query(`DELETE FROM providers WHERE id=$1`, [userId]);
}

it.each(['expired', 'wrong tier', 'unlinked', 'suspended', 'missing certificate', 'not approved'] as const)(
  'blocks %s profiles on every discovery path', async (reason) => {
    const id = ids[0];
    const m = runner.manager;
    const pkg = await m.findOneByOrFail(ExpertServicePackageEntity, {userId:id, specialtyTier:'STRETCHING'});
    if (reason === 'expired') {
      await runner.query(`UPDATE provider_documents SET "expiresAt"=now() WHERE id=$1`,[certificate]);
    } else if (reason === 'wrong tier') {
      await runner.query(`UPDATE provider_applications SET approved=ARRAY[(SELECT id FROM specialties WHERE name='Vật lý trị liệu')], requested=ARRAY[(SELECT id FROM specialties WHERE name='Vật lý trị liệu')] WHERE id=$1`,[id]);
    } else if (reason === 'unlinked') {
      await unlink(id);
    } else if (reason === 'suspended') {
      await m.update(Provider,id,{operation:'SUSPENDED'});
    } else if (reason === 'missing certificate') {
      await m.update(Specialty,{name:'Giãn cơ thể thao'},{requiresCertificate:true});
      await m.update(Document,certificate,{status:'REPLACED'});
    } else {
      await m.update(Application,id,{status:'NEEDS_UPDATE'});
    }
    for (const serviceMode of ['HOME','CLINIC'] as const) {
      const result = await service.searchExperts({serviceMode,...coords,q:'test 0'});
      expect.soft(result.total).toBe(0);
      expect.soft(result.items.map(i=>i.id)).not.toContain(id);
      await expect.soft(service.getAvailabilitySlots(id,{serviceMode, packageId:pkg.id,date:'2099-04-10'})).rejects.toMatchObject({status:404});
    }
    await expect.soft(service.getExpertDetail(id)).rejects.toMatchObject({status:404});
    await expect.soft(service.getExpertReviews(id,{page:1,limit:10})).rejects.toMatchObject({status:404});
    const catalog = new ServicesService(m.getRepository(ExpertServicePackageEntity),m.getRepository(ExpertProfile));
    await expect.soft(catalog.createPackage(id,Role.Expert,{name:'New package',durationMinutes:60,homePriceVnd:123000})).rejects.toMatchObject({status:403});
  },
);

it('does not infer clinic district from a home origin', async () => {
  const id = ids[0];
  await runner.manager.update(ExpertProfile,id,{district:'Quận Hải Châu, Đà Nẵng',clinicAddress:'Sơn Trà'});
  const result = await service.searchExperts({serviceMode:'CLINIC', district:'Quận Hải Châu, Đà Nẵng'});
  expect(result.items.map(i=>i.id)).not.toContain(id);
});

it('persists an independent clinic district through availability and searches by mode', async () => {
  const m = runner.manager;
  const scoped = Object.create(db,{transaction:{value:m.transaction.bind(m)},getRepository:{value:m.getRepository.bind(m)}}) as DataSource;
  const reviews = new ReviewService(scoped,new ProvidersService(scoped),new DocumentStorage(new ConfigService({NODE_ENV:'test'})));
  const users = new UsersService(scoped,m.getRepository(UserDevice),m.getRepository(User),m.getRepository(ExpertProfile),m.getRepository(ExpertCredential),reviews);
  const id = ids[0];
  const district='Quận Hải Châu, Đà Nẵng';
  const clinicDistrict='Quận Sơn Trà, Đà Nẵng';
  const config = {...await users.getAvailability(id,Role.Expert), district, clinicDistrict, clinicAddress:'12 Sơn Trà'};
  const saved = await users.updateAvailability(id,Role.Expert,config);
  expect(saved).toMatchObject({district,clinicDistrict});
  expect(await service.getExpertDetail(id)).toMatchObject({district,clinicDistrict});
  const clinic = await service.searchExperts({serviceMode:'CLINIC',district:clinicDistrict});
  expect(clinic.items).toMatchObject([{id,district:clinicDistrict}]);
  const home = await service.searchExperts({serviceMode:'HOME',district,...coords,q:'test 0'});
  expect(home.items).toMatchObject([{id,district}]);
  expect((await service.searchExperts({serviceMode:'CLINIC',q:'Sơn Trà'})).items.map(i=>i.id)).toEqual([id]);
  expect((await service.searchExperts({serviceMode:'CLINIC',q:'Hải Châu'})).items.map(i=>i.id)).not.toContain(id);
  expect(await users.updateAvailability(id,Role.Expert,{...config,clinicDistrict:null})).toMatchObject({district,clinicDistrict:null});
});

it('transfers only the requested page of matching profiles from PostgreSQL', async () => {
  const resultSizes: number[] = [];
  const query = runner.query.bind(runner);
  runner.query = async function (...args: Parameters<QueryRunner['query']>) {
    const result = await query(...args);
    if (result.records?.[0]?.displayName)
      resultSizes.push(result.records.length);
    return result;
  };
  try {
    await service.searchExperts({
      serviceMode: 'CLINIC',
      minPrice: 200000,
      limit: 1,
    });
    await service.searchExperts({
      serviceMode: 'HOME',
      ...coords,
      minPrice: 200000,
      limit: 1,
    });
    expect(resultSizes).toEqual([1, 1]);
  } finally {
    runner.query = query;
  }
});

it('shows only current approved certificates for approved specialties, never self-reported titles', async () => {
  expect((await service.getExpertDetail(ids[0])).credentials).toEqual([
    { id: certificate, title: 'Giãn cơ thể thao', verified: true },
  ]);
  expect((await service.getExpertDetail(ids[1])).credentials).toEqual([]);
});
it('excludes stale packages from both detail tabs', async () => {
  const detail = await service.getExpertDetail(ids[0]);
  expect(detail.homePackages.map((p) => p.priceVnd)).toEqual([300000]);
  expect(detail.clinicPackages.map((p) => p.priceVnd)).toEqual([200000]);
});
it('rejects an old-tier package even by explicit slot lookup', async () => {
  await expect(
    service.getAvailabilitySlots(ids[0], {
      serviceMode: 'HOME',
      date: '2099-04-10',
      packageId: oldPackage,
    }),
  ).rejects.toMatchObject({ response: { code: 'PACKAGE_NOT_FOUND' } });
});
it('filters obsolete packages before minimum price, total and pagination', async () => {
  const page = await service.searchExperts({
    serviceMode: 'CLINIC',
    sortBy: 'PRICE_ASC',
    limit: 1,
    page: 1,
  });
  expect(page.total).toBe(4);
  expect(page.items.map((p) => p.minPriceVnd)).toEqual([200000]);
  expect(
    (await service.searchExperts({ serviceMode: 'CLINIC', maxPrice: 50000 }))
      .total,
  ).toBe(0);
});
it('applies raw radius before paging and reports total past last page', async () => {
  const query = { ...coords, serviceMode: 'HOME' as const, limit: 1 };
  const first = await service.searchExperts({ ...query, page: 1 });
  expect(first.total).toBe(2);
  expect(first.items.map((i) => i.id)).toEqual([ids[1]]);
  const second = await service.searchExperts({ ...query, page: 2 });
  expect(
    second.items.map((i) => [
      i.id,
      i.minPriceVnd,
      i.distanceKm,
      i.estimatedTravelFeeVnd,
    ]),
  ).toEqual([[ids[0], 300000, 4.4, 21000]]);
  expect(await service.searchExperts({ ...query, page: 3 })).toMatchObject({
    total: 2,
    items: [],
  });
});
it('sorts null distances last, uses stable rating ties and filtered prices', async () => {
  await runner.query('UPDATE expert_profiles SET clinic_district = $1', [
    'Hải Châu',
  ]);
  const query = {
    serviceMode: 'CLINIC' as const,
    minPrice: 200000,
    specialtyTier: 'STRETCHING' as const,
    gender: 'MALE' as const,
    district: 'Hải Châu',
    q: '100%_test',
  };
  expect(
    (
      await service.searchExperts({ ...query, ...coords, sortBy: 'DISTANCE' })
    ).items.map((i) => i.id),
  ).toEqual([ids[1], ids[0], ids[3], ids[2]]);
  expect(
    (await service.searchExperts({ ...query, sortBy: 'DISTANCE' })).items.map(
      (i) => i.id,
    ),
  ).toEqual([ids[1], ids[0], ids[2], ids[3]]);
  expect(
    (
      await service.searchExperts({
        ...query,
        sortBy: 'PRICE_DESC',
        limit: 2,
        page: 2,
      })
    ).items.map((i) => i.id),
  ).toEqual([ids[1], ids[0]]);
});

it('keeps the exact radius, excludes 1m beyond, and computes identical detail and search fees', async () => {
  await runner.query(
    `UPDATE expert_profiles SET base_lat=degrees((CASE WHEN id=$1 THEN 10 ELSE 10.001 END)::float8 / 6371), base_lng=0`,
    [ids[0]],
  );
  const query = { serviceMode: 'HOME' as const, lat: 0, lng: 0 };
  const result = await service.searchExperts(query);
  expect(result.items.map((row) => row.id)).toEqual([ids[0]]);
  const detail = await service.getExpertDetail(ids[0], query);
  expect(detail.withinServiceRadius).toBe(true);
  expect(result.items[0].estimatedTravelFeeVnd).toBe(
    detail.estimatedTravelFeeVnd,
  );
  await runner.query(
    'UPDATE expert_profiles SET base_lat=16.0604, base_lng=108.2216',
  );
  const edge = { ...query, lat: 16.15069, lng: 108.2216 };
  expect((await service.searchExperts(edge)).total).toBe(0);
  expect(await service.getExpertDetail(ids[0], edge)).toMatchObject({
    distanceKm: 10,
    withinServiceRadius: false,
  });
});

it('breaks null-distance ties by id and falls back to rating only without coordinates', async () => {
  await runner.query('UPDATE expert_profiles SET base_lat=NULL, base_lng=NULL');
  const query = { serviceMode: 'CLINIC' as const, sortBy: 'DISTANCE' as const };
  expect(
    (await service.searchExperts({ ...query, ...coords })).items.map(
      (i) => i.id,
    ),
  ).toEqual(ids.slice(0, 4));
  expect((await service.searchExperts(query)).items.map((i) => i.id)).toEqual([
    ids[1],
    ids[0],
    ids[2],
    ids[3],
  ]);
});

it('links an active EXPERT through admin review, invalidates approval on KYC edit even while suspended', async () => {
  const m = runner.manager;
  // Use nested PostgreSQL transactions on the isolated migration connection.
  const scoped = Object.create(db, {
    transaction: { value: m.transaction.bind(m) },
  }) as DataSource;
  const providers = new ProvidersService(scoped);
  const reviews = new ReviewService(
    scoped,
    providers,
    new DocumentStorage(new ConfigService({ NODE_ENV: 'test' })),
  );
  const admin = randomUUID();
  await m.insert(User, {
    id: admin,
    email: 'admin@example.org',
    role: Role.Admin,
  });
  const userId = ids[1];
  await unlink(userId);
  await m.update(ExpertProfile, userId, { verificationStatus: 'PENDING' });
  const specialty = await m.findOneByOrFail(Specialty, {
    name: 'Giãn cơ thể thao',
  });
  const input = {
    userId,
    type: 'INDIVIDUAL',
    displayName: 'Expert',
    specialtyIds: [specialty.id],
  };
  await expect(
    providers.create(admin, { ...input, userId: admin }),
  ).rejects.toThrow('ACTIVE_PROVIDER_ACCOUNT_REQUIRED');
  const unlinked = randomUUID();
  await m.insert(User, {
    id: unlinked,
    email: 'unlinked@example.org',
    role: Role.Expert,
  });
  await expect(
    providers.create(admin, { ...input, userId: unlinked }),
  ).rejects.toThrow('ACTIVE_PROVIDER_ACCOUNT_REQUIRED');
  await m.update(User, userId, { status: UserStatus.Banned });
  await expect(providers.create(admin, input)).rejects.toThrow(
    'ACTIVE_PROVIDER_ACCOUNT_REQUIRED',
  );
  await m.update(User, userId, { status: UserStatus.Active });
  const { provider, application } = await providers.create(admin, input);
  await m.update(Application, application.id, {
    status: 'IN_REVIEW',
    reviewerId: admin,
  });
  await expect(service.getExpertDetail(userId)).rejects.toMatchObject({
    status: 404,
  });
  for (const kind of ['IDENTITY_FRONT', 'IDENTITY_BACK', 'CERTIFICATE']) {
    await m.insert(Document, {
      applicationId: application.id,
      kind,
      status: 'APPROVED',
      mime: 'application/pdf',
      content: Buffer.from('file'),
      specialtyId: kind === 'CERTIFICATE' ? specialty.id : null,
    });
  }
  await reviews.run(admin, application.id, {
    action: 'APPROVED',
    data: { version: 1, approvedSpecialtyIds: [specialty.id] },
  });
  expect(
    (await service.getExpertDetail(userId)).credentials.map((c) => c.title),
  ).toEqual([specialty.name]);
  await providers.operation(
    admin,
    provider.id,
    { version: 2, reason: 'pause' },
    true,
  );
  const users = new UsersService(
    scoped,
    m.getRepository(UserDevice),
    m.getRepository(User),
    m.getRepository(ExpertProfile),
    m.getRepository(ExpertCredential),
    reviews,
  );
  await users.completeProfile(userId, Role.Expert, {
    fullName: 'Expert',
    phone: '0900000000',
    gender: 'MALE',
    expertProfile: {
      specialtyTier: 'PHYSIOTHERAPY',
      serviceMode: 'BOTH',
      yearsOfExperience: 3,
      idCardFrontKey: 'new-front',
      idCardBackKey: 'back',
      idCardNumber: '123456789',
      credentials: [{ title: 'New' }],
    },
  });
  expect(
    (await m.findOneByOrFail(Application, { id: application.id })).status,
  ).toBe('NEEDS_UPDATE');
  await expect(
    providers.operation(
      admin,
      provider.id,
      { version: 3, reason: 'resume' },
      false,
    ),
  ).rejects.toThrow('REVIEW_REQUIRED');
  expect(
    await m.countBy(Document, {
      applicationId: application.id,
      status: 'APPROVED',
    }),
  ).toBe(0);
  await expect(service.getExpertDetail(userId)).rejects.toMatchObject({
    status: 404,
  });
  expect(
    (await m.findOneByOrFail(ExpertServicePackageEntity, { userId })).isActive,
  ).toBe(false);
});

it('handles the 50 km bounding-box edge accurately and excludes 50.001 km', async () => {
  await runner.query(
    `UPDATE expert_profiles
     SET max_radius_km = 50,
         base_lat = degrees((CASE WHEN id = $1 THEN 50 WHEN id = $2 THEN 50.001 ELSE 60 END)::float8 / 6371),
         base_lng = 0`,
    [ids[0], ids[1]],
  );
  const res = await service.searchExperts({
    serviceMode: 'HOME',
    lat: 0,
    lng: 0,
  });
  expect(res.items.map((row) => row.id)).toEqual([ids[0]]);
  expect(res.total).toBe(1);
});

it('includes expired SUSPENDED users and excludes active SUSPENDED users', async () => {
  const id = ids[0];
  await runner.query(
    `UPDATE users SET status = 'SUSPENDED', "suspendedUntil" = now() - interval '1 minute' WHERE id = $1`,
    [id],
  );
  const expiredRes = await service.searchExperts({
    serviceMode: 'CLINIC',
    q: 'test 0',
  });
  expect(expiredRes.items.map((i) => i.id)).toEqual([id]);
  expect((await service.getExpertDetail(id)).id).toBe(id);

  await runner.query(
    `UPDATE users SET status = 'SUSPENDED', "suspendedUntil" = now() + interval '1 hour' WHERE id = $1`,
    [id],
  );
  const activeSuspendedRes = await service.searchExperts({
    serviceMode: 'CLINIC',
    q: 'test 0',
  });
  expect(activeSuspendedRes.items.map((i) => i.id)).not.toContain(id);
  await expect(service.getExpertDetail(id)).rejects.toMatchObject({
    status: 404,
  });
});

it('serves public /api/v1/experts HTTP endpoints over the live PostgreSQL transaction', async () => {
  const moduleRef = await Test.createTestingModule({
    controllers: [ExpertsController],
    providers: [
      { provide: ExpertsService, useValue: service },
      {
        provide: PlacesService,
        useValue: { autocomplete: vi.fn(), details: vi.fn() },
      },
    ],
  }).compile();
  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.init();

  try {
    const pkg = await runner.manager.findOneByOrFail(
      ExpertServicePackageEntity,
      { userId: ids[0], specialtyTier: 'STRETCHING' },
    );

    const searchRes = await request(app.getHttpServer())
      .get('/api/v1/experts?serviceMode=HOME&lat=16&lng=108')
      .expect(200);
    expect(searchRes.body.total).toBe(2);
    expect(searchRes.body.items).toHaveLength(2);

    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/experts/${ids[0]}?lat=16&lng=108`)
      .expect(200);
    expect(detailRes.body.id).toBe(ids[0]);
    expect(detailRes.body.credentials).toEqual([
      { id: certificate, title: 'Giãn cơ thể thao', verified: true },
    ]);

    const slotsRes = await request(app.getHttpServer())
      .get(
        `/api/v1/experts/${ids[0]}/availability-slots?date=2099-04-10&serviceMode=HOME&packageId=${pkg.id}`,
      )
      .expect(200);
    expect(slotsRes.body.slotSource).toBe('SCHEDULE_ONLY');
    expect(slotsRes.body.slots.length).toBeGreaterThan(0);

    const reviewsRes = await request(app.getHttpServer())
      .get(`/api/v1/experts/${ids[0]}/reviews?page=1&limit=5`)
      .expect(200);
    expect(reviewsRes.body).toEqual({
      items: [],
      total: 0,
      page: 1,
      limit: 5,
    });

    await request(app.getHttpServer())
      .get('/api/v1/experts?serviceMode=HOME')
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/v1/experts/${randomUUID()}`)
      .expect(404);
  } finally {
    await app.close();
  }
});
