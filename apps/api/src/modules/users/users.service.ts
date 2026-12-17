import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  DataSource,
  EntityManager,
  MoreThan,
  QueryFailedError,
  type SelectQueryBuilder,
  type ObjectLiteral,
} from 'typeorm';
import { hash } from 'argon2';
import {
  User,
  Role,
  UserStatus,
  effectiveStatus,
} from '../auth/entities/user.entity.js';
import { Session } from '../auth/entities/session.entity.js';
import { LoginOtp } from '../auth/entities/otp.entity.js';
import { AuditLog } from './entities/audit-log.entity.js';
import type {
  PageDto,
  UsersQuery,
  AuditQuery,
  CreateAdminDto,
} from './dto/admin.dto.js';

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
@Injectable()
export class UsersService {
  constructor(private db: DataSource) {}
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
