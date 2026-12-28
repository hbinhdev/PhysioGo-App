import { API_BASE_URL } from "@/lib/authApi";
import {
  AdminApiError,
  adminRequest,
  buildQuery,
  type CursorResponse,
} from "@/lib/admin/client";

export interface SpecialtyRecord {
  id: string;
  name: string;
  requiresCertificate: boolean;
  createdAt?: string;
}

export interface ProviderDocumentRecord {
  id: string;
  kind: string;
  status: string;
  mime?: string;
  specialtyId?: string | null;
  expiresAt?: string | null;
  rejectionReason?: string | null;
  createdAt?: string;
}

export interface ProviderApplicationRecord {
  id: string;
  status: string;
  version: number;
  reviewerId?: string | null;
  reason?: string | null;
  internalNote?: string | null;
  submittedAt?: string | null;
  updatedAt?: string | null;
}

export interface ProviderRecord {
  id: string;
  userId?: string;
  displayName: string;
  type: "BUSINESS" | "INDIVIDUAL" | string;
  operation?: string;
  status?: string;
  version?: number;
  specialties?: SpecialtyRecord[];
  approvedSpecialtyIds?: string[];
  application?: ProviderApplicationRecord | null;
  documents?: ProviderDocumentRecord[];
  createdAt?: string;
  updatedAt?: string;
}

export interface ProviderHistoryRecord {
  id?: string;
  version?: number;
  action?: string;
  status?: string;
  reason?: string | null;
  actorId?: string | null;
  createdAt?: string;
}

export function listSpecialties(): Promise<
  SpecialtyRecord[] | { data: SpecialtyRecord[] }
> {
  return adminRequest("/admin/specialties");
}

export function createSpecialty(payload: {
  name: string;
  requiresCertificate: boolean;
}): Promise<unknown> {
  return adminRequest("/admin/specialties", { method: "POST", body: payload });
}

export function updateSpecialty(
  id: string,
  payload: { name: string; requiresCertificate: boolean }
): Promise<unknown> {
  return adminRequest(`/admin/specialties/${id}`, {
    method: "PATCH",
    body: payload,
  });
}

export function deleteSpecialty(id: string): Promise<unknown> {
  return adminRequest(`/admin/specialties/${id}`, { method: "DELETE" });
}

export function createProviderAccount(payload: {
  email: string;
  password: string;
}): Promise<Record<string, unknown>> {
  return adminRequest("/admin/provider-accounts", {
    method: "POST",
    body: payload,
  });
}

export function createProviderProfile(payload: {
  userId: string;
  displayName: string;
  type: "BUSINESS" | "INDIVIDUAL";
  specialtyIds: string[];
}): Promise<Record<string, unknown>> {
  return adminRequest("/admin/providers", { method: "POST", body: payload });
}

export function listProviders(
  params: {
    search?: string;
    type?: string;
    operation?: string;
    status?: string;
    limit?: number;
    after?: string;
  },
  applicationsQueue = false
): Promise<CursorResponse<ProviderRecord>> {
  const path = applicationsQueue
    ? "/admin/provider-applications"
    : "/admin/providers";
  return adminRequest(`${path}${buildQuery(params)}`);
}

export function getProviderDetail(
  id: string,
  byApplicationId = false
): Promise<ProviderRecord & { data?: ProviderRecord }> {
  const path = byApplicationId
    ? `/admin/provider-applications/${id}`
    : `/admin/providers/${id}`;
  return adminRequest(path);
}

export function getApplicationHistory(
  applicationId: string,
  limit = 20,
  after?: string
): Promise<CursorResponse<ProviderHistoryRecord>> {
  return adminRequest(
    `/admin/provider-applications/${applicationId}/history${buildQuery({ limit, after })}`
  );
}

export function submitProviderApplication(
  applicationId: string,
  version: number
): Promise<unknown> {
  return adminRequest(`/admin/provider-applications/${applicationId}/submit`, {
    method: "POST",
    body: { version },
  });
}

export function startReviewApplication(
  applicationId: string,
  version: number
): Promise<unknown> {
  return adminRequest(
    `/admin/provider-applications/${applicationId}/start-review`,
    { method: "POST", body: { version } }
  );
}

export function approveApplication(
  applicationId: string,
  payload: { version: number; approvedSpecialtyIds: string[]; internalNote?: string }
): Promise<unknown> {
  return adminRequest(`/admin/provider-applications/${applicationId}/approve`, {
    method: "POST",
    body: payload,
  });
}

export function rejectApplication(
  applicationId: string,
  payload: { version: number; reason: string }
): Promise<unknown> {
  return adminRequest(`/admin/provider-applications/${applicationId}/reject`, {
    method: "POST",
    body: payload,
  });
}

export function requestUpdateApplication(
  applicationId: string,
  payload: { version: number; reason: string; requiredDocuments: string[] }
): Promise<unknown> {
  return adminRequest(
    `/admin/provider-applications/${applicationId}/request-update`,
    { method: "POST", body: payload }
  );
}

export function reopenApplication(
  applicationId: string,
  payload: { version: number; reason: string }
): Promise<unknown> {
  return adminRequest(`/admin/provider-applications/${applicationId}/reopen`, {
    method: "POST",
    body: payload,
  });
}

export function approveProviderDocument(
  documentId: string,
  version: number
): Promise<unknown> {
  return adminRequest(`/admin/provider-documents/${documentId}/approve`, {
    method: "POST",
    body: { version },
  });
}

export function rejectProviderDocument(
  documentId: string,
  version: number,
  reason: string
): Promise<unknown> {
  return adminRequest(`/admin/provider-documents/${documentId}/reject`, {
    method: "POST",
    body: { version, reason },
  });
}

export async function downloadProviderDocument(documentId: string): Promise<void> {
  const res = await fetch(
    `${API_BASE_URL}/admin/provider-documents/${documentId}/access`,
    {
      method: "POST",
      headers: { "x-csrf": "1" },
      credentials: "include",
    }
  );
  if (!res.ok) {
    throw new AdminApiError(res.status, `Không thể tải tài liệu (${res.status})`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  const disp = res.headers.get("content-disposition") || "";
  const match = disp.match(/filename="([^"]+)"/);
  a.download = match?.[1] || `document-${documentId}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function suspendProvider(
  providerId: string,
  version: number,
  reason: string
): Promise<unknown> {
  return adminRequest(`/admin/providers/${providerId}/suspend`, {
    method: "POST",
    body: { version, reason },
  });
}

export function reactivateProvider(
  providerId: string,
  version: number,
  reason: string
): Promise<unknown> {
  return adminRequest(`/admin/providers/${providerId}/reactivate`, {
    method: "POST",
    body: { version, reason },
  });
}
