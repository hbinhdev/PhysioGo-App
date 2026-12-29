import { describe, expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import { Role, User, UserStatus } from '../auth/entities/user.entity.js';
import { ExpertProfile } from '../users/entities/expert-profile.entity.js';
import { Application } from './entities/provider-applications.entity.js';
import { Document } from './entities/provider-documents.entity.js';
import { Provider } from './entities/providers.entity.js';
import { Specialty } from './entities/specialties.entity.js';
import type { DocumentStorage } from './document-storage.js';
import { ProvidersService } from './providers.service.js';
import { ReviewService } from './review.service.js';

function createReviewSetup(
  initialStatus: string,
  operation: 'PAUSED' | 'ACTIVE' = 'PAUSED',
  options?: {
    expertTier?: 'STRETCHING' | 'PHYSIOTHERAPY' | null;
    requested?: string[];
    specialties?: Array<{ id: string; name: string; requiresCertificate: boolean }>;
  },
) {
  const update = vi.fn().mockResolvedValue({});
  const requested = options?.requested ?? ['spec-1'];
  const specialties = options?.specialties ?? [
    { id: 'spec-1', name: 'Giãn cơ thể thao', requiresCertificate: false },
  ];
  const expertTier =
    options?.expertTier === undefined ? 'STRETCHING' : options.expertTier;
  const tx = {
    findOne: vi.fn().mockResolvedValue({
      id: 'app-1',
      providerId: 'prov-1',
      status: initialStatus,
      version: 1,
      reviewerId: 'admin-1',
      requested,
      approved: [],
      required: [],
    }),
    findOneOrFail: vi.fn().mockResolvedValue({
      id: 'prov-1',
      userId: 'u-prov-1',
      type: 'INDIVIDUAL',
      operation,
      version: 1,
    }),
    findOneBy: vi.fn().mockImplementation(async (entity) => {
      if (entity === ExpertProfile && expertTier) {
        return { userId: 'u-prov-1', specialtyTier: expertTier };
      }
      return null;
    }),
    findBy: vi.fn().mockImplementation(async (entity) => {
      if (entity === Document) {
        return [
          {
            id: 'd-1',
            kind: 'IDENTITY_FRONT',
            status: 'APPROVED',
            expiresAt: null,
          },
          {
            id: 'd-2',
            kind: 'IDENTITY_BACK',
            status: 'APPROVED',
            expiresAt: null,
          },
        ];
      }
      if (entity === Specialty) {
        return specialties;
      }
      return [];
    }),
    update,
    save: vi.fn().mockResolvedValue({ id: 'evt-1' }),
    insert: vi.fn().mockResolvedValue({}),
  };

  const db = {
    transaction: vi.fn(async (cb: (m: typeof tx) => Promise<unknown>) => cb(tx)),
  } as unknown as DataSource;

  const providers = {
    active: vi.fn().mockResolvedValue(undefined),
  } as unknown as ProvidersService;

  const storage = {} as unknown as DocumentStorage;
  const reviewService = new ReviewService(db, providers, storage);

  return { reviewService, update };
}

describe('Dual model sync (R-01: providers -> expert_profiles)', () => {
  it('sets ExpertProfile.verificationStatus=APPROVED when application is APPROVED and provider is not SUSPENDED', async () => {
    const { reviewService, update } = createReviewSetup('IN_REVIEW', 'PAUSED');
    await reviewService.run('admin-1', 'app-1', {
      action: 'APPROVED',
      data: { version: 1, approvedSpecialtyIds: ['spec-1'] },
    });
    expect(update).toHaveBeenCalledWith(
      ExpertProfile,
      { userId: 'u-prov-1' },
      { verificationStatus: 'APPROVED' },
    );
  });

  it('keeps ExpertProfile.verificationStatus=PENDING when application is APPROVED while provider is SUSPENDED', async () => {
    const { reviewService, update } = createReviewSetup(
      'IN_REVIEW',
      'SUSPENDED' as 'PAUSED',
    );
    await reviewService.run('admin-1', 'app-1', {
      action: 'APPROVED',
      data: { version: 1, approvedSpecialtyIds: ['spec-1'] },
    });
    expect(update).toHaveBeenCalledWith(
      ExpertProfile,
      { userId: 'u-prov-1' },
      { verificationStatus: 'PENDING' },
    );
  });

  it('sets ExpertProfile.verificationStatus=REJECTED when application is REJECTED', async () => {
    const { reviewService, update } = createReviewSetup('IN_REVIEW', 'PAUSED');
    await reviewService.run('admin-1', 'app-1', {
      action: 'REJECTED',
      data: { version: 1, reason: 'Giấy tờ không hợp lệ' },
    });
    expect(update).toHaveBeenCalledWith(
      ExpertProfile,
      { userId: 'u-prov-1' },
      { verificationStatus: 'REJECTED' },
    );
  });

  it.each(['NEEDS_UPDATE', 'REOPEN'] as const)(
    'sets ExpertProfile.verificationStatus=PENDING on %s',
    async (action) => {
      const { reviewService, update } = createReviewSetup(
        action === 'REOPEN' ? 'APPROVED' : 'IN_REVIEW',
        action === 'REOPEN' ? 'ACTIVE' : 'PAUSED',
      );
      if (action === 'NEEDS_UPDATE') {
        await reviewService.run('admin-1', 'app-1', {
          action: 'NEEDS_UPDATE',
          data: {
            version: 1,
            reason: 'Bổ sung ảnh rõ nét',
            requiredDocuments: ['IDENTITY_FRONT'],
          },
        });
      } else {
        await reviewService.run('admin-1', 'app-1', {
          action: 'REOPEN',
          data: { version: 1, reason: 'Xác minh lại' },
        });
      }
      expect(update).toHaveBeenCalledWith(
        ExpertProfile,
        { userId: 'u-prov-1' },
        { verificationStatus: 'PENDING' },
      );
    },
  );

  it('syncs ExpertProfile.verificationStatus on ProvidersService.operation suspend and resume', async () => {
    const runOp = async (suspend: boolean) => {
      const update = vi.fn().mockResolvedValue({});
      const tx = {
        findOne: vi.fn().mockImplementation(async (entity) => {
          if (entity === Provider) {
            return {
              id: 'prov-1',
              userId: 'u-prov-1',
              type: 'INDIVIDUAL',
              operation: suspend ? 'ACTIVE' : 'SUSPENDED',
              version: 1,
            };
          }
          if (entity === User) {
            return {
              id: 'u-prov-1',
              role: Role.Provider,
              status: UserStatus.Active,
              active: true,
              suspendedUntil: null,
            };
          }
          return null;
        }),
        findOneBy: vi.fn().mockImplementation(async (entity) => {
          if (entity === Application) {
            return {
              id: 'app-1',
              providerId: 'prov-1',
              status: 'APPROVED',
              approved: ['spec-1'],
            };
          }
          return null;
        }),
        findBy: vi.fn().mockImplementation(async (entity) => {
          if (entity === Document) {
            return [
              {
                id: 'd-1',
                kind: 'IDENTITY_FRONT',
                status: 'APPROVED',
                expiresAt: null,
              },
              {
                id: 'd-2',
                kind: 'IDENTITY_BACK',
                status: 'APPROVED',
                expiresAt: null,
              },
            ];
          }
          if (entity === Specialty) {
            return [{ id: 'spec-1', name: 'Other', requiresCertificate: false }];
          }
          return [];
        }),
        update,
        insert: vi.fn().mockResolvedValue({}),
      };
      const db = {
        transaction: vi.fn(async (cb: (m: typeof tx) => Promise<unknown>) =>
          cb(tx),
        ),
      } as unknown as DataSource;
      const service = new ProvidersService(db);
      await service.operation(
        'admin-1',
        'prov-1',
        { version: 1, reason: 'Ops test' },
        suspend,
      );
      return update;
    };

    const suspendUpdate = await runOp(true);
    expect(suspendUpdate).toHaveBeenCalledWith(
      ExpertProfile,
      { userId: 'u-prov-1' },
      { verificationStatus: 'PENDING' },
    );

    const resumeUpdate = await runOp(false);
    expect(resumeUpdate).toHaveBeenCalledWith(
      ExpertProfile,
      { userId: 'u-prov-1' },
      { verificationStatus: 'APPROVED' },
    );
  });

  it('rejects approving mismatched or unmapped specialties for EXPERT profiles', async () => {
    const { reviewService, update } = createReviewSetup('IN_REVIEW', 'PAUSED', {
      expertTier: 'STRETCHING',
      requested: ['s-stretch', 's-physio', 's-other'],
      specialties: [
        { id: 's-stretch', name: 'Giãn cơ thể thao', requiresCertificate: false },
        { id: 's-physio', name: 'Vật lý trị liệu', requiresCertificate: false },
        { id: 's-other', name: 'Other', requiresCertificate: false },
      ],
    });

    await expect(
      reviewService.run('admin-1', 'app-1', {
        action: 'APPROVED',
        data: { version: 1, approvedSpecialtyIds: ['s-stretch', 's-physio'] },
      }),
    ).rejects.toThrow('SPECIALTY_TIER_MISMATCH');
    await expect(
      reviewService.run('admin-1', 'app-1', {
        action: 'APPROVED',
        data: { version: 1, approvedSpecialtyIds: ['s-other'] },
      }),
    ).rejects.toThrow('SPECIALTY_TIER_MISMATCH');
    expect(update).not.toHaveBeenCalled();
  });
});
