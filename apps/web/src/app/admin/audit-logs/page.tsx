"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw, ShieldCheck } from "lucide-react";
import {
  formatDateTime,
  formatErrorMessage,
  getAuditLogDetail,
  listAuditLogs,
  shortId,
  type AuditLogRecord,
  type PageMeta,
} from "@/lib/adminApi";
import {
  EmptyState,
  PageHeader,
  SlideOver,
  StatusBadge,
  TableSkeleton,
  inputClass,
  secondaryBtnClass,
} from "@/features/admin/ui";
import { DetailMetaGrid, PaginationBar } from "@/features/admin/AdminControls";
import { useToast } from "@/features/admin/ToastContext";

export default function AdminAuditLogsPage() {
  const { pushToast } = useToast();
  const [actionFilter, setActionFilter] = useState("");
  const [actorId, setActorId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [sortOrder, setSortOrder] = useState<"DESC" | "ASC">("DESC");
  const [page, setPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [logs, setLogs] = useState<AuditLogRecord[]>([]);
  const [meta, setMeta] = useState<PageMeta>({
    page: 1,
    limit: 20,
    totalItems: 0,
    totalPages: 1,
  });

  const [selectedLog, setSelectedLog] = useState<AuditLogRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await listAuditLogs({
        page,
        limit: 20,
        action: actionFilter || undefined,
        actorId: actorId || undefined,
        targetId: targetId || undefined,
        sortOrder,
      });
      setLogs(res.data ?? []);
      if (res.meta) setMeta(res.meta);
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Không tải được nhật ký kiểm toán",
        description: formatErrorMessage(err),
      });
    } finally {
      setLoading(false);
    }
  }, [page, actionFilter, actorId, targetId, sortOrder, pushToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadLogs();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadLogs]);

  async function openLogDetail(log: AuditLogRecord) {
    setSelectedLog(log);
    setDetailLoading(true);
    try {
      const res = await getAuditLogDetail(log.id);
      const fresh = res.data ?? (res as AuditLogRecord);
      if (fresh?.id) setSelectedLog(fresh);
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Không tải được chi tiết sự kiện",
        description: formatErrorMessage(err),
      });
    } finally {
      setDetailLoading(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Nhật ký kiểm toán"
        description="Theo dõi toàn bộ hành động quản trị nhạy cảm theo Actor, Target và loại sự kiện."
        actions={
          <button
            type="button"
            onClick={loadLogs}
            disabled={loading}
            className={secondaryBtnClass}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Làm mới
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-2 lg:grid-cols-4">
        <input
          type="text"
          value={actionFilter}
          onChange={(e) => {
            setActionFilter(e.target.value);
            setPage(1);
          }}
          placeholder="Lọc theo action (vd: USER_SUSPENDED)..."
          className={inputClass}
        />
        <input
          type="text"
          value={actorId}
          onChange={(e) => {
            setActorId(e.target.value);
            setPage(1);
          }}
          placeholder="Actor UUID..."
          className={`${inputClass} font-mono text-xs`}
        />
        <input
          type="text"
          value={targetId}
          onChange={(e) => {
            setTargetId(e.target.value);
            setPage(1);
          }}
          placeholder="Target UUID..."
          className={`${inputClass} font-mono text-xs`}
        />
        <select
          value={sortOrder}
          onChange={(e) => {
            setSortOrder(e.target.value as "DESC" | "ASC");
            setPage(1);
          }}
          aria-label="Sắp xếp thời gian"
          className={inputClass}
        >
          <option value="DESC">Mới nhất trước</option>
          <option value="ASC">Cũ nhất trước</option>
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : logs.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ShieldCheck}
              title="Không có bản ghi kiểm toán"
              description="Chưa có dữ liệu khớp với bộ lọc hiện tại."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Thời gian</th>
                  <th className="px-4 py-3 font-medium">Hành động</th>
                  <th className="px-4 py-3 font-medium">Actor</th>
                  <th className="px-4 py-3 font-medium">Target</th>
                  <th className="px-4 py-3 font-medium">Lý do</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {logs.map((log) => (
                  <tr
                    key={log.id}
                    onClick={() => openLogDetail(log)}
                    className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={log.action} />
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                      {log.actorEmail || shortId(log.actorId)}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                      {log.targetEmail || shortId(log.targetId)}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                      {log.reason || "—"}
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
          totalItems={meta.totalItems}
          onPageChange={setPage}
        />
      </div>

      <SlideOver
        open={!!selectedLog}
        onClose={() => setSelectedLog(null)}
        title="Chi tiết sự kiện kiểm toán"
        subtitle={selectedLog?.id}
      >
        {selectedLog && (
          <div className="space-y-4">
            <DetailMetaGrid
              items={[
                { label: "Hành động", value: <StatusBadge value={selectedLog.action} /> },
                {
                  label: "Thời gian",
                  value: (
                    <span className="font-medium text-slate-800 tabular-nums dark:text-slate-200">
                      {formatDateTime(selectedLog.createdAt)}
                    </span>
                  ),
                },
                {
                  label: "Actor ID",
                  value: (
                    <span className="break-all font-mono text-slate-800 dark:text-slate-200">
                      {selectedLog.actorId || "—"}
                    </span>
                  ),
                },
                {
                  label: "Target ID",
                  value: (
                    <span className="break-all font-mono text-slate-800 dark:text-slate-200">
                      {selectedLog.targetId || "—"}
                    </span>
                  ),
                },
              ]}
            />

            {selectedLog.reason && (
              <div className="rounded-xl border border-slate-200 p-3.5 text-xs dark:border-slate-800">
                <p className="font-medium text-slate-500 dark:text-slate-400">Lý do</p>
                <p className="mt-1 text-sm text-slate-900 dark:text-slate-100">
                  {selectedLog.reason}
                </p>
              </div>
            )}

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Payload / Metadata {detailLoading ? "(đang tải...)" : ""}
              </p>
              <pre className="overflow-x-auto rounded-xl border border-slate-200 bg-slate-950 p-4 font-mono text-xs text-slate-100 dark:border-slate-800">
                {JSON.stringify(selectedLog, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </SlideOver>
    </div>
  );
}
