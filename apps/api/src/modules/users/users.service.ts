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
  WeeklyScheduleSlot,
} from '@app/shared';
import { LoginOtp } from '../auth/entities/otp.entity.js';
import { Session } from '../auth/entities/session.entity.js';
import {
  Role,
  User,
  UserStatus,
  effectiveStatus,
} from '../auth/entities/user.entity.js';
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

const DEFAULT_WEEKLY_SLOTS: WeeklyScheduleSlot[] = [1, 2, 3, 4, 5, 6, 0].map(
  (dayOfWeek) => ({
    dayOfWeek,
    enabled: dayOfWeek !== 0,
    startTime: '08:00',
    endTime: '17:30',
    serviceMode: 'BOTH',
  }),
);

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
    if (
      role === Role.Client &&
      (!dto.district || dto.district.trim().length < 2)
    ) {
      throw new BadRequestException('District is required for CLIENT accounts');
    }

    return this.db.transaction(async (tx) => {
      const user = await tx.findOne(User, { where: { id: userId } });
      if (!user) throw new NotFoundException('User not found');

      user.fullName = dto.fullName.trim();
      user.phone = dto.phone.trim();
      user.gender = dto.gender;
      if (dto.avatarUrl !== undefined) {
        user.avatarUrl = dto.avatarUrl.trim() || null;
      }
      user.district = dto.district?.trim() || null;
      user.careGoals = dto.careGoals ?? [];
      user.profileCompleted = true;
      await tx.save(User, user);

      let savedExpert: ExpertProfile | null = null;
      let savedCreds: ExpertCredential[] = [];

      if (role === Role.Expert && dto.expertProfile) {
        const ep = dto.expertProfile;
        await tx.upsert(
          ExpertProfile,
          {
            userId,
            specialtyTier: ep.specialtyTier,
            yearsOfExperience: ep.yearsOfExperience,
            serviceMode: ep.serviceMode,
            idCardNumber: ep.idCardNumber.trim(),
            idCardFrontKey: ep.idCardFrontKey.trim(),
            idCardBackKey: ep.idCardBackKey.trim(),
            bio: ep.bio?.trim() || null,
            verificationStatus: 'PENDING',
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
      extraKmFeeVnd: profile?.extraKmFeeVnd ?? 15000,
      bufferMinutes: profile?.bufferMinutes ?? 15,
      weeklySlots,
    };
  }

  async updateAvailability(
    userId: string,
    role: string,
    dto: UpdateAvailabilityDto,
  ): Promise<ExpertAvailabilityConfig> {
    this.assertExpertRole(role);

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
        throw new BadRequestException(
          'Giờ kết thúc phải lớn hơn giờ bắt đầu.',
        );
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
        },
      );

      for (const slot of dto.weeklySlots) {
        await tx.upsert(
          ExpertAvailability,
          {
            userId,
            dayOfWeek: slot.dayOfWeek,
            enabled: slot.enabled,
            startTime: slot.startTime,
            endTime: slot.endTime,
            serviceMode: slot.serviceMode,
          },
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
