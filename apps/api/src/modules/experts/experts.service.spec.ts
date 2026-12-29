import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it, vi } from 'vitest';
import type { Repository } from 'typeorm';
import { User } from '../auth/entities/user.entity.js';
import { ExpertServicePackageEntity } from '../services/entities/expert-service-package.entity.js';
import type { UploadsService } from '../uploads/uploads.service.js';
import { ExpertAvailability } from '../users/entities/expert-availability.entity.js';
import type { Document } from '../providers/entities/provider-documents.entity.js';
import { ExpertProfile } from '../users/entities/expert-profile.entity.js';
import {
  ScheduleOnlySlotProvider,
  getDayOfWeekForDateStr,
  isValidCalendarDateStr,
} from './availability-slot.provider.js';
import {
  AvailabilitySlotsQueryDto,
  SearchExpertsQueryDto,
} from './dto/search-experts.dto.js';
import { ExpertsService } from './experts.service.js';
import { haversineDistanceKm } from './geo.util.js';

function createQueryBuilderMock(
  rawRows: unknown[] = [],
  singleUser: unknown = null,
) {
  const qb: Record<string, ReturnType<typeof vi.fn>> = {
    innerJoin: vi.fn(),
    where: vi.fn(),
    andWhere: vi.fn(),
    select: vi.fn(),
    groupBy: vi.fn(),
    addGroupBy: vi.fn(),
    setParameters: vi.fn(),
    orderBy: vi.fn(),
    addOrderBy: vi.fn(),
    limit: vi.fn(),
    offset: vi.fn(),
    getRawMany: vi.fn().mockResolvedValue(rawRows),
    getOne: vi.fn().mockResolvedValue(singleUser),
  };
  for (const key of [
    'innerJoin',
    'where',
    'andWhere',
    'select',
    'groupBy',
    'addGroupBy',
    'setParameters',
    'orderBy',
    'addOrderBy',
    'limit',
    'offset',
  ]) {
    qb[key].mockReturnValue(qb);
  }
  return qb;
}

describe('ScheduleOnlySlotProvider', () => {
  it('generates 30-minute stepped slots and hides past slots for today in VN timezone', async () => {
    const provider = new ScheduleOnlySlotProvider();
    // 2026-12-28 03:00 UTC === 10:00 Asia/Ho_Chi_Minh
    const result = await provider.generateSlots({
      expertProfileId: 'exp-1',
      date: '2026-12-28',
      serviceMode: 'HOME',
      durationMinutes: 60,
      bufferMinutes: 45,
      schedule: {
        dayOfWeek: 1,
        enabled: true,
        startTime: '09:00',
        endTime: '12:00',
        serviceMode: 'BOTH',
      },
      now: new Date('2026-12-28T03:00:00.000Z'),
    });

    expect(result.slotSource).toBe('SCHEDULE_ONLY');
    expect(result.slots.map((s) => s.startTime)).toEqual([
      '09:00',
      '09:30',
      '10:00',
      '10:30',
      '11:00',
    ]);
    // 09:00, 09:30, 10:00 are < 10:30 (now + 30m lead time)
    expect(
      result.slots.filter((s) => !s.available).map((s) => s.startTime),
    ).toEqual(['09:00', '09:30', '10:00']);
    expect(
      result.slots.filter((s) => s.available).map((s) => s.startTime),
    ).toEqual(['10:30', '11:00']);
  });

  it('returns empty list when day is disabled or mode does not match', async () => {
    const provider = new ScheduleOnlySlotProvider();
    const res = await provider.generateSlots({
      expertProfileId: 'exp-1',
      date: '2026-12-28',
      serviceMode: 'HOME',
      durationMinutes: 60,
      bufferMinutes: 45,
      schedule: {
        dayOfWeek: 1,
        enabled: true,
        startTime: '09:00',
        endTime: '12:00',
        serviceMode: 'CLINIC',
      },
    });
    expect(res.slots).toEqual([]);
  });

  it('returns empty list when schedule is null or startTime >= endTime', async () => {
    const provider = new ScheduleOnlySlotProvider();
    const nullRes = await provider.generateSlots({
      expertProfileId: 'exp-1',
      date: '2026-12-28',
      serviceMode: 'HOME',
      durationMinutes: 60,
      bufferMinutes: 45,
      schedule: null,
    });
    expect(nullRes).toEqual({ slotSource: 'SCHEDULE_ONLY', slots: [] });

    const invertedRes = await provider.generateSlots({
      expertProfileId: 'exp-1',
      date: '2026-12-28',
      serviceMode: 'HOME',
      durationMinutes: 60,
      bufferMinutes: 45,
      schedule: {
        dayOfWeek: 1,
        enabled: true,
        startTime: '17:00',
        endTime: '09:00',
        serviceMode: 'BOTH',
      },
    });
    expect(invertedRes).toEqual({ slotSource: 'SCHEDULE_ONLY', slots: [] });
  });

  it('generates slots when schedule matches HOME serviceMode and resolves VN/UTC calendar weekdays', async () => {
    const provider = new ScheduleOnlySlotProvider();
    const res = await provider.generateSlots({
      expertProfileId: 'exp-1',
      date: '2099-12-28',
      serviceMode: 'HOME',
      durationMinutes: 60,
      bufferMinutes: 45,
      schedule: {
        dayOfWeek: 1,
        enabled: true,
        startTime: '08:00',
        endTime: '10:00',
        serviceMode: 'HOME',
      },
    });
    expect(res.slots.map((s) => s.startTime)).toEqual([
      '08:00',
      '08:30',
      '09:00',
    ]);
    expect(res.slots.every((s) => s.available)).toBe(true);

    expect(getDayOfWeekForDateStr('2026-12-27')).toBe(0); // Sunday
    expect(getDayOfWeekForDateStr('2026-12-28')).toBe(1); // Monday
    expect(getDayOfWeekForDateStr('2028-02-29')).toBe(2); // Leap day Tuesday
    expect(getDayOfWeekForDateStr('2027-01-01')).toBe(5); // New Year Friday
  });
});

describe('ExpertsService', () => {
  function setup(options?: {
    rawRows?: unknown[];
    profile?: Partial<ExpertProfile> | null;
    user?: Partial<User> | null;
    credentials?: { id: string; title: string }[];
    packages?: Partial<ExpertServicePackageEntity>[];
    availabilities?: Partial<ExpertAvailability>[];
    availabilityCount?: number;
    singlePackage?: Partial<ExpertServicePackageEntity> | null;
    singleAvailability?: Partial<ExpertAvailability> | null;
    uploadsService?: Partial<UploadsService>;
  }) {
    const searchQb = createQueryBuilderMock(options?.rawRows ?? []);
    const userQb = createQueryBuilderMock([], options?.user ?? null);

    const expertProfileRepo = {
      createQueryBuilder: vi.fn().mockReturnValue(searchQb),
      findOne: vi.fn().mockResolvedValue(options?.profile ?? null),
      manager: {
        query: vi.fn().mockResolvedValue([{ ok: 1 }]),
      },
    } as unknown as Repository<ExpertProfile>;

    const documentRepo = {
      createQueryBuilder: vi
        .fn()
        .mockReturnValue(createQueryBuilderMock(options?.credentials)),
    } as unknown as Repository<Document>;

    const availabilityRepo = {
      find: vi.fn().mockResolvedValue(options?.availabilities ?? []),
      findOne: vi.fn().mockResolvedValue(options?.singleAvailability ?? null),
      count: vi
        .fn()
        .mockResolvedValue(
          options?.availabilityCount ??
            (options?.singleAvailability
              ? 1
              : (options?.availabilities?.length ?? 0)),
        ),
    } as unknown as Repository<ExpertAvailability>;

    const packageRepo = {
      find: vi.fn().mockResolvedValue(options?.packages ?? []),
      findOne: vi.fn().mockResolvedValue(options?.singlePackage ?? null),
    } as unknown as Repository<ExpertServicePackageEntity>;

    const userRepo = {
      createQueryBuilder: vi.fn().mockReturnValue(userQb),
    } as unknown as Repository<User>;

    const service = new ExpertsService(
      expertProfileRepo,
      documentRepo,
      availabilityRepo,
      packageRepo,
      userRepo,
      new ScheduleOnlySlotProvider(),
      options?.uploadsService as UploadsService | undefined,
    );

    return { service, searchQb, expertProfileRepo, userQb };
  }

  it('rejects HOME search when coordinates are missing', async () => {
    const { service } = setup();
    await expect(
      service.searchExperts({ serviceMode: 'HOME' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects invalid price range where minPrice > maxPrice', async () => {
    const { service } = setup();
    await expect(
      service.searchExperts({
        serviceMode: 'CLINIC',
        minPrice: 500000,
        maxPrice: 200000,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('maps HOME distances to travel fees without exposing PII', async () => {
    const { service } = setup({
      rawRows: [
        {
          id: 'exp-near',
          rawDistanceKm: 0.7,
          total: '2',
          userId: 'u-1',
          displayName: 'BS. Gần',
          avatarUrl: 'https://cdn.example.com/a.jpg',
          gender: 'MALE',
          specialtyTier: 'PHYSIOTHERAPY',
          yearsOfExperience: 6,
          bio: 'Bio near',
          district: 'Hải Châu',
          acceptsHome: true,
          acceptsClinic: true,
          maxRadiusKm: 10,
          freeTravelRadiusKm: 3,
          extraKmFeeVnd: 15000,
          // ~0.7 km from 16.0604, 108.2216
          baseLat: 16.066,
          baseLng: 108.222,
          ratingAvg: '4.9',
          ratingCount: 20,
          minPriceVnd: '350000',
        },
        {
          id: 'exp-mid',
          rawDistanceKm: 4.2,
          total: '2',
          userId: 'u-2',
          displayName: 'KTV. Vừa',
          avatarUrl: null,
          gender: 'FEMALE',
          specialtyTier: 'STRETCHING',
          yearsOfExperience: 4,
          bio: 'Bio mid',
          district: 'Ngũ Hành Sơn',
          acceptsHome: true,
          acceptsClinic: false,
          maxRadiusKm: 10,
          freeTravelRadiusKm: 3,
          extraKmFeeVnd: 15000,
          // ~4.2 km from 16.0604, 108.2216
          baseLat: 16.0289,
          baseLng: 108.2435,
          ratingAvg: '4.8',
          ratingCount: 10,
          minPriceVnd: '260000',
        },
      ],
    });

    const result = await service.searchExperts({
      serviceMode: 'HOME',
      lat: 16.0604,
      lng: 108.2216,
      page: 1,
      limit: 12,
    });

    expect(result.total).toBe(2);
    expect(result.items.map((i) => i.id)).toEqual(['exp-near', 'exp-mid']);
    expect(result.items[0].estimatedTravelFeeVnd).toBe(0);
    expect(result.items[1].estimatedTravelFeeVnd).toBeGreaterThan(0);
    expect(result.items[0].distanceSource).toBe('HAVERSINE');

    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain('idCardNumber');
    expect(serialized).not.toContain('idCardFrontKey');
    expect(serialized).not.toContain('baseAddress');
    expect(serialized).not.toContain('baseLat');
    expect(serialized).not.toContain('userId');
  });

  it('separates homePackages and clinicPackages and hides clinicAddress when acceptsClinic=false', async () => {
    const { service } = setup({
      profile: {
        id: 'exp-1',
        userId: 'u-1',
        specialtyTier: 'STRETCHING',
        yearsOfExperience: 4,
        serviceMode: 'HOME',
        bio: 'Stretching specialist',
        verificationStatus: 'APPROVED',
        acceptsHome: true,
        acceptsClinic: false,
        maxRadiusKm: 10,
        freeTravelRadiusKm: 3,
        extraKmFeeVnd: 12000,
        bufferMinutes: 15,
        baseLat: 16.0715,
        baseLng: 108.2389,
        clinicAddress: 'Secret home address should not leak',
        district: 'Quận Sơn Trà, Đà Nẵng',
        ratingAvg: '4.8',
        ratingCount: 15,
      },
      user: {
        id: 'u-1',
        fullName: 'KTV. Trần Thảo Vy',
        avatarUrl: null,
        gender: 'FEMALE',
        district: 'Quận Sơn Trà, Đà Nẵng',
      },
      credentials: [{ id: 'cred-1', title: 'Chứng chỉ Giãn cơ FST' }],
      packages: [
        {
          id: 'pkg-1',
          name: 'Giãn cơ cổ vai gáy',
          description: 'Mô tả',
          specialtyTier: 'STRETCHING',
          durationMinutes: 60,
          homePriceVnd: 260000,
          clinicPriceVnd: 200000,
        },
      ],
      availabilities: [
        {
          dayOfWeek: 1,
          enabled: true,
          startTime: '08:00',
          endTime: '17:30',
          serviceMode: 'HOME',
        },
      ],
    });

    const detail = await service.getExpertDetail('exp-1');
    expect(detail.clinicAddress).toBeNull();
    expect(detail.homePackages).toHaveLength(1);
    expect(detail.clinicPackages).toHaveLength(0);
    expect(detail.credentials).toEqual([
      { id: 'cred-1', title: 'Chứng chỉ Giãn cơ FST', verified: true },
    ]);
    expect(JSON.stringify(detail)).not.toContain('Secret home address');
  });

  it('returns 404 when expert profile is not approved or missing', async () => {
    const { service } = setup({ profile: null });
    await expect(service.getExpertDetail('missing-id')).rejects.toThrow(
      NotFoundException,
    );
  });

  it('rejects availability slot lookup for past dates', async () => {
    const { service } = setup();
    await expect(
      service.getAvailabilitySlots('exp-1', {
        date: '2020-01-01',
        serviceMode: 'HOME',
        packageId: 'pkg-1',
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects impossible calendar dates such as 2026-02-31', async () => {
    expect(isValidCalendarDateStr('2026-02-31')).toBe(false);
    expect(isValidCalendarDateStr('2026-02-29')).toBe(false);
    expect(isValidCalendarDateStr('2028-02-29')).toBe(true);
    expect(isValidCalendarDateStr('2026-13-01')).toBe(false);

    const { service } = setup();
    try {
      await service.getAvailabilitySlots('exp-1', {
        date: '2026-02-31',
        serviceMode: 'HOME',
        packageId: 'pkg-1',
      });
      expect.fail('Expected BadRequestException');
    } catch (err) {
      expect(err).toBeInstanceOf(BadRequestException);
      const body = (err as BadRequestException).getResponse() as {
        code?: string;
      };
      expect(body.code).toBe('INVALID_DATE');
    }

    // Calendar date validation is handled in ExpertsService so HTTP callers receive code: INVALID_DATE
    const dto = plainToInstance(AvailabilitySlotsQueryDto, {
      date: '2026-02-31',
      serviceMode: 'HOME',
      packageId: '550e8400-e29b-41d4-a716-446655440000',
    });
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('does not coerce empty-string query numbers to 0 in SearchExpertsQueryDto', async () => {
    const dto = plainToInstance(SearchExpertsQueryDto, {
      serviceMode: 'HOME',
      lat: '',
      lng: '',
      minPrice: '',
    });
    expect(dto.lat).toBeUndefined();
    expect(dto.lng).toBeUndefined();
    expect(dto.minPrice).toBeUndefined();
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('rejects array query values instead of coercing empty array to 0 in SearchExpertsQueryDto', async () => {
    const dto = plainToInstance(SearchExpertsQueryDto, {
      serviceMode: 'CLINIC',
      minPrice: [''],
      maxPrice: ['100', '200'],
    });
    const errors = await validate(dto);
    const props = errors.map((e) => e.property);
    expect(props).toContain('minPrice');
    expect(props).toContain('maxPrice');
  });

  it('rejects out-of-range integer prices and excessive page numbers in SearchExpertsQueryDto', async () => {
    const dto = plainToInstance(SearchExpertsQueryDto, {
      serviceMode: 'CLINIC',
      minPrice: '3000000000',
      maxPrice: '3000000000',
      page: '1001',
    });
    const errors = await validate(dto);
    const props = errors.map((e) => e.property);
    expect(props).toContain('minPrice');
    expect(props).toContain('maxPrice');
    expect(props).toContain('page');
  });

  it('never signs or exposes private storage paths via resolveAvatarUrl', async () => {
    const getSignedReadUrl = vi.fn(() => 'https://signed.example/leaked');
    const { service } = setup({
      rawRows: [
        {
          id: 'exp-priv-1',
          userId: 'u-1',
          displayName: 'BS. One',
          avatarUrl: 'physiogo/private/id_card_front/u-1/secret',
          gender: 'MALE',
          specialtyTier: 'PHYSIOTHERAPY',
          yearsOfExperience: 5,
          bio: null,
          district: 'Hải Châu',
          acceptsHome: false,
          acceptsClinic: true,
          maxRadiusKm: 10,
          freeTravelRadiusKm: 3,
          extraKmFeeVnd: 0,
          baseLat: null,
          baseLng: null,
          ratingAvg: '4.8',
          ratingCount: 10,
          minPriceVnd: '300000',
        },
        {
          id: 'exp-priv-2',
          userId: 'u-2',
          displayName: 'BS. Two',
          avatarUrl: 'private/id_card_back/u-2/secret.jpg',
          gender: 'FEMALE',
          specialtyTier: 'STRETCHING',
          yearsOfExperience: 4,
          bio: null,
          district: 'Hải Châu',
          acceptsHome: false,
          acceptsClinic: true,
          maxRadiusKm: 10,
          freeTravelRadiusKm: 3,
          extraKmFeeVnd: 0,
          baseLat: null,
          baseLng: null,
          ratingAvg: '4.7',
          ratingCount: 8,
          minPriceVnd: '250000',
        },
      ],
      profile: {
        id: 'exp-priv-1',
        userId: 'u-1',
        specialtyTier: 'PHYSIOTHERAPY',
        yearsOfExperience: 5,
        serviceMode: 'CLINIC',
        bio: null,
        verificationStatus: 'APPROVED',
        acceptsHome: false,
        acceptsClinic: true,
        maxRadiusKm: 10,
        freeTravelRadiusKm: 3,
        extraKmFeeVnd: 0,
        bufferMinutes: 15,
        ratingAvg: '4.8',
        ratingCount: 10,
      },
      user: {
        id: 'u-1',
        fullName: 'BS. One',
        avatarUrl: 'physiogo/private/id_card_front/u-1/secret',
        gender: 'MALE',
        district: 'Hải Châu',
      },
      uploadsService: { getSignedReadUrl },
    });

    const listRes = await service.searchExperts({ serviceMode: 'CLINIC' });
    expect(listRes.items[0].avatarUrl).toBeNull();
    expect(listRes.items[1].avatarUrl).toBeNull();

    const detailRes = await service.getExpertDetail('exp-priv-1');
    expect(detailRes.avatarUrl).toBeNull();
    expect(getSignedReadUrl).not.toHaveBeenCalled();
  });

  it('keeps withinServiceRadius consistent with rawDistanceKm <= maxRadiusKm at rounding boundary (10.04 km vs 10 km)', async () => {
    // 16.0604 -> 16.15069 at same lng is ~10.04 km -> rounds to 10.0 km
    const targetLat = 16.15069;
    const rawDist = haversineDistanceKm(16.0604, 108.2216, targetLat, 108.2216);
    expect(rawDist).toBeGreaterThan(10);
    expect(rawDist).toBeLessThan(10.05);

    const { service } = setup({
      profile: {
        id: 'exp-edge',
        userId: 'u-edge',
        specialtyTier: 'PHYSIOTHERAPY',
        yearsOfExperience: 5,
        serviceMode: 'BOTH',
        bio: null,
        verificationStatus: 'APPROVED',
        acceptsHome: true,
        acceptsClinic: true,
        maxRadiusKm: 10,
        freeTravelRadiusKm: 3,
        extraKmFeeVnd: 15000,
        bufferMinutes: 15,
        baseLat: 16.0604,
        baseLng: 108.2216,
        clinicAddress: '112 Nguyễn Văn Linh',
        district: 'Hải Châu',
        ratingAvg: '4.9',
        ratingCount: 10,
      },
      user: {
        id: 'u-edge',
        fullName: 'BS. Edge',
        avatarUrl: null,
        gender: 'MALE',
        district: 'Hải Châu',
      },
    });

    const detailRes = await service.getExpertDetail('exp-edge', {
      lat: targetLat,
      lng: 108.2216,
    });
    expect(detailRes.distanceKm).toBe(10);
    expect(detailRes.withinServiceRadius).toBe(false);
  });

  it('rejects mismatched coordinate pairs (only lat or only lng)', async () => {
    const { service } = setup();
    await expect(
      service.searchExperts({ serviceMode: 'CLINIC', lat: 16.06 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('signs public avatar keys and preserves the total reported by PostgreSQL', async () => {
    const getSignedReadUrl = vi.fn((key: string) => `https://signed/${key}`);
    const makeRow = (idx: number) => ({
      id: `exp-${idx}`,
      total: '4',
      userId: `u-${idx}`,
      displayName: `BS. ${idx}`,
      avatarUrl: `physiogo/public/avatar/u-${idx}/img`,
      gender: 'MALE' as const,
      specialtyTier: 'PHYSIOTHERAPY' as const,
      yearsOfExperience: 5,
      bio: null,
      district: 'Hải Châu',
      acceptsHome: false,
      acceptsClinic: true,
      maxRadiusKm: 10,
      freeTravelRadiusKm: 3,
      extraKmFeeVnd: 15000,
      baseLat: 16.06,
      baseLng: 108.22,
      ratingAvg: '4.8',
      ratingCount: 10,
      minPriceVnd: String(200000 + idx * 10000),
    });

    const { service } = setup({
      rawRows: [makeRow(3), makeRow(4)],
      uploadsService: { getSignedReadUrl },
    });

    const result = await service.searchExperts({
      serviceMode: 'CLINIC',
      sortBy: 'PRICE_ASC',
      page: 2,
      limit: 2,
    });

    expect(result.total).toBe(4);
    expect(result.items.map((i) => i.id)).toEqual(['exp-3', 'exp-4']);
    expect(getSignedReadUrl).toHaveBeenCalledTimes(2);
    expect(getSignedReadUrl).toHaveBeenCalledWith(
      'physiogo/public/avatar/u-3/img',
    );
    expect(getSignedReadUrl).toHaveBeenCalledWith(
      'physiogo/public/avatar/u-4/img',
    );
  });

  it('rejects availability slots when service mode is unsupported or package is unavailable', async () => {
    const { service } = setup({
      profile: {
        id: 'exp-1',
        userId: 'u-1',
        verificationStatus: 'APPROVED',
        acceptsHome: false,
        acceptsClinic: true,
        bufferMinutes: 15,
      },
      user: {
        id: 'u-1',
        fullName: 'BS. Clinic Only',
        avatarUrl: null,
        gender: 'FEMALE',
        district: 'Hải Châu',
      },
      singlePackage: null,
    });

    await expect(
      service.getAvailabilitySlots('exp-1', {
        date: '2099-12-28',
        serviceMode: 'HOME',
        packageId: 'pkg-1',
      }),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.getAvailabilitySlots('exp-1', {
        date: '2099-12-28',
        serviceMode: 'CLINIC',
        packageId: 'pkg-missing',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('computes consistent estimatedTravelFeeVnd from rounded distanceKm in search and detail (T07-ROUND / ADR-004)', async () => {
    // raw distance ≈ 3.043 km -> rounds to 3.0 km, freeTravelRadiusKm = 3 -> fee must be 0
    const row = {
      id: 'exp-round',
      userId: 'u-round',
      displayName: 'BS. Rounding',
      avatarUrl: null,
      gender: 'MALE' as const,
      specialtyTier: 'PHYSIOTHERAPY' as const,
      yearsOfExperience: 5,
      bio: null,
      district: 'Hải Châu',
      acceptsHome: true,
      acceptsClinic: true,
      maxRadiusKm: 10,
      freeTravelRadiusKm: 3,
      extraKmFeeVnd: 15000,
      baseLat: 16.0604,
      baseLng: 108.2216,
      ratingAvg: '4.9',
      ratingCount: 10,
      minPriceVnd: '350000',
    };

    const { service } = setup({
      rawRows: [{ ...row, rawDistanceKm: 3.043, total: '1' }],
      profile: {
        id: 'exp-round',
        userId: 'u-round',
        specialtyTier: 'PHYSIOTHERAPY',
        yearsOfExperience: 5,
        serviceMode: 'BOTH',
        bio: null,
        verificationStatus: 'APPROVED',
        acceptsHome: true,
        acceptsClinic: true,
        maxRadiusKm: 10,
        freeTravelRadiusKm: 3,
        extraKmFeeVnd: 15000,
        bufferMinutes: 15,
        baseLat: 16.0604,
        baseLng: 108.2216,
        clinicAddress: '112 Nguyễn Văn Linh',
        district: 'Hải Châu',
        ratingAvg: '4.9',
        ratingCount: 10,
      },
      user: {
        id: 'u-round',
        fullName: 'BS. Rounding',
        avatarUrl: null,
        gender: 'MALE',
        district: 'Hải Châu',
      },
    });

    const listRes = await service.searchExperts({
      serviceMode: 'HOME',
      lat: 16.08777,
      lng: 108.2216,
    });
    const detailRes = await service.getExpertDetail('exp-round', {
      lat: 16.08777,
      lng: 108.2216,
    });

    expect(listRes.items[0].distanceKm).toBe(3);
    expect(listRes.items[0].estimatedTravelFeeVnd).toBe(0);
    expect(detailRes.distanceKm).toBe(3);
    expect(detailRes.estimatedTravelFeeVnd).toBe(0);

    // Further distance (5.2 km): both return matching positive fee
    const farSearch = setup({
      rawRows: [{ ...row, rawDistanceKm: 5.204, total: '1' }],
    });
    const farList = await farSearch.service.searchExperts({
      serviceMode: 'HOME',
      lat: 16.1072,
      lng: 108.2216,
    });
    const farDetail = await service.getExpertDetail('exp-round', {
      lat: 16.1072,
      lng: 108.2216,
    });
    expect(farDetail.estimatedTravelFeeVnd).toBe(
      farList.items[0].estimatedTravelFeeVnd,
    );
    expect(farDetail.estimatedTravelFeeVnd).toBeGreaterThan(0);

    // Without coords on home-accepting expert -> null
    const noCoordsDetail = await service.getExpertDetail('exp-round');
    expect(noCoordsDetail.estimatedTravelFeeVnd).toBeNull();
  });

  it('returns estimatedTravelFeeVnd=0 on detail for clinic-only expert', async () => {
    const { service } = setup({
      profile: {
        id: 'exp-clinic',
        userId: 'u-clinic',
        specialtyTier: 'PHYSIOTHERAPY',
        yearsOfExperience: 7,
        serviceMode: 'CLINIC',
        bio: null,
        verificationStatus: 'APPROVED',
        acceptsHome: false,
        acceptsClinic: true,
        maxRadiusKm: 1,
        freeTravelRadiusKm: 0,
        extraKmFeeVnd: 0,
        bufferMinutes: 15,
        baseLat: 16.0548,
        baseLng: 108.2155,
        clinicAddress: '48 Hoàng Diệu',
        district: 'Hải Châu',
        ratingAvg: '4.9',
        ratingCount: 51,
      },
      user: {
        id: 'u-clinic',
        fullName: 'BS. Clinic',
        avatarUrl: null,
        gender: 'FEMALE',
        district: 'Hải Châu',
      },
    });

    const detail = await service.getExpertDetail('exp-clinic');
    expect(detail.estimatedTravelFeeVnd).toBe(0);
  });

  it('falls back to default weekly schedule when expert_availabilities has 0 rows, but not when rows exist', async () => {
    const profile: Partial<ExpertProfile> = {
      id: 'exp-def',
      userId: 'u-def',
      specialtyTier: 'STRETCHING',
      yearsOfExperience: 3,
      serviceMode: 'BOTH',
      bio: null,
      verificationStatus: 'APPROVED',
      acceptsHome: true,
      acceptsClinic: true,
      maxRadiusKm: 10,
      freeTravelRadiusKm: 3,
      extraKmFeeVnd: 15000,
      bufferMinutes: 15,
      baseLat: 16.06,
      baseLng: 108.22,
      clinicAddress: '10 Test',
      district: 'Hải Châu',
      ratingAvg: '0',
      ratingCount: 0,
    };
    const user: Partial<User> = {
      id: 'u-def',
      fullName: 'KTV. Default',
      avatarUrl: null,
      gender: 'FEMALE',
      district: 'Hải Châu',
    };
    const pkg: Partial<ExpertServicePackageEntity> = {
      id: 'pkg-def',
      userId: 'u-def',
      name: 'Gói mặc định',
      durationMinutes: 60,
      homePriceVnd: 250000,
      clinicPriceVnd: 200000,
      isActive: true,
    };

    const { service: emptyDbService } = setup({
      profile,
      user,
      availabilities: [],
      availabilityCount: 0,
      singleAvailability: null,
      singlePackage: pkg,
    });

    const detail = await emptyDbService.getExpertDetail('exp-def');
    expect(detail.weeklySchedule).toHaveLength(7);
    expect(detail.weeklySchedule.find((s) => s.dayOfWeek === 1)?.enabled).toBe(
      true,
    );
    expect(detail.weeklySchedule.find((s) => s.dayOfWeek === 0)?.enabled).toBe(
      false,
    );

    // 2099-12-28 is a Monday
    const slots = await emptyDbService.getAvailabilitySlots('exp-def', {
      date: '2099-12-28',
      serviceMode: 'HOME',
      packageId: 'pkg-def',
    });
    expect(slots.slots.length).toBeGreaterThan(0);

    // When expert HAS saved at least 1 row in DB, missing day stays empty
    const { service: configuredService } = setup({
      profile,
      user,
      availabilities: [],
      availabilityCount: 1,
      singleAvailability: null,
      singlePackage: pkg,
    });
    const closedSlots = await configuredService.getAvailabilitySlots(
      'exp-def',
      {
        date: '2099-12-28',
        serviceMode: 'HOME',
        packageId: 'pkg-def',
      },
    );
    expect(closedSlots.slots).toEqual([]);
  });

  it('filters active users by effectiveStatus without requiring legacy u.active = true', async () => {
    const { service, searchQb, userQb } = setup({
      rawRows: [],
      profile: {
        id: 'exp-1',
        userId: 'u-1',
        verificationStatus: 'APPROVED',
        acceptsHome: true,
        acceptsClinic: true,
        maxRadiusKm: 10,
        freeTravelRadiusKm: 3,
        extraKmFeeVnd: 15000,
        bufferMinutes: 15,
        ratingAvg: '4.5',
        ratingCount: 2,
      },
      user: {
        id: 'u-1',
        fullName: 'BS. Reactivated',
        avatarUrl: null,
        gender: 'MALE',
        district: 'Hải Châu',
      },
    });

    await service.searchExperts({ serviceMode: 'CLINIC' });
    await service.getExpertDetail('exp-1');

    const searchWhereCalls = searchQb.andWhere.mock.calls.map((c) =>
      String(c[0]),
    );
    const userWhereCalls = userQb.andWhere.mock.calls.map((c) => String(c[0]));
    expect(searchWhereCalls.some((sql) => sql.includes('u.active'))).toBe(
      false,
    );
    expect(userWhereCalls.some((sql) => sql.includes('u.active'))).toBe(false);
    expect(
      searchWhereCalls.some((sql) => sql.includes(`u.status = 'ACTIVE'`)),
    ).toBe(true);
    expect(
      userWhereCalls.some((sql) => sql.includes(`u.status = 'ACTIVE'`)),
    ).toBe(true);
  });

  it('escapes LIKE wildcards and applies district, gender, specialtyTier and price', async () => {
    const { service, searchQb } = setup();
    await service.searchExperts({
      serviceMode: 'CLINIC',
      specialtyTier: 'PHYSIOTHERAPY',
      gender: 'MALE',
      minPrice: 250000,
      maxPrice: 600000,
      district: 'Hải Châu',
      q: '100%_test',
      sortBy: 'PRICE_DESC',
    });

    const calls = searchQb.andWhere.mock.calls;
    expect(calls).toContainEqual([
      'ep.specialty_tier = :specialtyTier',
      { specialtyTier: 'PHYSIOTHERAPY' },
    ]);
    expect(calls).toContainEqual(['u.gender = :gender', { gender: 'MALE' }]);
    expect(calls).toContainEqual([
      'pkg.clinic_price_vnd >= :minPrice',
      { minPrice: 250000 },
    ]);
    expect(calls).toContainEqual([
      'pkg.clinic_price_vnd <= :maxPrice',
      { maxPrice: 600000 },
    ]);
    expect(
      calls.some(
        (c) =>
          typeof c[1] === 'object' &&
          c[1] !== null &&
          (c[1] as { district?: string }).district === '%Hải Châu%',
      ),
    ).toBe(true);
    expect(
      calls.some(
        (c) =>
          typeof c[1] === 'object' &&
          c[1] !== null &&
          (c[1] as { search?: string }).search === '%100\\%\\_test%',
      ),
    ).toBe(true);
  });

  it('returns empty paginated reviews for approved expert and 404 for unapproved/missing expert', async () => {
    const { service: foundService } = setup({
      profile: {
        id: 'exp-1',
        userId: 'u-1',
        verificationStatus: 'APPROVED',
      },
      user: {
        id: 'u-1',
        fullName: 'BS. Valid',
        avatarUrl: null,
        gender: 'MALE',
        district: 'Hải Châu',
      },
    });
    const reviews = await foundService.getExpertReviews('exp-1', {
      page: 2,
      limit: 5,
    });
    expect(reviews).toEqual({ items: [], total: 0, page: 2, limit: 5 });

    const { service: missingService } = setup({ profile: null });
    await expect(
      missingService.getExpertReviews('missing-id', { page: 1, limit: 10 }),
    ).rejects.toThrow(NotFoundException);
  });
});
