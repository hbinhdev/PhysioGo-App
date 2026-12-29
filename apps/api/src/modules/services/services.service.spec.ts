import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Role } from '../auth/entities/user.entity.js';
import { ServicesService } from './services.service.js';

describe('ServicesService', () => {
  let service: ServicesService;
  let packageRepo: Record<string, ReturnType<typeof vi.fn>>;
  let expertProfileRepo: Record<string, ReturnType<typeof vi.fn>>;

  const now = new Date('2026-12-24T08:00:00Z');

  beforeEach(() => {
    packageRepo = {
      find: vi.fn().mockResolvedValue([]),
      findOne: vi.fn(),
      create: vi.fn((data) => ({
        id: 'pkg-1',
        createdAt: now,
        updatedAt: now,
        isActive: true,
        ...data,
      })),
      save: vi.fn((entity) =>
        Promise.resolve({
          ...entity,
          createdAt: entity.createdAt ?? now,
          updatedAt: now,
        }),
      ),
      delete: vi.fn().mockResolvedValue({ affected: 1 }),
    };

    expertProfileRepo = {
      findOne: vi.fn().mockResolvedValue({
        id: 'ep-1',
        userId: 'expert-1',
        specialtyTier: 'STRETCHING',
        verificationStatus: 'APPROVED',
        acceptsHome: true,
        acceptsClinic: true,
      }),
      manager: {
        query: vi.fn().mockResolvedValue([{ ok: 1 }]),
      },
    } as never;

    service = new ServicesService(
      packageRepo as never,
      expertProfileRepo as never,
    );
  });

  it('rejects non-expert users from viewing or managing catalog', async () => {
    await expect(service.getMyCatalog('client-1', Role.Client)).rejects.toThrow(
      ForbiddenException,
    );

    await expect(
      service.createPackage('client-1', Role.Client, {
        name: 'Giãn cơ',
        durationMinutes: 60,
        clinicPriceVnd: 250000,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks package creation when expert profile is not APPROVED', async () => {
    expertProfileRepo.findOne.mockResolvedValueOnce({
      userId: 'expert-1',
      specialtyTier: 'STRETCHING',
      verificationStatus: 'PENDING',
    });

    await expect(
      service.createPackage('expert-1', Role.Expert, {
        name: 'Giãn cơ toàn thân',
        durationMinutes: 60,
        clinicPriceVnd: 300000,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks package creation when provider approval is expired or mismatched', async () => {
    (
      expertProfileRepo.manager as unknown as {
        query: ReturnType<typeof vi.fn>;
      }
    ).query.mockResolvedValueOnce([]);

    await expect(
      service.createPackage('expert-1', Role.Expert, {
        name: 'Giãn cơ toàn thân',
        durationMinutes: 60,
        clinicPriceVnd: 300000,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks package creation for unapproved specialty tier', async () => {
    await expect(
      service.createPackage('expert-1', Role.Expert, {
        name: 'Vật lý trị liệu cột sống',
        specialtyTier: 'PHYSIOTHERAPY',
        durationMinutes: 90,
        homePriceVnd: 500000,
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('rejects creating a package without either clinic or home price', async () => {
    await expect(
      service.createPackage('expert-1', Role.Expert, {
        name: 'Giãn cơ thể thao',
        durationMinutes: 60,
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('creates a service package using the approved specialty tier', async () => {
    const created = await service.createPackage('expert-1', Role.Expert, {
      name: '  Giãn cơ chuyên sâu  ',
      description: 'Thư giãn cơ vai gáy',
      durationMinutes: 90,
      clinicPriceVnd: 350000,
      homePriceVnd: 450000,
    });

    expect(created.name).toBe('Giãn cơ chuyên sâu');
    expect(created.specialtyTier).toBe('STRETCHING');
    expect(created.durationMinutes).toBe(90);
    expect(created.clinicPriceVnd).toBe(350000);
    expect(created.homePriceVnd).toBe(450000);
    expect(created.isActive).toBe(true);
  });

  it('prevents updating a package owned by another expert', async () => {
    packageRepo.findOne.mockResolvedValueOnce({
      id: 'pkg-other',
      userId: 'expert-2',
      name: 'Gói của người khác',
      specialtyTier: 'STRETCHING',
      durationMinutes: 60,
      clinicPriceVnd: 200000,
      homePriceVnd: null,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    await expect(
      service.updatePackage('expert-1', Role.Expert, 'pkg-other', {
        name: 'Sửa trộm',
      }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('does not reactivate a package from a previously approved tier', async () => {
    packageRepo.findOne.mockResolvedValueOnce({
      id: 'old',
      userId: 'expert-1',
      specialtyTier: 'PHYSIOTHERAPY',
      clinicPriceVnd: 200000,
      isActive: false,
      createdAt: now,
      updatedAt: now,
    });
    await expect(
      service.updatePackage('expert-1', Role.Expert, 'old', { isActive: true }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('updates package details and throws NotFoundException for missing id', async () => {
    packageRepo.findOne.mockResolvedValueOnce(null);
    await expect(
      service.updatePackage('expert-1', Role.Expert, 'missing-id', {
        isActive: false,
      }),
    ).rejects.toThrow(NotFoundException);

    packageRepo.findOne.mockResolvedValueOnce({
      id: 'pkg-1',
      userId: 'expert-1',
      name: 'Giãn cơ cơ bản',
      description: null,
      specialtyTier: 'STRETCHING',
      durationMinutes: 60,
      clinicPriceVnd: 250000,
      homePriceVnd: 350000,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    const updated = await service.updatePackage(
      'expert-1',
      Role.Expert,
      'pkg-1',
      {
        durationMinutes: 90,
        homePriceVnd: null,
        isActive: false,
      },
    );

    expect(updated.durationMinutes).toBe(90);
    expect(updated.clinicPriceVnd).toBe(250000);
    expect(updated.homePriceVnd).toBeNull();
    expect(updated.isActive).toBe(false);
  });

  it('deletes a package owned by the expert', async () => {
    packageRepo.findOne.mockResolvedValueOnce({
      id: 'pkg-1',
      userId: 'expert-1',
    });

    const res = await service.deletePackage('expert-1', Role.Expert, 'pkg-1');
    expect(res).toEqual({ deleted: true, id: 'pkg-1' });
    expect(packageRepo.delete).toHaveBeenCalledWith({ id: 'pkg-1' });
  });
});
