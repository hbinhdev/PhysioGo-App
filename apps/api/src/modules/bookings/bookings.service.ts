import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import {
  DataSource,
  EntityManager,
  QueryFailedError,
  LessThan,
  MoreThan,
  Not,
  In,
} from 'typeorm';
import { createHash } from 'node:crypto';
import {
  User,
  Role,
  effectiveStatus,
  UserStatus,
} from '../auth/entities/user.entity.js';
import { Application } from '../providers/entities/provider-applications.entity.js';
import { Provider } from '../providers/entities/providers.entity.js';
import { Document } from '../providers/entities/provider-documents.entity.js';
import { AuditLog } from '../users/entities/audit-log.entity.js';
import { Shift, Booking, BookingEvent } from './entities/booking.entity.js';
import type {
  DayQuery,
  ShiftDto,
  CreateDto,
  MoveDto,
  CancelDto,
  EventDto,
} from './dto/booking.dto.js';
const minute = 60000;
const lock = { mode: 'pessimistic_read' } as const;
function slot(s: Shift, start: Date) {
  const end = new Date(+start + s.duration * minute);
  return {
    shiftId: s.id,
    providerId: s.providerId,
    specialtyId: s.specialtyId,
    staff: s.staff,
    bed: s.bed,
    price: s.price,
    start,
    end,
    blockedUntil: new Date(+end + s.buffer * minute),
  };
}
@Injectable()
export class BookingsService {
  constructor(private db: DataSource) {}
  private async account(tx: EntityManager, id: string, role: Role) {
    const u = await tx.findOne(User, { where: { id, role }, lock });
    if (!u || effectiveStatus(u) !== UserStatus.Active)
      throw new ConflictException('ACCOUNT_UNAVAILABLE');
  }
  private async eligibility(tx: EntityManager, providerId: string) {
    const a = await tx.findOne(Application, { where: { providerId }, lock });
    const p = await tx.findOne(Provider, { where: { id: providerId }, lock });
    if (!p || !a) throw new NotFoundException();
    if (p.operation !== 'ACTIVE' || a.status !== 'APPROVED')
      throw new ConflictException('PROVIDER_UNAVAILABLE');
    await this.account(tx, p.userId, Role.Provider);
    const docs = await tx.findBy(Document, {
      applicationId: a.id,
      status: 'APPROVED',
    });
    const until = Math.min(
      Infinity,
      ...docs.map((d) => d.expiresAt?.getTime() ?? Infinity),
    );
    return (s: Pick<Shift, 'specialtyId' | 'end'>) =>
      a.approved.includes(s.specialtyId) && +s.end < until;
  }
  shift(actorId: string, d: ShiftDto) {
    return this.db.transaction(async (tx) => {
      const start = new Date(d.start),
        end = new Date(d.end);
      if (
        !Number.isFinite(+end - +start) ||
        +end <= Date.now() ||
        +end - +start < (d.duration + d.buffer) * minute ||
        +end - +start > 86400000
      )
        throw new BadRequestException('INVALID_SHIFT');
      if (
        !(await this.eligibility(tx, d.providerId))({
          specialtyId: d.specialtyId,
          end,
        })
      )
        throw new ConflictException('NOT_ELIGIBLE');
      return tx.save(Shift, {
        providerId: d.providerId,
        specialtyId: d.specialtyId,
        staff: d.staff,
        bed: d.bed,
        duration: d.duration,
        buffer: d.buffer,
        price: d.price,
        start,
        end,
        actorId,
        closed: false,
      });
    });
  }
  close(id: string, actorId: string) {
    return this.db.transaction(async (tx) => {
      const s = await tx.findOne(Shift, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!s) throw new NotFoundException();
      if (!s.closed) {
        await tx.update(Shift, id, { closed: true });
        await tx.insert(AuditLog, {
          actorId,
          targetId: id,
          action: 'BOOKING_SHIFT_CLOSED',
        });
      }
      s.closed = true;
      return s;
    });
  }
  day(q: DayQuery, view: 'bookings' | 'shifts' | 'slots') {
    return this.db.transaction('REPEATABLE READ', async (tx) => {
      const from = new Date(q.date + 'T00:00:00+07:00'),
        to = new Date(+from + 86400000);
      const providerId = q.providerId;
      const filter = {
        providerId,
        ...(q.staff ? { staff: q.staff } : {}),
        ...(q.specialtyId ? { specialtyId: q.specialtyId } : {}),
      };
      if (view === 'shifts')
        return tx.find(Shift, {
          where: { ...filter, start: LessThan(to), end: MoreThan(from) },
          order: { start: 'ASC' },
        });
      if (view === 'bookings')
        return tx.find(Booking, {
          where: { ...filter, start: LessThan(to), end: MoreThan(from) },
          order: { start: 'ASC' },
        });
      const valid = await this.eligibility(tx, providerId);
      const shifts = await tx.findBy(Shift, {
        ...filter,
        closed: false,
        start: LessThan(to),
        end: MoreThan(from),
      });
      const busy = await tx.findBy(Booking, {
        providerId,
        status: Not(In(['CANCELLED', 'NO_SHOW'])),
        start: LessThan(new Date(+to + 86400000)),
        blockedUntil: MoreThan(from),
      });
      const slots: ReturnType<typeof slot>[] = [];
      for (const s of shifts.filter(valid)) {
        const step = (s.duration + s.buffer) * minute;
        for (let t = +s.start; t + step <= +s.end && t < +to; t += step) {
          if (t < +from || t <= Date.now()) continue;
          if (
            !busy.some(
              (b) =>
                (b.staff === s.staff || b.bed === s.bed) &&
                +b.start < t + step &&
                +b.blockedUntil > t,
            )
          )
            slots.push(slot(s, new Date(t)));
        }
      }
      return slots.sort((a, b) => +a.start - +b.start);
    });
  }
  private async reserve(
    tx: EntityManager,
    d: CreateDto | MoveDto,
    customerId: string,
  ) {
    const s = await tx.findOne(Shift, {
      where: { id: d.shiftId, closed: false },
      lock,
    });
    if (!s) throw new ConflictException('SHIFT_UNAVAILABLE');
    const start = new Date(d.start),
      values = slot(s, start);
    if (
      !Number.isFinite(+start) ||
      +start <= Date.now() ||
      start < s.start ||
      values.blockedUntil > s.end ||
      (+start - +s.start) % ((s.duration + s.buffer) * minute) !== 0
    )
      throw new ConflictException('INVALID_SLOT');
    if (!(await this.eligibility(tx, s.providerId))(s))
      throw new ConflictException('NOT_ELIGIBLE');
    await this.account(tx, customerId, Role.Customer);
    return values;
  }
  private async write<T>(fn: (tx: EntityManager) => Promise<T>) {
    try {
      return await this.db.transaction(fn);
    } catch (e) {
      if (
        e instanceof QueryFailedError &&
        'code' in e.driverError &&
        ['23P01', '40P01', '23505'].includes(String(e.driverError.code))
      )
        throw new ConflictException('BOOKING_CONFLICT');
      throw e;
    }
  }
  private async record(
    tx: EntityManager,
    b: Booking,
    actorId: string,
    action: string,
    reason: string | null = null,
  ) {
    await tx.save(BookingEvent, {
      actorId,
      bookingId: b.id,
      version: b.version,
      action,
      reason,
      snapshot: Object.fromEntries(Object.entries(b)),
    });
    return b;
  }
  create(actorId: string, d: CreateDto) {
    return this.write(async (tx) => {
      const requestHash = createHash('sha256')
        .update(JSON.stringify([d.customerId, d.shiftId, d.start, d.source]))
        .digest('hex');
      await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
        actorId + d.requestId.toLowerCase(),
      ]);
      const old = await tx.findOneBy(Booking, {
        actorId,
        requestId: d.requestId,
      });
      if (old) {
        if (old.requestHash !== requestHash)
          throw new ConflictException('REQUEST_ID_REUSED');
        return old;
      }
      const values = await this.reserve(tx, d, d.customerId);
      const b = await tx.save(Booking, {
        ...values,
        actorId,
        requestHash,
        customerId: d.customerId,
        requestId: d.requestId,
        source: d.source,
        status: 'CONFIRMED',
        version: 1,
      });
      return this.record(tx, b, actorId, 'CREATED');
    });
  }
  change(actorId: string, id: string, d: MoveDto | CancelDto | EventDto) {
    return this.write(async (tx) => {
      const b = await tx.findOne(Booking, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!b) throw new NotFoundException();
      if (b.version !== d.version) throw new ConflictException('STALE_VERSION');
      let action: string;
      if ('status' in d) {
        if (
          (d.status === 'COMPLETED'
            ? b.status !== 'IN_PROGRESS'
            : b.status !== 'CONFIRMED') ||
          +b.start > Date.now()
        )
          throw new ConflictException('INVALID_TRANSITION');
        action = b.status = d.status;
      } else {
        if (b.status !== 'CONFIRMED')
          throw new ConflictException('INVALID_TRANSITION');
        if ('reason' in d) {
          action = b.status = 'CANCELLED';
        } else {
          const next = await this.reserve(tx, d, b.customerId);
          if (
            next.providerId !== b.providerId ||
            next.specialtyId !== b.specialtyId ||
            next.price !== b.price ||
            +next.end - +next.start !== +b.end - +b.start
          )
            throw new ConflictException('SERVICE_CHANGED');
          Object.assign(b, next);
          action = 'RESCHEDULED';
        }
      }
      b.version++;
      await tx.save(Booking, b);
      return this.record(
        tx,
        b,
        actorId,
        action,
        'reason' in d ? d.reason.trim() : null,
      );
    });
  }
  detail(id: string) {
    return this.db.transaction('REPEATABLE READ', async (tx) => {
      const booking = await tx.findOneBy(Booking, { id });
      if (!booking) throw new NotFoundException();
      return {
        booking,
        events: await tx.find(BookingEvent, {
          where: { bookingId: id },
          order: { version: 'ASC' },
        }),
      };
    });
  }
}
