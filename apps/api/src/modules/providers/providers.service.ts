import { hash } from 'argon2';
import { Provider } from './entities/providers.entity.js';
import { Application } from './entities/provider-applications.entity.js';
import { Document } from './entities/provider-documents.entity.js';
import { Specialty } from './entities/specialties.entity.js';
import { ReviewEvent } from './entities/provider-review-histories.entity.js';
import { ReviewNotice } from './entities/provider-notifications.entity.js';
import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import {
  DataSource,
  In,
  QueryFailedError,
  type EntityManager,
  type ObjectLiteral,
  type SelectQueryBuilder,
} from 'typeorm';
import {
  User,
  Role,
  effectiveStatus,
  UserStatus,
} from '../auth/entities/user.entity.js';
import { AuditLog } from '../users/entities/audit-log.entity.js';
import { ExpertProfile } from '../users/entities/expert-profile.entity.js';
import {
  approvedSpecialtiesMatchTier,
  hasValidApprovedDocuments,
} from './expert-approval.js';
import type {
  ProviderAccountDto,
  ProviderQuery,
  CursorDto,
  CreateProviderDto,
  SpecialtyDto,
  DecisionDto,
} from './dto/provider.dto.js';

async function page<T extends ObjectLiteral>(
  qb: SelectQueryBuilder<T>,
  q: CursorDto,
) {
  if (q.after) qb.andWhere(qb.alias + '.id > :after', { after: q.after });
  const rows = await qb
    .orderBy(qb.alias + '.id', 'ASC')
    .take(q.limit + 1)
    .getMany();
  const data = rows.slice(0, q.limit);
  return {
    data,
    meta: { nextCursor: rows.length > q.limit ? data.at(-1)?.id : null },
  };
}
@Injectable()
export class ProvidersService {
  constructor(private db: DataSource) {}
  async unique<T>(operation: (tx: EntityManager) => Promise<T>) {
    try {
      return await this.db.transaction(operation);
    } catch (err) {
      if (
        err instanceof QueryFailedError &&
        Reflect.get(err.driverError, 'code') === '23505'
      )
        throw new ConflictException('ALREADY_EXISTS');
      throw err;
    }
  }
  async account(actorId: string, d: ProviderAccountDto) {
    const passwordHash = await hash(d.password);
    return this.unique(async (tx) => {
      const account = await tx.save(User, {
        email: d.email.toLowerCase(),
        passwordHash,
        role: Role.Provider,
      });
      await tx.insert(AuditLog, {
        actorId,
        targetId: account.id,
        action: 'PROVIDER_ACCOUNT_CREATED',
      });
      return { id: account.id, email: account.email, role: account.role };
    });
  }
  specialties() {
    return this.db.getRepository(Specialty).find({ order: { name: 'ASC' } });
  }
  addSpecialty(actorId: string, d: SpecialtyDto) {
    return this.unique(async (tx) => {
      const item = await tx.save(Specialty, {
        name: d.name.trim(),
        requiresCertificate: d.requiresCertificate,
      });
      await tx.insert(AuditLog, {
        actorId,
        targetId: item.id,
        action: 'SPECIALTY_CREATED',
      });
      return item;
    });
  }
  updateSpecialty(actorId: string, id: string, d: SpecialtyDto) {
    return this.unique(async (tx) => {
      const item = await tx.findOneBy(Specialty, { id });
      if (!item) throw new NotFoundException('SPECIALTY_NOT_FOUND');
      item.name = d.name.trim();
      item.requiresCertificate = d.requiresCertificate;
      await tx.save(Specialty, item);
      await tx.insert(AuditLog, {
        actorId,
        targetId: item.id,
        action: 'SPECIALTY_UPDATED',
      });
      return item;
    });
  }
  async deleteSpecialty(actorId: string, id: string) {
    try {
      return await this.db.transaction(async (tx) => {
        const item = await tx.findOneBy(Specialty, { id });
        if (!item) throw new NotFoundException('SPECIALTY_NOT_FOUND');
        await tx.delete(Specialty, { id });
        await tx.insert(AuditLog, {
          actorId,
          targetId: item.id,
          action: 'SPECIALTY_DELETED',
        });
        return { deleted: true, id: item.id };
      });
    } catch (err) {
      if (
        err instanceof QueryFailedError &&
        Reflect.get(err.driverError, 'code') === '23503'
      )
        throw new ConflictException('SPECIALTY_IN_USE');
      throw err;
    }
  }
  async active(tx: EntityManager, id: string) {
    const user = await tx.findOne(User, {
      where: { id, role: In([Role.Provider, Role.Expert]) },
      lock: { mode: 'pessimistic_read' },
    });
    if (
      !user ||
      effectiveStatus(user) !== UserStatus.Active ||
      (user.role === Role.Expert &&
        !(await tx.existsBy(ExpertProfile, { userId: id })))
    )
      throw new ConflictException('ACTIVE_PROVIDER_ACCOUNT_REQUIRED');
  }
  create(actorId: string, d: CreateProviderDto) {
    return this.unique(async (tx) => {
      await this.active(tx, d.userId);
      if (
        (await tx.countBy(Specialty, { id: In(d.specialtyIds) })) !==
        d.specialtyIds.length
      )
        throw new BadRequestException('INVALID_SPECIALTY');
      const provider = await tx.save(Provider, {
        userId: d.userId,
        type: d.type,
        displayName: d.displayName.trim(),
        operation: 'PAUSED',
        version: 1,
      });
      const application = await tx.save(Application, {
        providerId: provider.id,
        status: 'DRAFT',
        requested: d.specialtyIds,
        approved: [],
        required: [],
        version: 1,
      });
      await tx.insert(ReviewEvent, {
        applicationId: application.id,
        version: 1,
        actorId,
        action: 'CREATED',
        details: { requested: d.specialtyIds },
      });
      await tx.insert(AuditLog, {
        actorId,
        targetId: d.userId,
        action: 'PROVIDER_CREATED',
      });
      return { provider, application };
    });
  }
  list(q: ProviderQuery, applications = false) {
    const qb = this.db
      .getRepository(Provider)
      .createQueryBuilder('p')
      .innerJoinAndMapOne(
        'p.application',
        Application,
        'a',
        'a."providerId" = p.id',
      );
    if (q.search)
      qb.andWhere('strpos(lower(p."displayName"),lower(:search)) > 0', {
        search: q.search.trim(),
      });
    if (q.type) qb.andWhere('p.type = :type', { type: q.type });
    if (q.operation)
      qb.andWhere('p.operation = :operation', { operation: q.operation });
    if (q.status) qb.andWhere('a.status = :status', { status: q.status });
    if (applications) qb.andWhere("a.status <> 'DRAFT'");
    return page(qb, q);
  }
  async detail(id: string, byApplication = false) {
    const application = await this.db
      .getRepository(Application)
      .findOneBy(byApplication ? { id } : { providerId: id });
    if (!application) throw new NotFoundException();
    const provider = await this.db
      .getRepository(Provider)
      .findOneByOrFail({ id: application.providerId });
    const documents = await this.db
      .getRepository(Document)
      .findBy({ applicationId: application.id });
    const user = await this.db
      .getRepository(User)
      .findOneByOrFail({ id: provider.userId });
    const expertProfile = await this.db
      .getRepository(ExpertProfile)
      .findOneBy({ userId: provider.userId });
    const specialties = application.approved.length
      ? await this.db
          .getRepository(Specialty)
          .findBy({ id: In(application.approved) })
      : [];
    const now = new Date();
    const tierValid =
      !expertProfile ||
      approvedSpecialtiesMatchTier(
        expertProfile.specialtyTier,
        application.approved,
        specialties,
      );
    const docsValid = hasValidApprovedDocuments(
      provider.type,
      documents,
      application.approved,
      specialties,
      now,
    );
    return {
      provider,
      application,
      documents: documents.filter((d) => d.status !== 'REPLACED'),
      accountStatus: effectiveStatus(user),
      specialtyTier: expertProfile?.specialtyTier ?? null,
      eligible:
        tierValid &&
        docsValid &&
        application.status === 'APPROVED' &&
        provider.operation === 'ACTIVE' &&
        effectiveStatus(user) === UserStatus.Active,
    };
  }
  async history(id: string, q: CursorDto) {
    if (!(await this.db.getRepository(Application).existsBy({ id })))
      throw new NotFoundException();
    return page(
      this.db
        .getRepository(ReviewEvent)
        .createQueryBuilder('e')
        .where('e."applicationId" = :id', { id }),
      q,
    );
  }
  async notices(id: string, q: CursorDto) {
    const p = await this.db.getRepository(Provider).findOneBy({ id });
    if (!p) throw new NotFoundException();
    return page(
      this.db
        .getRepository(ReviewNotice)
        .createQueryBuilder('n')
        .where('n."userId" = :id', { id: p.userId }),
      q,
    );
  }
  operation(actorId: string, id: string, d: DecisionDto, suspend: boolean) {
    return this.db.transaction(async (tx) => {
      const p = await tx.findOne(Provider, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!p) throw new NotFoundException();
      if (
        p.version !== d.version ||
        p.operation !== (suspend ? 'ACTIVE' : 'SUSPENDED')
      )
        throw new ConflictException('INVALID_STATE');
      if (!suspend) {
        await this.active(tx, p.userId);
        const a = await tx.findOneBy(Application, {
          providerId: id,
          status: 'APPROVED',
        });
        if (!a) throw new ConflictException('REVIEW_REQUIRED');
        const [docs, specialties, expertProfile] = await Promise.all([
          tx.findBy(Document, {
            applicationId: a.id,
            status: 'APPROVED',
          }),
          a.approved.length
            ? tx.findBy(Specialty, { id: In(a.approved) })
            : Promise.resolve([]),
          tx.findOneBy(ExpertProfile, { userId: p.userId }),
        ]);
        const tierValid =
          !expertProfile ||
          approvedSpecialtiesMatchTier(
            expertProfile.specialtyTier,
            a.approved,
            specialties,
          );
        const docsValid = hasValidApprovedDocuments(
          p.type,
          docs,
          a.approved,
          specialties,
          new Date(),
        );
        if (!tierValid || !docsValid)
          throw new ConflictException('REVIEW_REQUIRED');
      }
      const operation = suspend ? 'SUSPENDED' : 'ACTIVE';
      await tx.update(Provider, id, { operation, version: p.version + 1 });
      await tx.update(
        ExpertProfile,
        { userId: p.userId },
        { verificationStatus: suspend ? 'PENDING' : 'APPROVED' },
      );
      await tx.insert(AuditLog, {
        actorId,
        targetId: p.userId,
        action: 'PROVIDER_' + operation,
        reason: d.reason,
        previousStatus: p.operation,
        newStatus: operation,
      });
      return { id, operation, version: p.version + 1 };
    });
  }
}
