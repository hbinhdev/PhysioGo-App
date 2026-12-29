import type { SpecialtyTier } from '@app/shared';
import type { EntityManager } from 'typeorm';
import type { Document } from './entities/provider-documents.entity.js';
import type { Specialty } from './entities/specialties.entity.js';

export const SPECIALTY_NAMES_BY_TIER: Record<SpecialtyTier, readonly string[]> =
  {
    STRETCHING: ['Giãn cơ thể thao'],
    PHYSIOTHERAPY: ['Vật lý trị liệu', 'Phục hồi chức năng', 'Nắn chỉnh'],
  };

const TIER_BY_SPECIALTY_NAME = new Map<string, SpecialtyTier>();
for (const [tier, names] of Object.entries(SPECIALTY_NAMES_BY_TIER) as Array<
  [SpecialtyTier, readonly string[]]
>) {
  for (const name of names) {
    TIER_BY_SPECIALTY_NAME.set(name, tier);
  }
}

export function specialtyTierForName(name: string): SpecialtyTier | null {
  return TIER_BY_SPECIALTY_NAME.get(name.trim()) ?? null;
}

export function requiredDocumentKindsForProviderType(type: string): string[] {
  return type === 'BUSINESS'
    ? ['BUSINESS_LICENSE']
    : ['IDENTITY_FRONT', 'IDENTITY_BACK'];
}

export function isDocumentExpired(
  doc: Pick<Document, 'expiresAt'>,
  now: Date,
): boolean {
  return doc.expiresAt != null && doc.expiresAt <= now;
}

export function approvedSpecialtiesMatchTier(
  tier: SpecialtyTier,
  approvedIds: readonly string[],
  specialties: readonly Pick<Specialty, 'id' | 'name'>[],
): boolean {
  if (approvedIds.length === 0) return false;
  const byId = new Map(specialties.map((s) => [s.id, s]));
  return approvedIds.every((id) => {
    const specialty = byId.get(id);
    return specialty != null && specialtyTierForName(specialty.name) === tier;
  });
}

export function hasValidApprovedDocuments(
  providerType: string,
  docs: readonly Pick<
    Document,
    'kind' | 'status' | 'specialtyId' | 'expiresAt'
  >[],
  approvedIds: readonly string[],
  specialties: readonly Pick<Specialty, 'id' | 'requiresCertificate'>[],
  now: Date,
): boolean {
  const approvedDocs = docs.filter((d) => d.status === 'APPROVED');
  if (approvedDocs.some((d) => isDocumentExpired(d, now))) return false;
  const required = requiredDocumentKindsForProviderType(providerType);
  if (required.some((kind) => !approvedDocs.some((d) => d.kind === kind))) {
    return false;
  }
  const byId = new Map(specialties.map((s) => [s.id, s]));
  return approvedIds.every((id) => {
    const specialty = byId.get(id);
    if (!specialty) return false;
    if (!specialty.requiresCertificate) return true;
    return approvedDocs.some(
      (d) => d.kind === 'CERTIFICATE' && d.specialtyId === specialty.id,
    );
  });
}

/**
 * Shared PostgreSQL predicate checking that joined `ep` (expert_profiles),
 * `p` (providers), and `app` (provider_applications) rows satisfy active
 * approval, specialty tier alignment, required evidence, and document expiry
 * using database `now()`.
 */
export const EXPERT_APPROVAL_SQL = `
  p.operation = 'ACTIVE'
  AND app.status = 'APPROVED'
  AND cardinality(app.approved) > 0
  AND NOT EXISTS (
    SELECT 1
    FROM unnest(app.approved) AS sid(id)
    LEFT JOIN specialties sp ON sp.id = sid.id
    WHERE sp.id IS NULL OR NOT (
      (ep.specialty_tier = 'STRETCHING' AND sp.name = 'Giãn cơ thể thao')
      OR (ep.specialty_tier = 'PHYSIOTHERAPY' AND sp.name IN ('Vật lý trị liệu', 'Phục hồi chức năng', 'Nắn chỉnh'))
    )
  )
  AND NOT EXISTS (
    SELECT 1
    FROM provider_documents d
    WHERE d."applicationId" = app.id
      AND d.status = 'APPROVED'
      AND d."expiresAt" IS NOT NULL
      AND d."expiresAt" <= now()
  )
  AND (
    (p.type = 'BUSINESS' AND EXISTS (
      SELECT 1 FROM provider_documents d
      WHERE d."applicationId" = app.id
        AND d.kind = 'BUSINESS_LICENSE'
        AND d.status = 'APPROVED'
        AND (d."expiresAt" IS NULL OR d."expiresAt" > now())
    ))
    OR (p.type = 'INDIVIDUAL'
      AND EXISTS (
        SELECT 1 FROM provider_documents d
        WHERE d."applicationId" = app.id
          AND d.kind = 'IDENTITY_FRONT'
          AND d.status = 'APPROVED'
          AND (d."expiresAt" IS NULL OR d."expiresAt" > now())
      )
      AND EXISTS (
        SELECT 1 FROM provider_documents d
        WHERE d."applicationId" = app.id
          AND d.kind = 'IDENTITY_BACK'
          AND d.status = 'APPROVED'
          AND (d."expiresAt" IS NULL OR d."expiresAt" > now())
      )
    )
  )
  AND NOT EXISTS (
    SELECT 1
    FROM unnest(app.approved) AS sid(id)
    JOIN specialties sp ON sp.id = sid.id
    WHERE sp."requiresCertificate" = true
      AND NOT EXISTS (
        SELECT 1 FROM provider_documents d
        WHERE d."applicationId" = app.id
          AND d.kind = 'CERTIFICATE'
          AND d."specialtyId" = sp.id
          AND d.status = 'APPROVED'
          AND (d."expiresAt" IS NULL OR d."expiresAt" > now())
      )
  )
`;

export async function hasEligibleExpertApproval(
  manager: EntityManager,
  userId: string,
  specialtyTier: SpecialtyTier,
): Promise<boolean> {
  const rows: Array<{ ok: number }> = await manager.query(
    `SELECT 1 AS ok
     FROM expert_profiles ep
     JOIN providers p ON p."userId" = ep.user_id
     JOIN provider_applications app ON app."providerId" = p.id
     WHERE ep.user_id = $1
       AND ep.specialty_tier = $2
       AND ep.verification_status = 'APPROVED'
       AND ${EXPERT_APPROVAL_SQL}
     LIMIT 1`,
    [userId, specialtyTier],
  );
  return rows.length > 0;
}
