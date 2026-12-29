import { DocumentStorage } from './document-storage.js';
import { Provider } from './entities/providers.entity.js';
import { Application } from './entities/provider-applications.entity.js';
import { Document } from './entities/provider-documents.entity.js';
import { Specialty } from './entities/specialties.entity.js';
import { ReviewEvent } from './entities/provider-review-histories.entity.js';
import { ReviewNotice } from './entities/provider-notifications.entity.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type EntityManager, In } from 'typeorm';
import { AuditLog } from '../users/entities/audit-log.entity.js';
import { ExpertProfile } from '../users/entities/expert-profile.entity.js';
import {
  approvedSpecialtiesMatchTier,
  isDocumentExpired,
  requiredDocumentKindsForProviderType,
} from './expert-approval.js';
import { ProvidersService } from './providers.service.js';
import type {
  EvidenceFile,
  UploadDto,
  ApprovalDto,
  DecisionDto,
  UpdateRequestDto,
  VersionDto,
} from './dto/provider.dto.js';

type Command =
  | { action: 'REOPEN'; data: DecisionDto }
  | {
      action: 'UPLOAD';
      data: UploadDto;
      files: EvidenceFile[];
      append: boolean;
    }
  | { action: 'DOCUMENT_DELETED'; data: VersionDto; documentId: string }
  | { action: 'SUBMIT' | 'START'; data: VersionDto }
  | { action: 'DOCUMENT_APPROVED'; data: VersionDto; documentId: string }
  | { action: 'DOCUMENT_REJECTED'; data: DecisionDto; documentId: string }
  | { action: 'APPROVED'; data: ApprovalDto }
  | { action: 'REJECTED'; data: DecisionDto }
  | { action: 'NEEDS_UPDATE'; data: UpdateRequestDto };

function mime(b: Buffer) {
  if (b.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  if (b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a')
    return 'image/png';
  if (b.subarray(0, 3).toString('hex') === 'ffd8ff') return 'image/jpeg';
  throw new BadRequestException('INVALID_FILE');
}
@Injectable()
export class ReviewService {
  constructor(
    private db: DataSource,
    private providers: ProvidersService,
    private storage: DocumentStorage,
  ) {}
  async access(actorId: string, id: string) {
    const stored = await this.db.transaction(async (tx) => {
      const doc = await tx
        .createQueryBuilder(Document, 'd')
        .addSelect(['d.content', 'd.cloudinaryId'])
        .where('d.id = :id', { id })
        .getOne();
      if (!doc || doc.status === 'REPLACED') throw new NotFoundException();
      await tx.insert(AuditLog, {
        actorId,
        targetId: id,
        action: 'DOCUMENT_ACCESSED',
      });
      return doc;
    });
    return {
      id: stored.id,
      mime: stored.mime,
      content: stored.cloudinaryId
        ? await this.storage.download(stored.cloudinaryId)
        : stored.content!,
    };
  }
  private timer?: NodeJS.Timeout;
  private draining = false;
  onModuleInit() {
    this.timer = setInterval(() => void this.retryCleanup(), 60000);
    this.timer.unref();
  }
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  private async retryCleanup() {
    if (this.draining) return;
    this.draining = true;
    try {
      const rows: { key: string }[] = await this.db.query(
        'SELECT key FROM document_cleanup ORDER BY attempted NULLS FIRST LIMIT 20',
      );
      for (const { key } of rows) await this.cleanup(key);
    } catch {
      Logger.error('Document cleanup unavailable', ReviewService.name);
    } finally {
      this.draining = false;
    }
  }
  private async cleanup(key: string) {
    try {
      if (await this.storage.remove(key))
        await this.db.query('DELETE FROM document_cleanup WHERE key=$1', [key]);
      else
        await this.db.query(
          'INSERT INTO document_cleanup(key,attempted) VALUES ($1,now()) ON CONFLICT(key) DO UPDATE SET attempted=now()',
          [key],
        );
    } catch {
      Logger.error('Document cleanup failed for ' + key, ReviewService.name);
    }
  }
  async run(actorId: string, id: string, c: Command) {
    const keys: (string | null)[] = [];
    const retired: string[] = [];
    if (c.action === 'UPLOAD') {
      if (!c.files.length || c.files.some((f) => !f.buffer?.length))
        throw new BadRequestException('FILE_REQUIRED');
      if (c.data.replaceDocumentId && c.files.length !== 1)
        throw new BadRequestException('REPLACE_ONE_FILE');
      const types = c.files.map((f) => mime(f.buffer));
      const application = await this.db
        .getRepository(Application)
        .findOneBy({ id });
      if (!application) throw new NotFoundException();
      if (
        application.version !== c.data.version ||
        !['DRAFT', 'NEEDS_UPDATE', 'REJECTED'].includes(application.status)
      )
        throw new ConflictException('NOT_EDITABLE');
      // Transfer before acquiring row locks. Recheck the version inside the transaction.
      try {
        for (const [i, type] of types.entries())
          keys.push(
            type === 'application/pdf'
              ? null
              : await this.storage.upload(c.files[i].buffer, type),
          );
      } catch (err) {
        for (const key of keys) if (key) await this.cleanup(key);
        throw err;
      }
    }
    let result;
    try {
      result = await this.persist(actorId, id, c, keys, retired);
    } catch (err) {
      for (const key of keys) if (key) await this.cleanup(key);
      throw err;
    }
    for (const key of retired) await this.cleanup(key);
    return result;
  }
  // Acquire the same locks in the same order as admin decisions, before the
  // profile writer locks the user. A resume must never restore stale KYC.
  async lockProfileReview(tx: EntityManager, userId: string) {
    const provider = await tx.findOneBy(Provider, { userId });
    if (!provider) return null;
    const application = await tx.findOneOrFail(Application, {
      where: { providerId: provider.id },
      lock: { mode: 'pessimistic_write' },
    });
    await tx.findOneOrFail(Provider, {
      where: { id: provider.id },
      lock: { mode: 'pessimistic_write' },
    });
    return application;
  }

  async reopenForKyc(
    tx: EntityManager,
    userId: string,
    application: Application,
  ) {
    await this.persist(
      userId,
      application.id,
      {
        action: 'REOPEN',
        data: {
          version: application.version,
          reason: 'Thông tin xác minh chuyên gia đã thay đổi',
        },
      },
      [],
      [],
      tx,
    );
  }

  private async persist(
    actorId: string,
    id: string,
    c: Command,
    keys: (string | null)[],
    retired: string[],
    kycTransaction?: EntityManager,
  ) {
    return (kycTransaction ?? this.db).transaction(async (tx) => {
      const a = await tx.findOne(Application, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!a) throw new NotFoundException();
      if (a.version !== c.data.version)
        throw new ConflictException('STALE_VERSION');
      const p = await tx.findOneOrFail(Provider, {
        where: { id: a.providerId },
        lock: { mode: 'pessimistic_write' },
      });
      const docs = (await tx.findBy(Document, { applicationId: id })).filter(
        (v) => v.status !== 'REPLACED',
      );
      const documentIds: string[] = [];
      const retire = async (doc: Document) => {
        const stored = await tx.findOneOrFail(Document, {
          where: { id: doc.id },
          select: { id: true, cloudinaryId: true },
        });
        if (stored.cloudinaryId) {
          await tx.query('INSERT INTO document_cleanup(key) VALUES ($1)', [
            stored.cloudinaryId,
          ]);
          retired.push(stored.cloudinaryId);
        }
        await tx.update(Document, doc.id, {
          status: 'REPLACED',
          content: null,
          cloudinaryId: null,
        });
      };
      const previousStatus = a.status;
      const required = requiredDocumentKindsForProviderType(p.type);
      const now = new Date();
      const specialties = await tx.findBy(Specialty, { id: In(a.requested) });
      const reason = 'reason' in c.data ? c.data.reason.trim() : null;
      let documentId: string | null = null;
      if (c.action === 'REOPEN') {
        const pendingKycEdit = kycTransaction && a.status === 'PENDING';
        if (!pendingKycEdit && !['APPROVED', 'IN_REVIEW'].includes(a.status))
          throw new ConflictException('CANNOT_REOPEN');
        a.status = 'NEEDS_UPDATE';
        a.reviewerId = null;
        a.approved = [];
        await tx.update(
          Document,
          { applicationId: id, status: 'APPROVED' },
          { status: 'PENDING' },
        );
        if (p.operation === 'ACTIVE')
          await tx.update(Provider, p.id, {
            operation: 'PAUSED',
            version: p.version + 1,
          });
      } else if (
        c.action === 'DOCUMENT_DELETED' ||
        c.action === 'UPLOAD' ||
        c.action === 'SUBMIT'
      ) {
        if (!['DRAFT', 'NEEDS_UPDATE', 'REJECTED'].includes(a.status))
          throw new ConflictException('NOT_EDITABLE');
        if (c.action === 'DOCUMENT_DELETED') {
          const target = docs.find((d) => d.id === c.documentId);
          if (!target) throw new NotFoundException();
          await retire(target);
          documentId = target.id;
        } else if (c.action === 'UPLOAD') {
          const { kind, specialtyId, expiresAt } = c.data;

          if (
            kind === 'CERTIFICATE'
              ? !specialtyId || !a.requested.includes(specialtyId)
              : !!specialtyId
          )
            throw new BadRequestException('INVALID_SPECIALTY');
          const expiry = expiresAt ? new Date(expiresAt) : null;
          if (expiry && expiry <= new Date())
            throw new BadRequestException('EXPIRED');
          const matches = docs.filter(
            (v) => v.kind === kind && v.specialtyId === (specialtyId ?? null),
          );
          if (c.data.replaceDocumentId) {
            const old = matches.find((d) => d.id === c.data.replaceDocumentId);
            if (!old) throw new NotFoundException();
            await retire(old);
          } else if (!c.append) {
            if (matches.length > 1)
              throw new ConflictException('REPLACE_DOCUMENT_ID_REQUIRED');
            if (matches[0]) await retire(matches[0]);
          }
          for (const [i, file] of c.files.entries()) {
            const cloudinaryId = keys[i];
            const doc = await tx.save(Document, {
              kind,
              applicationId: id,
              specialtyId: specialtyId ?? null,
              status: 'PENDING',
              expiresAt: expiry,
              mime: mime(file.buffer),
              content: cloudinaryId ? null : file.buffer,
              cloudinaryId,
            });
            documentIds.push(doc.id);
          }
          documentId = documentIds[0];
        } else {
          await this.providers.active(tx, p.userId);
          if (
            [...required, ...a.required].some(
              (k) =>
                !docs.some(
                  (v) =>
                    v.kind === k &&
                    (!a.required.includes(k) || v.status === 'PENDING'),
                ),
            ) ||
            docs.some(
              (v) =>
                v.status === 'REJECTED' ||
                (v.expiresAt && v.expiresAt <= new Date()),
            ) ||
            specialties.some(
              (s) =>
                s.requiresCertificate &&
                !docs.some((v) => v.specialtyId === s.id),
            )
          )
            throw new ConflictException('MISSING_VALID_DOCUMENTS');
          a.status = 'PENDING';
          a.reviewerId = null;
          a.required = [];
        }
      } else if (c.action === 'START') {
        if (a.status !== 'PENDING') throw new ConflictException('NOT_PENDING');
        a.status = 'IN_REVIEW';
        a.reviewerId = actorId;
      } else {
        if (a.status !== 'IN_REVIEW')
          throw new ConflictException('NOT_IN_REVIEW');
        if (a.reviewerId !== actorId)
          throw new ForbiddenException('NOT_ASSIGNED');
        if ('documentId' in c) {
          const doc = docs.find((v) => v.id === c.documentId);
          if (!doc) throw new NotFoundException();
          if (
            doc.status !== 'PENDING' ||
            (c.action === 'DOCUMENT_APPROVED' &&
              doc.expiresAt &&
              doc.expiresAt <= new Date())
          )
            throw new ConflictException('INVALID_DOCUMENT');
          documentId = doc.id;
          await tx.update(Document, doc.id, {
            status: c.action === 'DOCUMENT_APPROVED' ? 'APPROVED' : 'REJECTED',
          });
        } else {
          if (c.action === 'APPROVED') {
            await this.providers.active(tx, p.userId);
            const selected = c.data.approvedSpecialtyIds;
            const expertProfile = await tx.findOneBy(ExpertProfile, {
              userId: p.userId,
            });
            if (
              expertProfile &&
              !approvedSpecialtiesMatchTier(
                expertProfile.specialtyTier,
                selected,
                specialties,
              )
            )
              throw new ConflictException('SPECIALTY_TIER_MISMATCH');
            if (
              selected.some((s) => !a.requested.includes(s)) ||
              docs.some(
                (v) => v.status !== 'APPROVED' || isDocumentExpired(v, now),
              ) ||
              required.some((k) => !docs.some((v) => v.kind === k)) ||
              specialties.some(
                (s) =>
                  selected.includes(s.id) &&
                  s.requiresCertificate &&
                  !docs.some(
                    (v) => v.kind === 'CERTIFICATE' && v.specialtyId === s.id,
                  ),
              )
            )
              throw new ConflictException('INCOMPLETE_REVIEW');
            a.approved = selected;
            if (p.operation === 'PAUSED')
              await tx.update(Provider, p.id, {
                operation: 'ACTIVE',
                version: p.version + 1,
              });
          }
          if (c.action === 'NEEDS_UPDATE')
            a.required = c.data.requiredDocuments;
          a.status = c.action;
        }
      }
      a.version++;
      await tx.update(Application, id, {
        version: a.version,
        status: a.status,
        reviewerId: a.reviewerId,
        approved: a.approved,
        required: a.required,
      });
      if (
        c.action === 'APPROVED' ||
        c.action === 'REJECTED' ||
        c.action === 'NEEDS_UPDATE' ||
        c.action === 'REOPEN'
      ) {
        const verificationStatus =
          c.action === 'APPROVED'
            ? p.operation === 'SUSPENDED'
              ? 'PENDING'
              : 'APPROVED'
            : c.action === 'REJECTED'
              ? 'REJECTED'
              : 'PENDING';
        await tx.update(
          ExpertProfile,
          { userId: p.userId },
          { verificationStatus },
        );
      }
      const event = await tx.save(ReviewEvent, {
        applicationId: id,
        version: a.version,
        actorId,
        action: c.action,
        documentId,
        reason: reason ?? undefined,
        internalNote: c.action === 'APPROVED' ? c.data.internalNote : undefined,
        details: {
          ...(documentIds.length ? { documentIds } : {}),
          previousStatus,
          status: a.status,
          approved: a.approved,
          required: a.required,
        },
      });
      await tx.insert(AuditLog, {
        actorId,
        targetId: p.userId,
        action: 'PROVIDER_' + c.action,
        previousStatus,
        newStatus: a.status,
        reason: reason ?? undefined,
      });
      if (
        c.action === 'APPROVED' ||
        c.action === 'NEEDS_UPDATE' ||
        c.action === 'REJECTED' ||
        c.action === 'REOPEN'
      ) {
        const title = {
          APPROVED: 'Hồ sơ đã được duyệt',
          NEEDS_UPDATE: 'Cần bổ sung giấy tờ',
          REJECTED: 'Hồ sơ bị từ chối',
          REOPEN: 'Hồ sơ cần xác minh lại',
        }[c.action];
        await tx.insert(ReviewNotice, {
          userId: p.userId,
          eventId: event.id,
          message: [title, reason, ...a.required].filter(Boolean).join(' — '),
          state: 'UNREAD',
        });
      }
      return {
        id,
        status: a.status,
        version: a.version,
        documentId,
        ...(documentIds.length ? { documentIds } : {}),
      };
    });
  }
  async document(
    actorId: string,
    id: string,
    c: Extract<Command, { documentId: string }>,
  ) {
    const d = await this.db.getRepository(Document).findOneBy({ id });
    if (!d) throw new NotFoundException();
    return this.run(actorId, d.applicationId, c);
  }
}
