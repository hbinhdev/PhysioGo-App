"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Search, Users } from "lucide-react";
import {
  formatDateTime,
  formatErrorMessage,
  getUserActivity,
  getUserDetail,
  getUserSessions,
  listUsers,
  shortId,
  type AdminUserRecord,
  type AuditLogRecord,
  type PageMeta,
  type UserSessionRecord,
} from "@/lib/adminApi";
import {
  EmptyState,
  PageHeader,
  StatusBadge,
  TableSkeleton,
  inputClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/features/admin/ui";
import { PaginationBar, SegmentedTabs } from "@/features/admin/AdminControls";
import { CreateAdminModal } from "@/features/admin/users/CreateAdminModal";
import { UserDetailDrawer } from "@/features/admin/users/UserDetailDrawer";
import { useToast } from "@/features/admin/ToastContext";

export default function AdminUsersPage() {
  const { pushToast } = useToast();

  const [tab, setTab] = useState<"all" | "admins">("all");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [sortBy, setSortBy] = useState<"createdAt" | "email">("createdAt");
  const [sortOrder, setSortOrder] = useState<"DESC" | "ASC">("DESC");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<AdminUserRecord[]>([]);
  const [meta, setMeta] = useState<PageMeta>({
    page: 1,
    limit: 15,
    totalItems: 0,
    totalPages: 1,
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [sessions, setSessions] = useState<UserSessionRecord[]>([]);
  const [activity, setActivity] = useState<AuditLogRecord[]>([]);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listUsers({
        page,
        limit: 15,
        search: search || undefined,
        role: tab === "all" && role ? role : undefined,
        status: status || undefined,
        sortBy,
        sortOrder,
        adminsOnly: tab === "admins",
      });
      setRows(res.data ?? []);
      if (res.meta) setMeta(res.meta);
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Không tải được danh sách tài khoản",
        description: formatErrorMessage(err),
      });
    } finally {
      setLoading(false);
    }
  }, [page, search, role, status, sortBy, sortOrder, tab, pushToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadUsers();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  const openUserDetail = useCallback(
    async (user: AdminUserRecord) => {
      setSelectedUser(user);
      setDrawerLoading(true);
      try {
        const [detailRes, sessionsRes, activityRes] = await Promise.all([
          getUserDetail(user.id),
          getUserSessions(user.id, 1, 20),
          getUserActivity(user.id, 1, 20),
        ]);
        const fresh = detailRes.data ?? (detailRes as AdminUserRecord);
        if (fresh?.id) setSelectedUser(fresh);
        setSessions(sessionsRes.data ?? []);
        setActivity(activityRes.data ?? []);
      } catch (err) {
        pushToast({
          variant: "error",
          title: "Không tải được chi tiết tài khoản",
          description: formatErrorMessage(err),
        });
      } finally {
        setDrawerLoading(false);
      }
    },
    [pushToast]
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Tài khoản & Quản trị viên"
        description="Quản lý người dùng, phân quyền ADMIN, phiên đăng nhập và các thao tác bảo mật tài khoản."
        actions={
          <>
            <button
              type="button"
              onClick={loadUsers}
              disabled={loading}
              className={secondaryBtnClass}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Làm mới
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className={primaryBtnClass}
            >
              <Plus className="h-4 w-4" />
              Tạo Admin
            </button>
          </>
        }
      />

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
          <SegmentedTabs
            value={tab}
            onChange={(next) => {
              setTab(next);
              setPage(1);
            }}
            options={[
              { value: "all", label: "Tất cả tài khoản" },
              { value: "admins", label: "Quản trị viên (ADMIN)" },
            ]}
          />
          <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
            Tổng cộng{" "}
            <strong className="text-slate-800 dark:text-slate-200">
              {meta.totalItems}
            </strong>{" "}
            tài khoản
          </p>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative sm:col-span-2">
            <Search
              className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm theo email..."
              className={`${inputClass} pl-9`}
            />
          </div>

          {tab === "all" && (
            <select
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setPage(1);
              }}
              aria-label="Lọc theo vai trò"
              className={inputClass}
            >
              <option value="">Tất cả vai trò</option>
              <option value="ADMIN">ADMIN</option>
              <option value="PROVIDER">PROVIDER</option>
              <option value="CLIENT">CLIENT</option>
            </select>
          )}

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            aria-label="Lọc theo trạng thái"
            className={inputClass}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="BANNED">BANNED</option>
          </select>

          <select
            value={`${sortBy}:${sortOrder}`}
            onChange={(e) => {
              const [field, order] = e.target.value.split(":") as [
                "createdAt" | "email",
                "ASC" | "DESC",
              ];
              setSortBy(field);
              setSortOrder(order);
              setPage(1);
            }}
            aria-label="Sắp xếp"
            className={inputClass}
          >
            <option value="createdAt:DESC">Mới nhất</option>
            <option value="createdAt:ASC">Cũ nhất</option>
            <option value="email:ASC">Email A → Z</option>
            <option value="email:DESC">Email Z → A</option>
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : rows.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Users}
              title="Không tìm thấy tài khoản phù hợp"
              description="Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc vai trò/trạng thái."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Email / ID</th>
                  <th className="px-4 py-3 font-medium">Vai trò</th>
                  <th className="px-4 py-3 font-medium">Trạng thái</th>
                  <th className="px-4 py-3 font-medium">Ngày tạo</th>
                  <th className="px-4 py-3 text-right font-medium">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {rows.map((u) => (
                  <tr
                    key={u.id}
                    onClick={() => openUserDetail(u)}
                    className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {u.email}
                      </p>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {shortId(u.id)}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={u.role} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={u.status} />
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                      {formatDateTime(u.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openUserDetail(u);
                        }}
                        className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400 cursor-pointer"
                      >
                        Quản lý
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <PaginationBar
          page={meta.page}
          totalPages={meta.totalPages}
          onPageChange={setPage}
        />
      </div>

      <CreateAdminModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={loadUsers}
      />

      <UserDetailDrawer
        user={selectedUser}
        loading={drawerLoading}
        sessions={sessions}
        activity={activity}
        onClose={() => setSelectedUser(null)}
        onMutated={async (u) => {
          await Promise.all([loadUsers(), openUserDetail(u)]);
        }}
      />
    </div>
  );
}
