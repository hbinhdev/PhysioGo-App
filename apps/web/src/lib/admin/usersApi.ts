import { adminRequest, buildQuery, type PagedResponse } from "@/lib/admin/client";

export interface AdminUserRecord {
  id: string;
  email: string;
  role: string;
  status: string;
  fullName?: string | null;
  phone?: string | null;
  suspendedUntil?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface UserSessionRecord {
  id: string;
  userAgent?: string | null;
  ipAddress?: string | null;
  createdAt?: string;
  expiresAt?: string;
  lastUsedAt?: string | null;
}

export interface AuditLogRecord {
  id: string;
  action: string;
  actorId?: string | null;
  actorEmail?: string | null;
  targetId?: string | null;
  targetEmail?: string | null;
  reason?: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

export function listUsers(params: {
  page?: number;
  limit?: number;
  role?: string;
  status?: string;
  search?: string;
  sortBy?: "email" | "createdAt";
  sortOrder?: "ASC" | "DESC";
  adminsOnly?: boolean;
}): Promise<PagedResponse<AdminUserRecord>> {
  const { adminsOnly, ...rest } = params;
  const endpoint = adminsOnly ? "/admin/admins" : "/admin/users";
  return adminRequest<PagedResponse<AdminUserRecord>>(
    `${endpoint}${buildQuery(rest)}`
  );
}

export function createAdminAccount(payload: {
  email: string;
  password: string;
}): Promise<unknown> {
  return adminRequest("/admin/admins", { method: "POST", body: payload });
}

export function getUserDetail(
  id: string
): Promise<{ data?: AdminUserRecord } & Partial<AdminUserRecord>> {
  return adminRequest(`/admin/users/${id}`);
}

export function getUserSessions(
  id: string,
  page = 1,
  limit = 20
): Promise<PagedResponse<UserSessionRecord>> {
  return adminRequest(`/admin/users/${id}/sessions${buildQuery({ page, limit })}`);
}

export function getUserActivity(
  id: string,
  page = 1,
  limit = 20
): Promise<PagedResponse<AuditLogRecord>> {
  return adminRequest(`/admin/users/${id}/activity${buildQuery({ page, limit })}`);
}

export function suspendUser(
  id: string,
  reason: string,
  suspendedUntil: string
): Promise<unknown> {
  return adminRequest(`/admin/users/${id}/suspend`, {
    method: "POST",
    body: { reason, suspendedUntil },
  });
}

export function banUser(id: string, reason: string): Promise<unknown> {
  return adminRequest(`/admin/users/${id}/ban`, {
    method: "POST",
    body: { reason },
  });
}

export function reactivateUser(id: string, reason: string): Promise<unknown> {
  return adminRequest(`/admin/users/${id}/reactivate`, {
    method: "POST",
    body: { reason },
  });
}

export function revokeUserSessions(id: string, reason: string): Promise<unknown> {
  return adminRequest(`/admin/users/${id}/revoke-sessions`, {
    method: "POST",
    body: { reason },
  });
}

export function listAuditLogs(params: {
  page?: number;
  limit?: number;
  action?: string;
  actorId?: string;
  targetId?: string;
  sortOrder?: "ASC" | "DESC";
}): Promise<PagedResponse<AuditLogRecord>> {
  return adminRequest(`/admin/audit-logs${buildQuery(params)}`);
}

export function getAuditLogDetail(
  id: string
): Promise<{ data?: AuditLogRecord } & Partial<AuditLogRecord>> {
  return adminRequest(`/admin/audit-logs/${id}`);
}
