"use client";

import { Download } from "lucide-react";
import {
  formatDateTime,
  shortId,
  type ProviderDocumentRecord,
} from "@/lib/adminApi";
import { StatusBadge, TableSkeleton } from "@/features/admin/ui";

export function ProviderDocumentsSection({
  documents,
  loading,
  mutating,
  onDownload,
  onApprove,
  onReject,
}: {
  documents?: ProviderDocumentRecord[];
  loading: boolean;
  mutating: boolean;
  onDownload: (docId: string) => void;
  onApprove: (docId: string) => void;
  onReject: (docId: string) => void;
}) {
  return (
    <div className="space-y-2.5">
      <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
        Tài liệu xác minh ({documents?.length ?? 0})
      </p>
      {loading ? (
        <TableSkeleton rows={2} cols={2} />
      ) : !documents || documents.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Hồ sơ chưa có tài liệu nào được tải lên.
        </p>
      ) : (
        <div className="space-y-2">
          {documents.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {doc.kind}
                  </span>
                  <StatusBadge value={doc.status} />
                </div>
                <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {shortId(doc.id)}
                  {doc.expiresAt ? ` · HH: ${formatDateTime(doc.expiresAt)}` : ""}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onDownload(doc.id)}
                  className="rounded-md border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                  title="Tải xuống"
                >
                  <Download className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={mutating}
                  onClick={() => onApprove(doc.id)}
                  className="rounded-md bg-emerald-50 px-2 py-1 font-medium text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/15 dark:text-emerald-300 cursor-pointer"
                >
                  Duyệt
                </button>
                <button
                  type="button"
                  disabled={mutating}
                  onClick={() => onReject(doc.id)}
                  className="rounded-md bg-rose-50 px-2 py-1 font-medium text-rose-700 hover:bg-rose-100 dark:bg-rose-500/15 dark:text-rose-300 cursor-pointer"
                >
                  Từ chối
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
