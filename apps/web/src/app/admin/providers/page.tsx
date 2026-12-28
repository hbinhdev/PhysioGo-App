"use client";

import { useCallback, useEffect, useState } from "react";
import { Building2, FolderPlus, Plus, RefreshCw, Search } from "lucide-react";
import {
  formatErrorMessage,
  getApplicationHistory,
  getProviderDetail,
  listProviders,
  listSpecialties,
  shortId,
  unwrapList,
  type ProviderHistoryRecord,
  type ProviderRecord,
  type SpecialtyRecord,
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
import { SegmentedTabs } from "@/features/admin/AdminControls";
import { SpecialtiesModal } from "@/features/admin/providers/SpecialtiesModal";
import { CreateProviderModal } from "@/features/admin/providers/CreateProviderModal";
import { ProviderDetailDrawer } from "@/features/admin/providers/ProviderDetailDrawer";
import { useToast } from "@/features/admin/ToastContext";

export default function AdminProvidersPage() {
  const { pushToast } = useToast();

  const [tab, setTab] = useState<"queue" | "all">("queue");
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [status, setStatus] = useState("");
  const [operation, setOperation] = useState("");

  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<ProviderRecord[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const [specialties, setSpecialties] = useState<SpecialtyRecord[]>([]);
  const [specModalOpen, setSpecModalOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const [selected, setSelected] = useState<ProviderRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [history, setHistory] = useState<ProviderHistoryRecord[]>([]);

  const loadSpecialties = useCallback(async () => {
    try {
      const res = await listSpecialties();
      setSpecialties(unwrapList(res));
    } catch {
      // Non-blocking
    }
  }, []);

  const loadList = useCallback(
    async (cursor?: string) => {
      if (cursor) setLoadingMore(true);
      else setLoading(true);
      try {
        const res = await listProviders(
          {
            search: search || undefined,
            type: type || undefined,
            status: status || undefined,
            operation: operation || undefined,
            limit: 15,
            after: cursor,
          },
          tab === "queue"
        );
        const list = res.data ?? [];
        setItems((prev) => (cursor ? [...prev, ...list] : list));
        setNextCursor(res.meta?.nextCursor ?? null);
      } catch (err) {
        pushToast({
          variant: "error",
          title: "Không tải được danh sách nhà cung cấp",
          description: formatErrorMessage(err),
        });
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [search, type, status, operation, tab, pushToast]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadSpecialties();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadSpecialties]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadList();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadList]);

  const openDetail = useCallback(
    async (provider: ProviderRecord) => {
      setSelected(provider);
      setDetailLoading(true);
      try {
        const detailRes = await getProviderDetail(provider.id, false);
        const fresh = (detailRes.data ?? detailRes) as ProviderRecord;
        setSelected(fresh);
        if (fresh.application?.id) {
          const histRes = await getApplicationHistory(fresh.application.id, 20);
          setHistory(histRes.data ?? []);
        } else {
          setHistory([]);
        }
      } catch (err) {
        pushToast({
          variant: "error",
          title: "Không tải được chi tiết nhà cung cấp",
          description: formatErrorMessage(err),
        });
      } finally {
        setDetailLoading(false);
      }
    },
    [pushToast]
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Nhà cung cấp & Xét duyệt hồ sơ"
        description="Quản lý chuyên khoa, kiểm tra chứng chỉ hành nghề, phê duyệt hồ sơ và trạng thái vận hành."
        actions={
          <>
            <button
              type="button"
              onClick={() => setSpecModalOpen(true)}
              className={secondaryBtnClass}
            >
              <FolderPlus className="h-4 w-4" />
              Chuyên khoa ({specialties.length})
            </button>
            <button
              type="button"
              onClick={() => loadList()}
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
              Tạo nhà cung cấp
            </button>
          </>
        }
      />

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
          <SegmentedTabs
            value={tab}
            onChange={setTab}
            options={[
              { value: "queue", label: "Hàng đợi xét duyệt" },
              { value: "all", label: "Tất cả nhà cung cấp" },
            ]}
          />
          <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
            Đang hiển thị <strong>{items.length}</strong> mục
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
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên phòng khám / chuyên gia..."
              className={`${inputClass} pl-9`}
            />
          </div>

          <select
            value={type}
            onChange={(e) => setType(e.target.value)}
            aria-label="Loại hình"
            className={inputClass}
          >
            <option value="">Tất cả loại hình</option>
            <option value="INDIVIDUAL">INDIVIDUAL (Cá nhân)</option>
            <option value="BUSINESS">BUSINESS (Phòng khám)</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Trạng thái hồ sơ"
            className={inputClass}
          >
            <option value="">Tất cả trạng thái hồ sơ</option>
            <option value="SUBMITTED">SUBMITTED</option>
            <option value="UNDER_REVIEW">UNDER_REVIEW</option>
            <option value="NEEDS_UPDATE">NEEDS_UPDATE</option>
            <option value="APPROVED">APPROVED</option>
            <option value="REJECTED">REJECTED</option>
          </select>

          <select
            value={operation}
            onChange={(e) => setOperation(e.target.value)}
            aria-label="Trạng thái vận hành"
            className={inputClass}
          >
            <option value="">Tất cả vận hành</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="PAUSED">PAUSED</option>
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {loading ? (
          <TableSkeleton rows={6} cols={5} />
        ) : items.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Building2}
              title="Chưa có nhà cung cấp nào"
              description="Thử điều chỉnh bộ lọc hoặc tạo mới hồ sơ nhà cung cấp."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Nhà cung cấp</th>
                  <th className="px-4 py-3 font-medium">Loại hình</th>
                  <th className="px-4 py-3 font-medium">Hồ sơ</th>
                  <th className="px-4 py-3 font-medium">Vận hành</th>
                  <th className="px-4 py-3 text-right font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {items.map((p) => (
                  <tr
                    key={p.id}
                    onClick={() => openDetail(p)}
                    className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {p.displayName}
                      </p>
                      <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
                        {shortId(p.id)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-600 dark:text-slate-300">
                      {p.type}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={p.application?.status || p.status} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge value={p.operation || "—"} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openDetail(p);
                        }}
                        className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400 cursor-pointer"
                      >
                        Xét duyệt
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {nextCursor && (
          <div className="flex justify-center border-t border-slate-200 p-3 dark:border-slate-800">
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => loadList(nextCursor)}
              className={secondaryBtnClass}
            >
              {loadingMore ? "Đang tải thêm..." : "Tải thêm kết quả"}
            </button>
          </div>
        )}
      </div>

      <SpecialtiesModal
        open={specModalOpen}
        specialties={specialties}
        onClose={() => setSpecModalOpen(false)}
        onCreated={loadSpecialties}
      />

      <CreateProviderModal
        open={createOpen}
        specialties={specialties}
        onClose={() => setCreateOpen(false)}
        onCreated={() => loadList()}
      />

      <ProviderDetailDrawer
        provider={selected}
        loading={detailLoading}
        history={history}
        onClose={() => setSelected(null)}
        onMutated={async (p) => {
          await Promise.all([loadList(), openDetail(p)]);
        }}
      />
    </div>
  );
}
