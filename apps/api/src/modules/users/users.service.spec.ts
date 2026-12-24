import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { DataSource, Repository } from 'typeorm';
import { Role, User } from '../auth/entities/user.entity.js';
import { ExpertAvailability } from './entities/expert-availability.entity.js';
import { ExpertCredential } from './entities/expert-credential.entity.js';
import { ExpertProfile } from './entities/expert-profile.entity.js';
import { DeviceType, UserDevice } from './entities/user-device.entity.js';
import { UsersService } from './users.service.js';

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
    expect(upsert).toHaveBeenCalledWith(
      ExpertAvailability,
      expect.objectContaining({
        userId: 'u-exp-1',
        dayOfWeek: 1,
        startTime: '09:00',
        endTime: '18:00',
      }),
      ['userId', 'dayOfWeek'],
    );
    expect(res.maxRadiusKm).toBe(15);
  });
});
