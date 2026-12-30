import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { hash } from 'argon2';
import {
  DataSource,
  EntityManager,
  MoreThan,
  QueryFailedError,
  Repository,
  type ObjectLiteral,
  type SelectQueryBuilder,
} from 'typeorm';
import type {
  ExpertAvailabilityConfig,
  UserProfileResponse,
} from '@app/shared';
import { LoginOtp } from '../auth/entities/otp.entity.js';
import { Session } from '../auth/entities/session.entity.js';
import {
  Role,
  User,
  UserStatus,
  effectiveStatus,
} from '../auth/entities/user.entity.js';
import { Application } from '../providers/entities/provider-applications.entity.js';
import { Specialty } from '../providers/entities/specialties.entity.js';
import { SPECIALTY_NAMES_BY_TIER } from '../providers/expert-approval.js';
import { ReviewService } from '../providers/review.service.js';
import { ExpertServicePackageEntity } from '../services/entities/expert-service-package.entity.js';
import { UploadsService } from '../uploads/uploads.service.js';
import type {
  AuditQuery,
  CreateAdminDto,
  PageDto,
  UsersQuery,
} from './dto/admin.dto.js';
import type { UpdateAvailabilityDto } from './dto/availability.dto.js';
import type { CompleteProfileDto } from './dto/complete-profile.dto.js';
import type { RegisterDeviceDto } from './dto/register-device.dto.js';
import { DEFAULT_WEEKLY_SLOTS } from './default-weekly-slots.js';
import { AuditLog } from './entities/audit-log.entity.js';
import { ExpertAvailability } from './entities/expert-availability.entity.js';
import { ExpertCredential } from './entities/expert-credential.entity.js';
import { ExpertProfile } from './entities/expert-profile.entity.js';
import { UserDevice } from './entities/user-device.entity.js';

type Actor = { id: string; sessionId: string };
type Operation = 'suspend' | 'ban' | 'reactivate' | 'revoke-sessions';

function view(u: User) {
  const status = effectiveStatus(u);
  return {
    id: u.id,
    email: u.email,
    role: u.role,
    status,
    createdAt: u.createdAt,
    suspendedUntil: status === UserStatus.Suspended ? u.suspendedUntil : null,
  };
}

async function page<T extends ObjectLiteral, R>(
  qb: SelectQueryBuilder<T>,
  q: PageDto,
  map: (row: T) => R,
) {
  const [rows, totalItems] = await qb
    .skip((q.page - 1) * q.limit)
    .take(q.limit)
    .getManyAndCount();
  return {
    success: true,
    data: rows.map(map),
    meta: {
      page: q.page,
      limit: q.limit,
      totalItems,
      totalPages: Math.ceil(totalItems / q.limit),
    },
  };
}

const statusSql = `CASE WHEN u.status='SUSPENDED' AND u."suspendedUntil" <= now() THEN 'ACTIVE' ELSE u.status END`;

function assertCoordinatePair(lat?: number | null, lng?: number | null): void {
  if (lat === undefined && lng === undefined) return;
  if (lat === null && lng === null) return;
  const hasLat = typeof lat === 'number' && Number.isFinite(lat);
  const hasLng = typeof lng === 'number' && Number.isFinite(lng);
  if (hasLat !== hasLng || (!hasLat && !hasLng)) {
    throw new BadRequestException(
      'Vui lòng cung cấp đồng thời cả vĩ độ (baseLat) và kinh độ (baseLng).',
    );
  }
}

@Injectable()
export class UsersService {
  constructor(
    private readonly db: DataSource,
    @InjectRepository(UserDevice)
    private readonly devicesRepo: Repository<UserDevice>,
    @InjectRepository(User)
    private readonly usersRepo: Repository<User>,
    @InjectRepository(ExpertProfile)
    private readonly expertProfilesRepo: Repository<ExpertProfile>,
    @InjectRepository(ExpertCredential)
    private readonly expertCredentialsRepo: Repository<ExpertCredential>,
    private readonly reviews: ReviewService,
    @Optional()
    private readonly uploadsService?: UploadsService,
  ) {}

  async registerDevice(userId: string, dto: RegisterDeviceDto) {
    await this.devicesRepo.upsert(
      {
        userId,
        fcmToken: dto.fcmToken,
        deviceType: dto.deviceType,
        lastActiveAt: new Date(),
      },
      ['fcmToken'],
    );
    return { ok: true, deviceType: dto.deviceType };
  }

  async getProfile(userId: string): Promise<UserProfileResponse> {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found');

    const expertProfile =
      user.role === Role.Expert
        ? await this.expertProfilesRepo.findOne({ where: { userId } })
        : null;

    const credentials = expertProfile
      ? await this.expertCredentialsRepo.find({
          where: { expertProfileId: expertProfile.id },
          order: { createdAt: 'ASC' },
        })
      : [];

    return this.formatProfile(user, expertProfile, credentials);
  }

  async completeProfile(
    userId: string,
    role: string,
    dto: CompleteProfileDto,
  ): Promise<UserProfileResponse> {
    if (role === Role.Expert && !dto.expertProfile) {
      throw new BadRequestException(
        'Expert profile details are required for EXPERT accounts',
      );
    }
    if (role === Role.Expert && dto.expertProfile) {
      assertCoordinatePair(
        dto.expertProfile.baseLat,
        dto.expertProfile.baseLng,
      );
    }
    if (
      role === Role.Client &&
      (!dto.district || dto.district.trim().length < 2)
    ) {
      throw new BadRequestException('District is required for CLIENT accounts');
    }

    return this.db.transaction(async (tx) => {
      const application =
        role === Role.Expert
          ? await this.reviews.lockProfileReview(tx, userId)
          : null;
      const user = await tx.findOne(User, {
        where: { id: userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!user) throw new NotFoundException('User not found');

      user.fullName = dto.fullName.trim();
      user.phone = dto.phone.trim();
      user.gender = dto.gender;
      if (dto.avatarUrl !== undefined) {
        const trimmedAvatarUrl = dto.avatarUrl.trim();
        if (/(^|\/)private(\/|$)/i.test(trimmedAvatarUrl)) {
          throw new BadRequestException(
            'Ảnh đại diện không được sử dụng đường dẫn tài liệu riêng tư.',
          );
        }
        if (trimmedAvatarUrl) {
          if (/^[a-z][a-z0-9+.-]*:/i.test(trimmedAvatarUrl)) {
            let parsedUrl: URL | null = null;
            try {
              parsedUrl = new URL(trimmedAvatarUrl);
            } catch {
              parsedUrl = null;
            }
            if (
              !parsedUrl ||
              (parsedUrl.protocol !== 'http:' &&
                parsedUrl.protocol !== 'https:')
            ) {
              throw new BadRequestException(
                'Đường dẫn ảnh đại diện phải là http(s) hoặc khóa lưu trữ công khai hợp lệ.',
              );
            }
          }
        }
        user.avatarUrl = trimmedAvatarUrl || null;
      }
      if (dto.district !== undefined) {
        user.district = dto.district.trim() || null;
      }
      if (dto.careGoals !== undefined) {
        user.careGoals = dto.careGoals;
      }
      user.profileCompleted = true;
      await tx.save(User, user);

      let savedExpert: ExpertProfile | null = null;
      let savedCreds: ExpertCredential[] = [];

      if (role === Role.Expert && dto.expertProfile) {
        const ep = dto.expertProfile;
        const existingExpert = await tx.findOne(ExpertProfile, {
          where: { userId },
        });
        let kycChanged = true;
        const needsReview =
          application &&
          ['APPROVED', 'IN_REVIEW', 'PENDING'].includes(application.status);
        if (
          existingExpert &&
          (existingExpert.verificationStatus === 'APPROVED' || needsReview)
        ) {
          const existingCreds = await tx.find(ExpertCredential, {
            where: { expertProfileId: existingExpert.id },
          });
          const normalizeCreds = (
            items: Array<{ title: string; fileKey?: string | null }>,
          ) =>
            items
              .map((c) => `${c.title.trim()}\0${(c.fileKey ?? '').trim()}`)
              .sort()
              .join('\n');
          kycChanged =
            existingExpert.specialtyTier !== ep.specialtyTier ||
            existingExpert.idCardNumber.trim() !== ep.idCardNumber.trim() ||
            existingExpert.idCardFrontKey.trim() !== ep.idCardFrontKey.trim() ||
            existingExpert.idCardBackKey.trim() !== ep.idCardBackKey.trim() ||
            normalizeCreds(existingCreds) !== normalizeCreds(ep.credentials);
        }
        if (kycChanged && application && needsReview) {
          await this.reviews.reopenForKyc(tx, userId, application);
        }
        if (
          existingExpert?.specialtyTier &&
          existingExpert.specialtyTier !== ep.specialtyTier
        ) {
          await tx.update(
            ExpertServicePackageEntity,
            {
              userId,
              specialtyTier: existingExpert.specialtyTier,
              isActive: true,
            },
            { isActive: false },
          );
          if (application) {
            const targetSpecialtyName =
              SPECIALTY_NAMES_BY_TIER[ep.specialtyTier][0];
            const matchingSpecialty = await tx.findOneBy(Specialty, {
              name: targetSpecialtyName,
            });
            if (matchingSpecialty) {
              await tx.update(Application, application.id, {
                requested: [matchingSpecialty.id],
                approved: [],
              });
            }
          }
        }
        const nextVerificationStatus =
          existingExpert?.verificationStatus === 'APPROVED' && !kycChanged
            ? 'APPROVED'
            : 'PENDING';

        const locationPatch = {
          ...(ep.baseLat !== undefined ? { baseLat: ep.baseLat } : {}),
          ...(ep.baseLng !== undefined ? { baseLng: ep.baseLng } : {}),
          ...(ep.baseAddress !== undefined
            ? { baseAddress: ep.baseAddress.trim() || null }
            : {}),
          ...(ep.clinicAddress !== undefined
            ? { clinicAddress: ep.clinicAddress.trim() || null }
            : {}),
          ...(ep.clinicDistrict !== undefined
            ? { clinicDistrict: ep.clinicDistrict.trim() || null }
            : {}),
          ...(ep.district !== undefined
            ? { district: ep.district.trim() || null }
            : {}),
        };
        await tx.upsert(
          ExpertProfile,
          {
            userId,
            specialtyTier: ep.specialtyTier,
            yearsOfExperience: ep.yearsOfExperience,
            serviceMode: ep.serviceMode,
            acceptsHome: ep.serviceMode !== 'CLINIC',
            acceptsClinic: ep.serviceMode !== 'HOME',
            idCardNumber: ep.idCardNumber.trim(),
            idCardFrontKey: ep.idCardFrontKey.trim(),
            idCardBackKey: ep.idCardBackKey.trim(),
            bio: ep.bio?.trim() || null,
            ...locationPatch,
            verificationStatus: nextVerificationStatus,
          },
          ['userId'],
        );

        savedExpert = await tx.findOneOrFail(ExpertProfile, {
          where: { userId },
        });

        await tx.delete(ExpertCredential, {
          expertProfileId: savedExpert.id,
        });

        const toInsert = ep.credentials.map((cred) =>
          tx.create(ExpertCredential, {
            expertProfileId: savedExpert!.id,
            title: cred.title.trim(),
            fileKey: cred.fileKey?.trim() || null,
          }),
        );
        savedCreds = await tx.save(ExpertCredential, toInsert);
      }

      return this.formatProfile(user, savedExpert, savedCreds);
    });
  }

  private formatProfile(
    user: User,
    expertProfile: ExpertProfile | null,
    credentials: ExpertCredential[],
  ): UserProfileResponse {
    return {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName ?? null,
      phone: user.phone ?? null,
      gender: user.gender ?? null,
      avatarUrl: user.avatarUrl ?? null,
      district: user.district ?? null,
      careGoals: Array.isArray(user.careGoals) ? user.careGoals : [],
      profileCompleted: Boolean(user.profileCompleted),
      expertProfile: expertProfile
        ? {
            id: expertProfile.id,
            specialtyTier: expertProfile.specialtyTier,
            yearsOfExperience: expertProfile.yearsOfExperience,
            serviceMode: expertProfile.serviceMode,
            idCardNumber: expertProfile.idCardNumber,
            idCardFrontKey: expertProfile.idCardFrontKey,
            idCardBackKey: expertProfile.idCardBackKey,
            idCardFrontUrl:
              this.uploadsService?.getSignedReadUrl(
                expertProfile.idCardFrontKey,
              ) ?? null,
            idCardBackUrl:
              this.uploadsService?.getSignedReadUrl(
                expertProfile.idCardBackKey,
              ) ?? null,
            bio: expertProfile.bio ?? undefined,
            baseLat: expertProfile.baseLat ?? undefined,
            baseLng: expertProfile.baseLng ?? undefined,
            baseAddress: expertProfile.baseAddress ?? undefined,
            clinicAddress: expertProfile.clinicAddress ?? undefined,
            clinicDistrict: expertProfile.clinicDistrict ?? undefined,
            district: expertProfile.district ?? undefined,
            verificationStatus: expertProfile.verificationStatus,
            credentials: credentials.map((c) => ({
              id: c.id,
              title: c.title,
              fileKey: c.fileKey ?? undefined,
              fileUrl: c.fileKey
                ? (this.uploadsService?.getSignedReadUrl(c.fileKey) ?? null)
                : null,
            })),
          }
        : null,
    };
  }

  private assertExpertRole(role: string) {
    if (role !== Role.Expert && role !== Role.Provider) {
      throw new ForbiddenException(
        'Only expert accounts can configure availability',
      );
    }
  }

  async getAvailability(
    userId: string,
    role: string,
  ): Promise<ExpertAvailabilityConfig> {
    this.assertExpertRole(role);

    const [profile, rows] = await Promise.all([
      this.expertProfilesRepo.findOne({ where: { userId } }),
      this.db.getRepository(ExpertAvailability).find({
        where: { userId },
        order: { dayOfWeek: 'ASC' },
      }),
    ]);

    const byDay = new Map(rows.map((r) => [r.dayOfWeek, r]));
    const weeklySlots = DEFAULT_WEEKLY_SLOTS.map((fallback) => {
      const existing = byDay.get(fallback.dayOfWeek);
      if (!existing) return { ...fallback };
      return {
        dayOfWeek: existing.dayOfWeek,
        enabled: existing.enabled,
        startTime: existing.startTime,
        endTime: existing.endTime,
        serviceMode: existing.serviceMode,
      };
    });

    return {
      acceptsHome: profile?.acceptsHome ?? true,
      acceptsClinic: profile?.acceptsClinic ?? true,
      maxRadiusKm: profile?.maxRadiusKm ?? 10,
      freeTravelRadiusKm: profile?.freeTravelRadiusKm ?? 3,
      extraKmFeeVnd: profile?.extraKmFeeVnd ?? 15000,
      bufferMinutes: profile?.bufferMinutes ?? 15,
      baseLat: profile?.baseLat ?? null,
      baseLng: profile?.baseLng ?? null,
      baseAddress: profile?.baseAddress ?? null,
      clinicAddress: profile?.clinicAddress ?? null,
      clinicDistrict: profile?.clinicDistrict ?? null,
      district: profile?.district ?? null,
      weeklySlots,
    };
  }

  async updateAvailability(
    userId: string,
    role: string,
    dto: UpdateAvailabilityDto,
  ): Promise<ExpertAvailabilityConfig> {
    this.assertExpertRole(role);
    assertCoordinatePair(dto.baseLat, dto.baseLng);

    if (!dto.acceptsHome && !dto.acceptsClinic) {
      throw new BadRequestException(
        'Phải bật ít nhất một hình thức nhận khách (Tại nhà hoặc Tại phòng).',
      );
    }

    const seenDays = new Set<number>();
    for (const slot of dto.weeklySlots) {
      if (seenDays.has(slot.dayOfWeek)) {
        throw new BadRequestException('Trùng lặp thứ trong lịch làm việc.');
      }
      seenDays.add(slot.dayOfWeek);
      if (slot.enabled && slot.startTime >= slot.endTime) {
        throw new BadRequestException('Giờ kết thúc phải lớn hơn giờ bắt đầu.');
      }
    }

    const derivedMode =
      dto.acceptsHome && dto.acceptsClinic
        ? 'BOTH'
        : dto.acceptsHome
          ? 'HOME'
          : 'CLINIC';

    await this.db.transaction(async (tx) => {
      const profile = await tx.findOne(ExpertProfile, { where: { userId } });
      if (!profile) {
        throw new BadRequestException(
          'Vui lòng hoàn tất hồ sơ chuyên gia trước khi cấu hình lịch.',
        );
      }

      const nextFreeTravelRadius =
        dto.freeTravelRadiusKm !== undefined
          ? Math.min(dto.freeTravelRadiusKm, dto.maxRadiusKm)
          : typeof profile.freeTravelRadiusKm === 'number' &&
              profile.freeTravelRadiusKm > dto.maxRadiusKm
            ? dto.maxRadiusKm
            : undefined;

      const locationPatch = {
        ...(nextFreeTravelRadius !== undefined
          ? { freeTravelRadiusKm: nextFreeTravelRadius }
          : {}),
        ...(dto.baseLat !== undefined ? { baseLat: dto.baseLat } : {}),
        ...(dto.baseLng !== undefined ? { baseLng: dto.baseLng } : {}),
        ...(dto.baseAddress !== undefined
          ? { baseAddress: dto.baseAddress?.trim() || null }
          : {}),
        ...(dto.clinicAddress !== undefined
          ? { clinicAddress: dto.clinicAddress?.trim() || null }
          : {}),
        ...(dto.clinicDistrict !== undefined
          ? { clinicDistrict: dto.clinicDistrict?.trim() || null }
          : {}),
        ...(dto.district !== undefined
          ? { district: dto.district?.trim() || null }
          : {}),
      };

      await tx.update(
        ExpertProfile,
        { userId },
        {
          acceptsHome: dto.acceptsHome,
          acceptsClinic: dto.acceptsClinic,
          maxRadiusKm: dto.maxRadiusKm,
          extraKmFeeVnd: dto.extraKmFeeVnd,
          bufferMinutes: dto.bufferMinutes,
          serviceMode: derivedMode,
          ...locationPatch,
        },
      );

      if (dto.weeklySlots.length > 0) {
        await tx.upsert(
          ExpertAvailability,
          dto.weeklySlots.map((slot) => ({
            userId,
            dayOfWeek: slot.dayOfWeek,
            enabled: slot.enabled,
            startTime: slot.startTime,
            endTime: slot.endTime,
            serviceMode: slot.serviceMode,
          })),
          ['userId', 'dayOfWeek'],
        );
      }
    });

    return this.getAvailability(userId, role);
  }

  list(q: UsersQuery, role = q.role) {
    const qb = this.db.getRepository(User).createQueryBuilder('u');
    if (role) qb.andWhere('u.role=:role', { role });
    if (q.status) qb.andWhere(statusSql + ' = :status', { status: q.status });
    if (q.search)
      qb.andWhere('strpos(lower(u.email),lower(:term))>0', {
        term: q.search.trim(),
      });
    return page(
      qb
        .orderBy(q.sortBy === 'email' ? 'u.email' : 'u.createdAt', q.sortOrder)
        .addOrderBy('u.id', 'ASC'),
      q,
      view,
    );
  }

  private async find(id: string) {
    const user = await this.db.getRepository(User).findOneBy({ id });
    if (!user) throw new NotFoundException('USER_NOT_FOUND');
    return user;
  }

  async detail(id: string) {
    return { success: true, data: view(await this.find(id)) };
  }

  async sessions(id: string, q: PageDto) {
    await this.find(id);
    return page(
      this.db
        .getRepository(Session)
        .createQueryBuilder('s')
        .select(['s.id', 's.verifiedAt', 's.expiresAt'])
        .where('s."userId" = :id AND s."expiresAt" > now()', { id })
        .orderBy('s.expiresAt', q.sortOrder)
        .addOrderBy('s.id', 'ASC'),
      q,
      (s) => s,
    );
  }

  logs(q: AuditQuery) {
    const qb = this.db.getRepository(AuditLog).createQueryBuilder('a');
    for (const field of ['action', 'targetId', 'actorId'] as const)
      if (q[field])
        qb.andWhere('a.' + field + ' = :' + field, { [field]: q[field] });
    return page(
      qb.orderBy('a.createdAt', q.sortOrder).addOrderBy('a.id', 'ASC'),
      q,
      (a) => a,
    );
  }

  async log(id: string) {
    const data = await this.db.getRepository(AuditLog).findOneBy({ id });
    if (!data) throw new NotFoundException('AUDIT_NOT_FOUND');
    return { success: true, data };
  }

  private async authorize(tx: EntityManager, actor: Actor) {
    // Serialize account mutations so concurrent admins cannot lock one another out.
    await tx.query('SELECT pg_advisory_xact_lock(1797400000)');
    const admin = await tx.findOneBy(User, { id: actor.id, role: Role.Admin });
    const session = await tx.findOneBy(Session, {
      id: actor.sessionId,
      userId: actor.id,
      expiresAt: MoreThan(new Date()),
    });
    if (!admin || effectiveStatus(admin) !== UserStatus.Active || !session)
      throw new UnauthorizedException();
    return session;
  }

  private recent(s: Session) {
    if (!s.verifiedAt || Date.now() - s.verifiedAt.getTime() > 300000)
      throw new ForbiddenException('RECENT_OTP_REQUIRED');
  }

  async create(actor: Actor, dto: CreateAdminDto) {
    const passwordHash = await hash(dto.password);
    try {
      return await this.db.transaction(async (tx) => {
        this.recent(await this.authorize(tx, actor));
        const user = await tx.save(
          User,
          tx.create(User, {
            email: dto.email.toLowerCase(),
            role: Role.Admin,
            passwordHash,
            status: UserStatus.Active,
          }),
        );
        await tx.insert(AuditLog, {
          actorId: actor.id,
          targetId: user.id,
          action: 'ADMIN_CREATED',
          newStatus: user.status,
        });
        return { success: true, data: view(user) };
      });
    } catch (e) {
      if (
        e instanceof QueryFailedError &&
        Reflect.get(e.driverError, 'code') === '23505'
      )
        throw new ConflictException('EMAIL_EXISTS');
      throw e;
    }
  }

  async mutate(
    actor: Actor,
    id: string,
    op: Operation,
    reason: string,
    until?: string,
  ) {
    return this.db.transaction(async (tx) => {
      const session = await this.authorize(tx, actor);
      const user = await tx.findOne(User, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!user) throw new NotFoundException('USER_NOT_FOUND');
      if (user.id === actor.id && op !== 'revoke-sessions')
        throw new ForbiddenException('SELF_CHANGE_FORBIDDEN');
      if (user.role === Role.Admin) this.recent(session);
      const previousStatus = effectiveStatus(user);
      if (op === 'suspend' || op === 'ban') {
        if (
          previousStatus !== UserStatus.Active &&
          !(previousStatus === UserStatus.Suspended && op === 'ban')
        )
          throw new ConflictException('INVALID_STATUS');
        const expiry = until ? new Date(until) : null;
        if (op === 'suspend' && (!expiry || !(expiry.getTime() > Date.now())))
          throw new BadRequestException('INVALID_EXPIRY');
        user.status = op === 'ban' ? UserStatus.Banned : UserStatus.Suspended;
        user.suspendedUntil = expiry;
      } else if (op === 'reactivate') {
        if (
          previousStatus !== UserStatus.Suspended &&
          previousStatus !== UserStatus.Banned
        )
          throw new ConflictException('INVALID_STATUS');
        user.status = UserStatus.Active;
        user.suspendedUntil = null;
      }
      if (op !== 'revoke-sessions')
        await tx.update(User, user.id, {
          status: user.status,
          suspendedUntil: user.suspendedUntil,
          active: user.status === UserStatus.Active,
        });
      await tx.delete(LoginOtp, { userId: user.id });
      const removed = await tx.delete(Session, { userId: user.id });
      const actions = {
        suspend: 'USER_SUSPENDED',
        ban: 'USER_BANNED',
        reactivate: 'USER_REACTIVATED',
        'revoke-sessions': 'SESSIONS_REVOKED',
      };
      await tx.insert(AuditLog, {
        actorId: actor.id,
        targetId: user.id,
        action: actions[op],
        reason: reason.trim(),
        previousStatus,
        newStatus: effectiveStatus(user),
        suspendedUntil: view(user).suspendedUntil,
      });
      return {
        success: true,
        data: { ...view(user), revokedSessions: removed.affected ?? 0 },
      };
    });
  }
}
