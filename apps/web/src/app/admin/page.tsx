"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Building2,
  CalendarClock,
  FileClock,
  RefreshCw,
  ShieldCheck,
  UserCog,
  Users,
} from "lucide-react";
import {
  formatDateTime,
  formatErrorMessage,
  listAuditLogs,
  listProviders,
  listUsers,
  shortId,
  type AuditLogRecord,
  type ProviderRecord,
} from "@/lib/adminApi";
import {
  EmptyState,
  PageHeader,
  StatCard,
  StatusBadge,
  TableSkeleton,
  secondaryBtnClass,
} from "@/features/admin/ui";
import { useToast } from "@/features/admin/ToastContext";

interface OverviewMetrics {
  totalUsers: number;
  totalAdmins: number;
  queueCount: number;
  providerCount: number;
}

export default function AdminOverviewPage() {
  const { pushToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [metrics, setMetrics] = useState<OverviewMetrics>({
    totalUsers: 0,
    totalAdmins: 0,
    queueCount: 0,
    providerCount: 0,
  });
  const [pendingApps, setPendingApps] = useState<ProviderRecord[]>([]);
  const [recentLogs, setRecentLogs] = useState<AuditLogRecord[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [usersRes, adminsRes, queueRes, providersRes, logsRes] =
        await Promise.all([
          listUsers({ page: 1, limit: 1 }),
          listUsers({ page: 1, limit: 1, adminsOnly: true }),
          listProviders({ limit: 5 }, true),
          listProviders({ limit: 20 }, false),
          listAuditLogs({ page: 1, limit: 6, sortOrder: "DESC" }),
        ]);

      setMetrics({
        totalUsers: usersRes.meta?.totalItems ?? 0,
        totalAdmins: adminsRes.meta?.totalItems ?? 0,
        queueCount: queueRes.data?.length ?? 0,
        providerCount: providersRes.data?.length ?? 0,
      });
      setPendingApps(queueRes.data ?? []);
      setRecentLogs(logsRes.data ?? []);
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Không tải được dữ liệu tổng quan",
        description: formatErrorMessage(err),
      });
    } finally {
      setLoading(false);
    }
  }, [pushToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadData]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tổng quan hệ thống"
        description="Theo dõi nhanh tình trạng tài khoản, hàng đợi duyệt nhà cung cấp và hoạt động quản trị."
        actions={
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className={secondaryBtnClass}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Làm mới
          </button>
        }
      />

      {/* KPI Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Tổng tài khoản"
          value={loading ? "…" : metrics.totalUsers}
          hint="Tất cả vai trò trên hệ thống"
          icon={Users}
          accent="teal"
        />
        <StatCard
          label="Quản trị viên"
          value={loading ? "…" : metrics.totalAdmins}
          hint="Tài khoản có quyền ADMIN"
          icon={UserCog}
          accent="slate"
        />
        <StatCard
          label="Hồ sơ trong hàng đợi"
          value={loading ? "…" : metrics.queueCount}
          hint="Nhà cung cấp cần xét duyệt"
          icon={FileClock}
          accent="amber"
        />
        <StatCard
          label="Nhà cung cấp"
          value={loading ? "…" : metrics.providerCount}
          hint="Hiển thị trong trang đầu"
          icon={Building2}
          accent="emerald"
        />
      </section>

      {/* Quick Actions */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            href: "/admin/users",
            title: "Quản lý tài khoản",
            desc: "Tạo admin, khóa/mở tài khoản, thu hồi phiên",
            icon: Users,
          },
          {
            href: "/admin/providers",
            title: "Duyệt nhà cung cấp",
            desc: "Kiểm tra chứng chỉ, phê duyệt hồ sơ",
            icon: Building2,
          },
          {
            href: "/admin/bookings",
            title: "Điều phối lịch hẹn",
            desc: "Mở ca làm việc, xem slot & đặt lịch",
            icon: CalendarClock,
          },
          {
            href: "/admin/audit-logs",
            title: "Nhật ký kiểm toán",
            desc: "Tra cứu lịch sử thao tác nhạy cảm",
            icon: ShieldCheck,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-teal-500/60 hover:bg-teal-50/30 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-500/50 dark:hover:bg-teal-500/5"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="rounded-lg bg-slate-100 p-2 text-slate-600 transition-colors group-hover:bg-teal-100 group-hover:text-teal-700 dark:bg-slate-800 dark:text-slate-300 dark:group-hover:bg-teal-500/20 dark:group-hover:text-teal-300">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {item.desc}
                  </p>
                </div>
              </div>
              <ArrowRight
                className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-600 dark:group-hover:text-teal-400"
                aria-hidden="true"
              />
            </Link>
          );
        })}
      </section>

      {/* Two Operational Panels */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Pending Provider Applications */}
        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Hồ sơ nhà cung cấp gần đây
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hàng đợi xét duyệt hồ sơ (loại trừ bản nháp)
              </p>
            </div>
            <Link
              href="/admin/providers"
              className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
            >
              Xem tất cả
            </Link>
          </div>

          {loading ? (
            <TableSkeleton rows={4} cols={3} />
          ) : pendingApps.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={Building2}
                title="Không có hồ sơ chờ xử lý"
                description="Hàng đợi xét duyệt nhà cung cấp hiện đang trống."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {pendingApps.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                      {item.displayName}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {item.type} · ID {shortId(item.id)}
                    </p>
                  </div>
                  <StatusBadge value={item.application?.status || item.status} />
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Recent Audit Logs */}
        <section className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Nhật ký kiểm toán mới nhất
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Các thao tác quản trị tài khoản gần đây
              </p>
            </div>
            <Link
              href="/admin/audit-logs"
              className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
            >
              Xem tất cả
            </Link>
          </div>

          {loading ? (
            <TableSkeleton rows={4} cols={3} />
          ) : recentLogs.length === 0 ? (
            <div className="p-4">
              <EmptyState
                icon={ShieldCheck}
                title="Chưa có bản ghi kiểm toán"
                description="Các hành động quản trị sẽ tự động được ghi nhận tại đây."
              />
            </div>
          ) : (
            <div className="divide-y divide-slate-200 dark:divide-slate-800">
              {recentLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <StatusBadge value={log.action} />
                      <span className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {log.reason || `Target ${shortId(log.targetId)}`}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {formatDateTime(log.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
