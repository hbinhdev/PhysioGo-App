import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { DataSource, Repository } from 'typeorm';
import { Role, User, UserStatus } from '../auth/entities/user.entity.js';
import { ExpertAvailability } from './entities/expert-availability.entity.js';
import { ExpertCredential } from './entities/expert-credential.entity.js';
import { ExpertProfile } from './entities/expert-profile.entity.js';
import { DeviceType, UserDevice } from './entities/user-device.entity.js';
import { UsersService } from './users.service.js';
import type { ReviewService } from '../providers/review.service.js';

function createUsersService(overrides?: {
  devicesUpsert?: ReturnType<typeof vi.fn>;
  usersFindOne?: ReturnType<typeof vi.fn>;
  expertFindOne?: ReturnType<typeof vi.fn>;
  credsFind?: ReturnType<typeof vi.fn>;
  availFind?: ReturnType<typeof vi.fn>;
  tx?: Record<string, unknown>;
}) {
  const devicesRepo = {
    upsert: overrides?.devicesUpsert ?? vi.fn().mockResolvedValue({}),
  } as unknown as Repository<UserDevice>;
  const usersRepo = {
    findOne: overrides?.usersFindOne ?? vi.fn(),
  } as unknown as Repository<User>;
  const expertProfilesRepo = {
    findOne: overrides?.expertFindOne ?? vi.fn(),
  } as unknown as Repository<ExpertProfile>;
  const expertCredentialsRepo = {
    find: overrides?.credsFind ?? vi.fn().mockResolvedValue([]),
  } as unknown as Repository<ExpertCredential>;
  const availRepo = {
    find: overrides?.availFind ?? vi.fn().mockResolvedValue([]),
  };
  const db = {
    getRepository: vi.fn((entity) =>
      entity === ExpertAvailability ? availRepo : {},
    ),
    transaction: vi.fn(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb(overrides?.tx ?? {}),
    ),
  } as unknown as DataSource;

  return new UsersService(
    db,
    devicesRepo,
    usersRepo,
    expertProfilesRepo,
    expertCredentialsRepo,
    {
      lockProfileReview: vi.fn().mockResolvedValue(null),
    } as unknown as ReviewService,
  );
}

describe('UsersService', () => {
  it.each([DeviceType.WebPwa, DeviceType.Ios, DeviceType.Android])(
    'upserts FCM device token for %s',
    async (deviceType) => {
      const upsert = vi.fn().mockResolvedValue({});
      const service = createUsersService({ devicesUpsert: upsert });

      const res = await service.registerDevice('user-uuid-1', {
        fcmToken: `token-${deviceType}-1234567890`,
        deviceType,
      });

      expect(res).toEqual({ ok: true, deviceType });
      expect(upsert).toHaveBeenCalledWith(
        expect.objectContaining({
          userId: 'user-uuid-1',
          fcmToken: `token-${deviceType}-1234567890`,
          deviceType,
        }),
        ['fcmToken'],
      );
    },
  );

  it('propagates repository errors on registerDevice', async () => {
    const upsert = vi.fn().mockRejectedValue(new Error('DB connection lost'));
    const service = createUsersService({ devicesUpsert: upsert });

    await expect(
      service.registerDevice('u-1', {
        fcmToken: 'fcm_token_example_123456',
        deviceType: DeviceType.WebPwa,
      }),
    ).rejects.toThrow('DB connection lost');
  });

  it('rejects CLIENT completeProfile when district is missing', async () => {
    const service = createUsersService();
    await expect(
      service.completeProfile('u-1', Role.Client, {
        fullName: 'Nguyen Van A',
        phone: '0968639347',
        gender: 'MALE',
        careGoals: ['Đau cổ vai gáy'],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('saves CLIENT profile fields and marks profileCompleted=true', async () => {
    const userRow: Partial<User> = {
      id: 'u-client-1',
      email: 'client@example.com',
      role: Role.Client,
      careGoals: [],
      profileCompleted: false,
    };
    const save = vi.fn().mockResolvedValue(userRow);
    const service = createUsersService({
      tx: {
        findOne: vi.fn().mockResolvedValue(userRow),
        save,
      },
    });

    const result = await service.completeProfile('u-client-1', Role.Client, {
      fullName: 'Nguyen Van A',
      phone: '0968639347',
      gender: 'MALE',
      district: 'Hai Chau, Da Nang',
      careGoals: ['Đau cổ vai gáy'],
    });

    expect(save).toHaveBeenCalledWith(
      User,
      expect.objectContaining({
        fullName: 'Nguyen Van A',
        phone: '0968639347',
        gender: 'MALE',
        district: 'Hai Chau, Da Nang',
        careGoals: ['Đau cổ vai gáy'],
        profileCompleted: true,
      }),
    );
    expect(result.profileCompleted).toBe(true);
    expect(result.expertProfile).toBeNull();
  });

  it('rejects EXPERT completeProfile when expertProfile payload is missing', async () => {
    const service = createUsersService();
    await expect(
      service.completeProfile('u-exp-1', Role.Expert, {
        fullName: 'Tran Van B',
        phone: '0912345678',
        gender: 'MALE',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('upserts EXPERT profile with PENDING status and saves credentials', async () => {
    const userRow: Partial<User> = {
      id: 'u-exp-1',
      email: 'expert@example.com',
      role: Role.Expert,
      careGoals: [],
      profileCompleted: false,
    };
    const savedExpert: Partial<ExpertProfile> = {
      id: 'ep-1',
      userId: 'u-exp-1',
      specialtyTier: 'PHYSIOTHERAPY',
      yearsOfExperience: 4,
      serviceMode: 'BOTH',
      idCardNumber: '046203000800',
      idCardFrontKey: 'private/id_card_front/u-exp-1/front.jpg',
      idCardBackKey: 'private/id_card_back/u-exp-1/back.jpg',
      bio: 'Kinh nghiem 4 nam',
      verificationStatus: 'PENDING',
    };
    const savedCreds: Partial<ExpertCredential>[] = [
      {
        id: 'cred-1',
        expertProfileId: 'ep-1',
        title: 'Cu nhan VLTL.pdf',
        fileKey: 'private/credential/u-exp-1/cert.pdf',
      },
    ];
    const upsert = vi.fn().mockResolvedValue({});
    const del = vi.fn().mockResolvedValue({});
    const service = createUsersService({
      tx: {
        findOne: vi.fn().mockResolvedValue(userRow),
        findOneOrFail: vi.fn().mockResolvedValue(savedExpert),
        upsert,
        delete: del,
        create: vi.fn((_entity, data) => data),
        save: vi.fn(async (entity, data) =>
          entity === ExpertCredential ? savedCreds : data,
        ),
      },
    });

    const result = await service.completeProfile('u-exp-1', Role.Expert, {
      fullName: 'Tran Van B',
      phone: '0912345678',
      gender: 'MALE',
      expertProfile: {
        specialtyTier: 'PHYSIOTHERAPY',
        yearsOfExperience: 4,
        serviceMode: 'BOTH',
        idCardNumber: '046203000800',
        idCardFrontKey: 'private/id_card_front/u-exp-1/front.jpg',
        idCardBackKey: 'private/id_card_back/u-exp-1/back.jpg',
        bio: 'Kinh nghiem 4 nam',
        credentials: [
          {
            title: 'Cu nhan VLTL.pdf',
            fileKey: 'private/credential/u-exp-1/cert.pdf',
          },
        ],
      },
    });

    expect(upsert).toHaveBeenCalledWith(
      ExpertProfile,
      expect.objectContaining({
        userId: 'u-exp-1',
        verificationStatus: 'PENDING',
      }),
      ['userId'],
    );
    expect(del).toHaveBeenCalledWith(ExpertCredential, {
      expertProfileId: 'ep-1',
    });
    expect(result.expertProfile?.verificationStatus).toBe('PENDING');
    expect(result.expertProfile?.credentials).toHaveLength(1);
  });

  it('throws NotFoundException on getProfile when user does not exist', async () => {
    const service = createUsersService({
      usersFindOne: vi.fn().mockResolvedValue(null),
    });
    await expect(service.getProfile('missing-id')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('rejects non-expert access on getAvailability', async () => {
    const service = createUsersService();
    await expect(
      service.getAvailability('u-client-1', Role.Client),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('returns default 7-day schedule and radius defaults when expert has no rows', async () => {
    const service = createUsersService({
      expertFindOne: vi.fn().mockResolvedValue(null),
      availFind: vi.fn().mockResolvedValue([]),
    });
    const config = await service.getAvailability('u-exp-1', Role.Expert);
    expect(config.acceptsHome).toBe(true);
    expect(config.acceptsClinic).toBe(true);
    expect(config.maxRadiusKm).toBe(10);
    expect(config.extraKmFeeVnd).toBe(15000);
    expect(config.bufferMinutes).toBe(15);
    expect(config.weeklySlots).toHaveLength(7);
    expect(config.weeklySlots.find((s) => s.dayOfWeek === 0)?.enabled).toBe(
      false,
    );
  });

  it('rejects updateAvailability when both acceptsHome and acceptsClinic are false', async () => {
    const service = createUsersService();
    await expect(
      service.updateAvailability('u-exp-1', Role.Expert, {
        acceptsHome: false,
        acceptsClinic: false,
        maxRadiusKm: 10,
        extraKmFeeVnd: 15000,
        bufferMinutes: 15,
        weeklySlots: [
          {
            dayOfWeek: 1,
            enabled: true,
            startTime: '08:00',
            endTime: '17:00',
            serviceMode: 'HOME',
          },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects updateAvailability when enabled slot has endTime <= startTime', async () => {
    const service = createUsersService();
    await expect(
      service.updateAvailability('u-exp-1', Role.Expert, {
        acceptsHome: true,
        acceptsClinic: false,
        maxRadiusKm: 10,
        extraKmFeeVnd: 15000,
        bufferMinutes: 15,
        weeklySlots: [
          {
            dayOfWeek: 1,
            enabled: true,
            startTime: '17:00',
            endTime: '08:00',
            serviceMode: 'HOME',
          },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('updates expert radius settings and upserts weekly slots', async () => {
    const update = vi.fn().mockResolvedValue({});
    const upsert = vi.fn().mockResolvedValue({});
    const service = createUsersService({
      expertFindOne: vi.fn().mockResolvedValue({
        acceptsHome: true,
        acceptsClinic: false,
        maxRadiusKm: 15,
        extraKmFeeVnd: 20000,
        bufferMinutes: 30,
      }),
      availFind: vi.fn().mockResolvedValue([
        {
          dayOfWeek: 1,
          enabled: true,
          startTime: '09:00',
          endTime: '18:00',
          serviceMode: 'HOME',
        },
      ]),
      tx: {
        findOne: vi.fn().mockResolvedValue({ id: 'ep-1', userId: 'u-exp-1' }),
        update,
        upsert,
      },
    });

    const res = await service.updateAvailability('u-exp-1', Role.Expert, {
      acceptsHome: true,
      acceptsClinic: false,
      maxRadiusKm: 15,
      extraKmFeeVnd: 20000,
      bufferMinutes: 30,
      weeklySlots: [
        {
          dayOfWeek: 1,
          enabled: true,
          startTime: '09:00',
          endTime: '18:00',
          serviceMode: 'HOME',
        },
      ],
    });

    expect(update).toHaveBeenCalledWith(
      ExpertProfile,
      { userId: 'u-exp-1' },
      expect.objectContaining({
        acceptsHome: true,
        acceptsClinic: false,
        maxRadiusKm: 15,
        extraKmFeeVnd: 20000,
        bufferMinutes: 30,
        serviceMode: 'HOME',
      }),
    );
    expect(upsert).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledWith(
      ExpertAvailability,
      expect.arrayContaining([
        expect.objectContaining({
          userId: 'u-exp-1',
          dayOfWeek: 1,
          startTime: '09:00',
          endTime: '18:00',
        }),
      ]),
      ['userId', 'dayOfWeek'],
    );
    expect(res.maxRadiusKm).toBe(15);
  });

  it('clamps freeTravelRadiusKm when maxRadiusKm is lowered below it', async () => {
    const update = vi.fn().mockResolvedValue({});
    const upsert = vi.fn().mockResolvedValue({});
    const service = createUsersService({
      expertFindOne: vi.fn().mockResolvedValue({
        acceptsHome: false,
        acceptsClinic: true,
        maxRadiusKm: 1,
        extraKmFeeVnd: 0,
        bufferMinutes: 15,
      }),
      availFind: vi.fn().mockResolvedValue([]),
      tx: {
        findOne: vi.fn().mockResolvedValue({
          id: 'ep-1',
          userId: 'u-exp-1',
          freeTravelRadiusKm: 3,
        }),
        update,
        upsert,
      },
    });

    await service.updateAvailability('u-exp-1', Role.Expert, {
      acceptsHome: false,
      acceptsClinic: true,
      maxRadiusKm: 1,
      extraKmFeeVnd: 0,
      bufferMinutes: 15,
      weeklySlots: [
        {
          dayOfWeek: 1,
          enabled: true,
          startTime: '08:00',
          endTime: '17:00',
          serviceMode: 'CLINIC',
        },
      ],
    });

    expect(update).toHaveBeenCalledWith(
      ExpertProfile,
      { userId: 'u-exp-1' },
      expect.objectContaining({
        maxRadiusKm: 1,
        freeTravelRadiusKm: 1,
      }),
    );
  });

  it('saves expert base coordinates, clinicAddress, district and syncs acceptsHome/acceptsClinic on completeProfile', async () => {
    const userRow: Partial<User> = {
      id: 'u-exp-2',
      email: 'expert2@example.com',
      role: Role.Expert,
      careGoals: [],
      profileCompleted: false,
    };
    const savedExpert: Partial<ExpertProfile> = {
      id: 'ep-2',
      userId: 'u-exp-2',
      specialtyTier: 'PHYSIOTHERAPY',
      yearsOfExperience: 5,
      serviceMode: 'HOME',
      idCardNumber: '046203000801',
      idCardFrontKey: 'front',
      idCardBackKey: 'back',
      baseLat: 16.0604,
      baseLng: 108.2216,
      baseAddress: '112 Nguyễn Văn Linh',
      clinicAddress: '112 Nguyễn Văn Linh, Hải Châu',
      district: 'Quận Hải Châu, Đà Nẵng',
      verificationStatus: 'PENDING',
    };
    const upsert = vi.fn().mockResolvedValue({});
    const service = createUsersService({
      tx: {
        findOne: vi.fn().mockResolvedValue(userRow),
        findOneOrFail: vi.fn().mockResolvedValue(savedExpert),
        upsert,
        delete: vi.fn().mockResolvedValue({}),
        create: vi.fn((_e, d) => d),
        save: vi.fn(async (_e, d) => (Array.isArray(d) ? d : d)),
      },
    });

    await service.completeProfile('u-exp-2', Role.Expert, {
      fullName: 'BS. Location',
      phone: '0912345679',
      gender: 'MALE',
      expertProfile: {
        specialtyTier: 'PHYSIOTHERAPY',
        yearsOfExperience: 5,
        serviceMode: 'HOME',
        idCardNumber: '046203000801',
        idCardFrontKey: 'front',
        idCardBackKey: 'back',
        baseLat: 16.0604,
        baseLng: 108.2216,
        baseAddress: '112 Nguyễn Văn Linh',
        clinicAddress: '112 Nguyễn Văn Linh, Hải Châu',
        district: 'Quận Hải Châu, Đà Nẵng',
        credentials: [{ title: 'CCHN VLTL' }],
      },
    });

    expect(upsert).toHaveBeenCalledWith(
      ExpertProfile,
      expect.objectContaining({
        acceptsHome: true,
        acceptsClinic: false,
        baseLat: 16.0604,
        baseLng: 108.2216,
        baseAddress: '112 Nguyễn Văn Linh',
        clinicAddress: '112 Nguyễn Văn Linh, Hải Châu',
        district: 'Quận Hải Châu, Đà Nẵng',
      }),
      ['userId'],
    );
  });

  it('rejects completeProfile when only one of baseLat/baseLng is provided', async () => {
    const service = createUsersService();
    await expect(
      service.completeProfile('u-exp-2', Role.Expert, {
        fullName: 'BS. Half Coord',
        phone: '0912345679',
        gender: 'MALE',
        expertProfile: {
          specialtyTier: 'PHYSIOTHERAPY',
          yearsOfExperience: 5,
          serviceMode: 'HOME',
          idCardNumber: '046203000801',
          idCardFrontKey: 'front',
          idCardBackKey: 'back',
          baseLat: 16.0604,
          credentials: [{ title: 'CCHN VLTL' }],
        },
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('updates freeTravelRadiusKm and location fields on updateAvailability and rejects partial coords', async () => {
    const update = vi.fn().mockResolvedValue({});
    const upsert = vi.fn().mockResolvedValue({});
    const service = createUsersService({
      expertFindOne: vi.fn().mockResolvedValue({
        acceptsHome: true,
        acceptsClinic: true,
        maxRadiusKm: 10,
        freeTravelRadiusKm: 4,
        extraKmFeeVnd: 15000,
        bufferMinutes: 15,
        baseLat: 16.0604,
        baseLng: 108.2216,
        baseAddress: '112 Nguyễn Văn Linh',
        clinicAddress: '112 Nguyễn Văn Linh',
        district: 'Hải Châu',
      }),
      availFind: vi.fn().mockResolvedValue([]),
      tx: {
        findOne: vi.fn().mockResolvedValue({
          id: 'ep-1',
          userId: 'u-exp-1',
          freeTravelRadiusKm: 3,
        }),
        update,
        upsert,
      },
    });

    await expect(
      service.updateAvailability('u-exp-1', Role.Expert, {
        acceptsHome: true,
        acceptsClinic: true,
        maxRadiusKm: 10,
        extraKmFeeVnd: 15000,
        bufferMinutes: 15,
        baseLat: 16.0604,
        weeklySlots: [
          {
            dayOfWeek: 1,
            enabled: true,
            startTime: '08:00',
            endTime: '17:00',
            serviceMode: 'BOTH',
          },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const saved = await service.updateAvailability('u-exp-1', Role.Expert, {
      acceptsHome: true,
      acceptsClinic: true,
      maxRadiusKm: 10,
      freeTravelRadiusKm: 15,
      extraKmFeeVnd: 15000,
      bufferMinutes: 15,
      baseLat: 16.0604,
      baseLng: 108.2216,
      baseAddress: '112 Nguyễn Văn Linh',
      clinicAddress: '112 Nguyễn Văn Linh',
      district: 'Hải Châu',
      weeklySlots: [
        {
          dayOfWeek: 1,
          enabled: true,
          startTime: '08:00',
          endTime: '17:00',
          serviceMode: 'BOTH',
        },
      ],
    });

    expect(update).toHaveBeenCalledWith(
      ExpertProfile,
      { userId: 'u-exp-1' },
      expect.objectContaining({
        freeTravelRadiusKm: 10,
        baseLat: 16.0604,
        baseLng: 108.2216,
        baseAddress: '112 Nguyễn Văn Linh',
        clinicAddress: '112 Nguyễn Văn Linh',
        district: 'Hải Châu',
      }),
    );
    expect(saved.freeTravelRadiusKm).toBe(4);
    expect(saved.baseLat).toBe(16.0604);
  });

  it('syncs users.active with status when mutating suspend/ban/reactivate', async () => {
    const runMutate = async (
      initialStatus: UserStatus,
      op: 'suspend' | 'ban' | 'reactivate',
      until?: string,
    ) => {
      const update = vi.fn().mockResolvedValue({});
      const userObj: Partial<User> = {
        id: 'u-target',
        email: 'target@example.com',
        role: Role.Expert,
        status: initialStatus,
        active: initialStatus === UserStatus.Active,
        suspendedUntil:
          initialStatus === UserStatus.Suspended
            ? new Date(Date.now() + 86400000)
            : null,
      };
      const service = createUsersService({
        tx: {
          query: vi.fn().mockResolvedValue([]),
          findOneBy: vi.fn().mockImplementation(async (entity) => {
            if (entity === User) {
              return {
                id: 'u-admin',
                email: 'admin@example.com',
                role: Role.Admin,
                status: UserStatus.Active,
                active: true,
                suspendedUntil: null,
              };
            }
            return {
              id: 'sess-1',
              userId: 'u-admin',
              verifiedAt: new Date(),
              expiresAt: new Date(Date.now() + 600000),
            };
          }),
          findOne: vi.fn().mockResolvedValue(userObj),
          update,
          delete: vi.fn().mockResolvedValue({ affected: 1 }),
          insert: vi.fn().mockResolvedValue({}),
        },
      });
      await service.mutate(
        { id: 'u-admin', sessionId: 'sess-1' },
        'u-target',
        op,
        'test reason',
        until,
      );
      return update;
    };

    const suspendUpdate = await runMutate(
      UserStatus.Active,
      'suspend',
      new Date(Date.now() + 86400000).toISOString(),
    );
    expect(suspendUpdate).toHaveBeenCalledWith(
      User,
      'u-target',
      expect.objectContaining({ status: UserStatus.Suspended, active: false }),
    );

    const banUpdate = await runMutate(UserStatus.Active, 'ban');
    expect(banUpdate).toHaveBeenCalledWith(
      User,
      'u-target',
      expect.objectContaining({ status: UserStatus.Banned, active: false }),
    );

    const reactivateUpdate = await runMutate(UserStatus.Banned, 'reactivate');
    expect(reactivateUpdate).toHaveBeenCalledWith(
      User,
      'u-target',
      expect.objectContaining({ status: UserStatus.Active, active: true }),
    );
  });

  it('preserves APPROVED status when expert edits only bio, yearsOfExperience, or serviceMode', async () => {
    const userRow: Partial<User> = {
      id: 'u-exp-approved',
      email: 'approved@example.com',
      role: Role.Expert,
      careGoals: [],
      profileCompleted: true,
    };
    const existingExpert: Partial<ExpertProfile> = {
      id: 'ep-approved',
      userId: 'u-exp-approved',
      specialtyTier: 'PHYSIOTHERAPY',
      yearsOfExperience: 5,
      serviceMode: 'BOTH',
      idCardNumber: '046203000999',
      idCardFrontKey: 'front-key',
      idCardBackKey: 'back-key',
      bio: 'Old bio',
      verificationStatus: 'APPROVED',
    };
    const existingCreds: Partial<ExpertCredential>[] = [
      {
        id: 'cred-1',
        expertProfileId: 'ep-approved',
        title: 'CCHN VLTL',
        fileKey: 'cred-key-1',
      },
    ];
    const upsert = vi.fn().mockResolvedValue({});
    const service = createUsersService({
      tx: {
        findOne: vi
          .fn()
          .mockImplementation(async (entity) =>
            entity === User ? userRow : existingExpert,
          ),
        find: vi.fn().mockResolvedValue(existingCreds),
        findOneOrFail: vi.fn().mockResolvedValue(existingExpert),
        upsert,
        delete: vi.fn().mockResolvedValue({}),
        create: vi.fn((_e, d) => d),
        save: vi.fn(async (_e, d) => (Array.isArray(d) ? d : d)),
      },
    });

    await service.completeProfile('u-exp-approved', Role.Expert, {
      fullName: 'BS. Approved',
      phone: '0912345678',
      gender: 'MALE',
      expertProfile: {
        specialtyTier: 'PHYSIOTHERAPY',
        yearsOfExperience: 7,
        serviceMode: 'HOME',
        idCardNumber: '046203000999',
        idCardFrontKey: 'front-key',
        idCardBackKey: 'back-key',
        bio: 'Updated bio only',
        credentials: [{ title: 'CCHN VLTL', fileKey: 'cred-key-1' }],
      },
    });

    expect(upsert).toHaveBeenCalledWith(
      ExpertProfile,
      expect.objectContaining({ verificationStatus: 'APPROVED' }),
      ['userId'],
    );
  });

  it('resets APPROVED status to PENDING when expert changes idCardFrontKey or credentials', async () => {
    const runCase = async (
      idCardFrontKey: string,
      credentials: Array<{ title: string; fileKey?: string }>,
    ) => {
      const userRow: Partial<User> = {
        id: 'u-exp-approved',
        email: 'approved@example.com',
        role: Role.Expert,
        careGoals: [],
        profileCompleted: true,
      };
      const existingExpert: Partial<ExpertProfile> = {
        id: 'ep-approved',
        userId: 'u-exp-approved',
        specialtyTier: 'PHYSIOTHERAPY',
        yearsOfExperience: 5,
        serviceMode: 'BOTH',
        idCardNumber: '046203000999',
        idCardFrontKey: 'front-key',
        idCardBackKey: 'back-key',
        bio: 'Bio',
        verificationStatus: 'APPROVED',
      };
      const existingCreds: Partial<ExpertCredential>[] = [
        {
          id: 'cred-1',
          expertProfileId: 'ep-approved',
          title: 'CCHN VLTL',
          fileKey: 'cred-key-1',
        },
      ];
      const upsert = vi.fn().mockResolvedValue({});
      const service = createUsersService({
        tx: {
          findOne: vi
            .fn()
            .mockImplementation(async (entity) =>
              entity === User ? userRow : existingExpert,
            ),
          find: vi.fn().mockResolvedValue(existingCreds),
          findOneOrFail: vi.fn().mockResolvedValue(existingExpert),
          upsert,
          delete: vi.fn().mockResolvedValue({}),
          create: vi.fn((_e, d) => d),
          save: vi.fn(async (_e, d) => (Array.isArray(d) ? d : d)),
        },
      });
      await service.completeProfile('u-exp-approved', Role.Expert, {
        fullName: 'BS. Approved',
        phone: '0912345678',
        gender: 'MALE',
        expertProfile: {
          specialtyTier: 'PHYSIOTHERAPY',
          yearsOfExperience: 5,
          serviceMode: 'BOTH',
          idCardNumber: '046203000999',
          idCardFrontKey,
          idCardBackKey: 'back-key',
          bio: 'Bio',
          credentials,
        },
      });
      return upsert;
    };

    const changedIdUpsert = await runCase('new-front-key', [
      { title: 'CCHN VLTL', fileKey: 'cred-key-1' },
    ]);
    expect(changedIdUpsert).toHaveBeenCalledWith(
      ExpertProfile,
      expect.objectContaining({ verificationStatus: 'PENDING' }),
      ['userId'],
    );

    const changedCredUpsert = await runCase('front-key', [
      { title: 'CCHN VLTL', fileKey: 'cred-key-1' },
      { title: 'New Cert', fileKey: 'cred-key-2' },
    ]);
    expect(changedCredUpsert).toHaveBeenCalledWith(
      ExpertProfile,
      expect.objectContaining({ verificationStatus: 'PENDING' }),
      ['userId'],
    );
  });

  it('sets PENDING status for new or REJECTED expert profile on completeProfile', async () => {
    const userRow: Partial<User> = {
      id: 'u-exp-rej',
      email: 'rej@example.com',
      role: Role.Expert,
      careGoals: [],
      profileCompleted: true,
    };
    const rejectedExpert: Partial<ExpertProfile> = {
      id: 'ep-rej',
      userId: 'u-exp-rej',
      specialtyTier: 'PHYSIOTHERAPY',
      yearsOfExperience: 2,
      serviceMode: 'HOME',
      idCardNumber: '046203000111',
      idCardFrontKey: 'front',
      idCardBackKey: 'back',
      verificationStatus: 'REJECTED',
    };
    const upsert = vi.fn().mockResolvedValue({});
    const service = createUsersService({
      tx: {
        findOne: vi
          .fn()
          .mockImplementation(async (entity) =>
            entity === User ? userRow : rejectedExpert,
          ),
        find: vi.fn().mockResolvedValue([]),
        findOneOrFail: vi.fn().mockResolvedValue(rejectedExpert),
        upsert,
        delete: vi.fn().mockResolvedValue({}),
        create: vi.fn((_e, d) => d),
        save: vi.fn(async (_e, d) => (Array.isArray(d) ? d : d)),
      },
    });
    await service.completeProfile('u-exp-rej', Role.Expert, {
      fullName: 'BS. Rejected',
      phone: '0912345678',
      gender: 'MALE',
      expertProfile: {
        specialtyTier: 'PHYSIOTHERAPY',
        yearsOfExperience: 2,
        serviceMode: 'HOME',
        idCardNumber: '046203000111',
        idCardFrontKey: 'front',
        idCardBackKey: 'back',
        credentials: [{ title: 'Cert' }],
      },
    });
    expect(upsert).toHaveBeenCalledWith(
      ExpertProfile,
      expect.objectContaining({ verificationStatus: 'PENDING' }),
      ['userId'],
    );
  });

  it('preserves user.district and user.careGoals when omitted in completeProfile (BUG-2)', async () => {
    const userRow: Partial<User> = {
      id: 'u-exp-keep',
      email: 'keep@example.com',
      role: Role.Expert,
      district: 'Quận Hải Châu, Đà Nẵng',
      careGoals: ['Phục hồi cột sống'],
      profileCompleted: true,
    };
    const savedExpert: Partial<ExpertProfile> = {
      id: 'ep-keep',
      userId: 'u-exp-keep',
      specialtyTier: 'PHYSIOTHERAPY',
      yearsOfExperience: 5,
      serviceMode: 'BOTH',
      idCardNumber: '046203000555',
      idCardFrontKey: 'front',
      idCardBackKey: 'back',
      bio: 'Updated bio',
      verificationStatus: 'APPROVED',
    };
    const save = vi.fn(async (_e, d) => (Array.isArray(d) ? d : d));
    const service = createUsersService({
      tx: {
        findOne: vi
          .fn()
          .mockImplementation(async (entity) =>
            entity === User ? userRow : savedExpert,
          ),
        find: vi.fn().mockResolvedValue([{ title: 'CCHN', fileKey: 'k1' }]),
        findOneOrFail: vi.fn().mockResolvedValue(savedExpert),
        upsert: vi.fn().mockResolvedValue({}),
        delete: vi.fn().mockResolvedValue({}),
        create: vi.fn((_e, d) => d),
        save,
      },
    });

    const res = await service.completeProfile('u-exp-keep', Role.Expert, {
      fullName: 'BS. Keep',
      phone: '0912345678',
      gender: 'MALE',
      expertProfile: {
        specialtyTier: 'PHYSIOTHERAPY',
        yearsOfExperience: 5,
        serviceMode: 'BOTH',
        idCardNumber: '046203000555',
        idCardFrontKey: 'front',
        idCardBackKey: 'back',
        bio: 'Updated bio',
        credentials: [{ title: 'CCHN', fileKey: 'k1' }],
      },
    });

    expect(res.district).toBe('Quận Hải Châu, Đà Nẵng');
    expect(res.careGoals).toEqual(['Phục hồi cột sống']);
  });

  it('includes expert location fields in getProfile response when set (BUG-3)', async () => {
    const userRow: Partial<User> = {
      id: 'u-exp-loc',
      email: 'loc@example.com',
      role: Role.Expert,
      fullName: 'BS. Location',
      phone: '0912345678',
      gender: 'MALE',
      district: 'Quận Hải Châu, Đà Nẵng',
      careGoals: [],
      profileCompleted: true,
    };
    const expertRow: Partial<ExpertProfile> = {
      id: 'ep-loc',
      userId: 'u-exp-loc',
      specialtyTier: 'PHYSIOTHERAPY',
      yearsOfExperience: 6,
      serviceMode: 'BOTH',
      idCardNumber: '046203000777',
      idCardFrontKey: 'front',
      idCardBackKey: 'back',
      bio: 'Bio',
      baseLat: 16.0604,
      baseLng: 108.2216,
      baseAddress: '112 Nguyễn Văn Linh',
      clinicAddress: '112 Nguyễn Văn Linh Clinic',
      district: 'Quận Hải Châu, Đà Nẵng',
      verificationStatus: 'APPROVED',
    };
    const service = createUsersService({
      usersFindOne: vi.fn().mockResolvedValue(userRow),
      expertFindOne: vi.fn().mockResolvedValue(expertRow),
      credsFind: vi.fn().mockResolvedValue([]),
    });

    const profile = await service.getProfile('u-exp-loc');
    expect(profile.expertProfile?.baseLat).toBe(16.0604);
    expect(profile.expertProfile?.baseLng).toBe(108.2216);
    expect(profile.expertProfile?.baseAddress).toBe('112 Nguyễn Văn Linh');
    expect(profile.expertProfile?.clinicAddress).toBe(
      '112 Nguyễn Văn Linh Clinic',
    );
    expect(profile.expertProfile?.district).toBe('Quận Hải Châu, Đà Nẵng');
  });

  it('rejects private storage paths in avatarUrl on completeProfile', async () => {
    const userRow: Partial<User> = {
      id: 'u-priv-avatar',
      email: 'priv@example.com',
      role: Role.Client,
      careGoals: [],
      profileCompleted: false,
    };
    const save = vi.fn();
    const service = createUsersService({
      tx: {
        findOne: vi.fn().mockResolvedValue(userRow),
        save,
      },
    });

    await expect(
      service.completeProfile('u-priv-avatar', Role.Client, {
        fullName: 'Khách Test',
        phone: '0912345678',
        gender: 'MALE',
        district: 'Quận Hải Châu, Đà Nẵng',
        avatarUrl: 'physiogo/private/id_card_front/u-other/secret',
      }),
    ).rejects.toThrow(BadRequestException);
    expect(save).not.toHaveBeenCalled();
  });

  it('rejects unsafe URL schemes such as javascript: and data: in avatarUrl on completeProfile', async () => {
    const userRow: Partial<User> = {
      id: 'u-bad-avatar',
      email: 'bad@example.com',
      role: Role.Client,
      careGoals: [],
      profileCompleted: false,
    };
    const save = vi.fn();
    const service = createUsersService({
      tx: {
        findOne: vi.fn().mockResolvedValue(userRow),
        save,
      },
    });

    for (const badUrl of [
      'javascript:alert(1)',
      'data:image/svg+xml;base64,PHN2Zz4=',
      'ftp://example.com/a.jpg',
    ]) {
      await expect(
        service.completeProfile('u-bad-avatar', Role.Client, {
          fullName: 'Khách Test',
          phone: '0912345678',
          gender: 'MALE',
          district: 'Quận Hải Châu, Đà Nẵng',
          avatarUrl: badUrl,
        }),
      ).rejects.toThrow(BadRequestException);
    }
    expect(save).not.toHaveBeenCalled();
  });

  it('saves clinicDistrict independently via completeProfile and returns it in getProfile', async () => {
    const userRow: Partial<User> = {
      id: 'u-exp-clinic',
      email: 'clinic@example.com',
      role: Role.Expert,
      fullName: 'BS. Clinic',
      phone: '0912345678',
      gender: 'MALE',
      careGoals: [],
      profileCompleted: false,
    };
    const savedExpert: Partial<ExpertProfile> = {
      id: 'ep-clinic',
      userId: 'u-exp-clinic',
      specialtyTier: 'PHYSIOTHERAPY',
      yearsOfExperience: 5,
      serviceMode: 'BOTH',
      idCardNumber: '046203000802',
      idCardFrontKey: 'front',
      idCardBackKey: 'back',
      district: 'Quận Hải Châu, Đà Nẵng',
      clinicDistrict: 'Quận Sơn Trà, Đà Nẵng',
      verificationStatus: 'PENDING',
    };
    const upsert = vi.fn().mockResolvedValue({});
    const service = createUsersService({
      usersFindOne: vi.fn().mockResolvedValue(userRow),
      expertFindOne: vi.fn().mockResolvedValue(savedExpert),
      tx: {
        findOne: vi.fn().mockResolvedValue(userRow),
        findOneOrFail: vi.fn().mockResolvedValue(savedExpert),
        upsert,
        delete: vi.fn().mockResolvedValue({}),
        create: vi.fn((_e, d) => d),
        save: vi.fn(async (_e, d) => (Array.isArray(d) ? d : d)),
      },
    });

    await service.completeProfile('u-exp-clinic', Role.Expert, {
      fullName: 'BS. Clinic',
      phone: '0912345678',
      gender: 'MALE',
      expertProfile: {
        specialtyTier: 'PHYSIOTHERAPY',
        yearsOfExperience: 5,
        serviceMode: 'BOTH',
        idCardNumber: '046203000802',
        idCardFrontKey: 'front',
        idCardBackKey: 'back',
        district: 'Quận Hải Châu, Đà Nẵng',
        clinicDistrict: 'Quận Sơn Trà, Đà Nẵng',
        credentials: [{ title: 'CCHN VLTL' }],
      },
    });

    expect(upsert).toHaveBeenCalledWith(
      ExpertProfile,
      expect.objectContaining({
        district: 'Quận Hải Châu, Đà Nẵng',
        clinicDistrict: 'Quận Sơn Trà, Đà Nẵng',
      }),
      ['userId'],
    );
    const profile = await service.getProfile('u-exp-clinic');
    expect(profile.expertProfile?.clinicDistrict).toBe('Quận Sơn Trà, Đà Nẵng');
  });

  it('syncs provider_applications.requested when EXPERT changes specialtyTier in completeProfile', async () => {
    const userRow: Partial<User> = {
      id: 'u-exp-tier',
      email: 'tier@example.com',
      role: Role.Expert,
      careGoals: [],
      profileCompleted: true,
    };
    const existingExpert: Partial<ExpertProfile> = {
      id: 'ep-tier',
      userId: 'u-exp-tier',
      specialtyTier: 'STRETCHING',
      yearsOfExperience: 3,
      serviceMode: 'BOTH',
      idCardNumber: '046203000803',
      idCardFrontKey: 'front',
      idCardBackKey: 'back',
      verificationStatus: 'APPROVED',
    };
    const update = vi.fn().mockResolvedValue({});
    const devicesRepo = { upsert: vi.fn() } as unknown as Repository<UserDevice>;
    const usersRepo = { findOne: vi.fn() } as unknown as Repository<User>;
    const expertProfilesRepo = {
      findOne: vi.fn(),
    } as unknown as Repository<ExpertProfile>;
    const expertCredentialsRepo = {
      find: vi.fn().mockResolvedValue([]),
    } as unknown as Repository<ExpertCredential>;
    const tx = {
      findOne: vi
        .fn()
        .mockImplementation(async (entity) =>
          entity === User ? userRow : existingExpert,
        ),
      find: vi.fn().mockResolvedValue([]),
      findOneBy: vi.fn().mockResolvedValue({
        id: 'spec-physio',
        name: 'Vật lý trị liệu',
      }),
      findOneOrFail: vi
        .fn()
        .mockResolvedValue({ ...existingExpert, specialtyTier: 'PHYSIOTHERAPY' }),
      upsert: vi.fn().mockResolvedValue({}),
      update,
      delete: vi.fn().mockResolvedValue({}),
      create: vi.fn((_e, d) => d),
      save: vi.fn(async (_e, d) => (Array.isArray(d) ? d : d)),
    };
    const db = {
      transaction: vi.fn(async (cb: (t: typeof tx) => Promise<unknown>) =>
        cb(tx),
      ),
    } as unknown as DataSource;
    const reviews = {
      lockProfileReview: vi.fn().mockResolvedValue({
        id: 'app-tier-1',
        status: 'DRAFT',
        version: 1,
        requested: ['spec-stretch'],
        approved: [],
      }),
      reopenForKyc: vi.fn().mockResolvedValue(undefined),
    } as unknown as ReviewService;

    const service = new UsersService(
      db,
      devicesRepo,
      usersRepo,
      expertProfilesRepo,
      expertCredentialsRepo,
      reviews,
    );

    await service.completeProfile('u-exp-tier', Role.Expert, {
      fullName: 'BS. Tier Switch',
      phone: '0912345678',
      gender: 'MALE',
      expertProfile: {
        specialtyTier: 'PHYSIOTHERAPY',
        yearsOfExperience: 3,
        serviceMode: 'BOTH',
        idCardNumber: '046203000803',
        idCardFrontKey: 'front',
        idCardBackKey: 'back',
        credentials: [{ title: 'CCHN VLTL' }],
      },
    });

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Application' }),
      'app-tier-1',
      { requested: ['spec-physio'], approved: [] },
    );
  });
});
