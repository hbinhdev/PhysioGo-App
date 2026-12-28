"use client";

import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  FileCheck2,
  PauseCircle,
  PlayCircle,
  RotateCcw,
  Send,
  XCircle,
} from "lucide-react";
import {
  approveApplication,
  approveProviderDocument,
  downloadProviderDocument,
  formatDateTime,
  formatErrorMessage,
  reactivateProvider,
  rejectApplication,
  rejectProviderDocument,
  reopenApplication,
  requestUpdateApplication,
  shortId,
  startReviewApplication,
  submitProviderApplication,
  suspendProvider,
  type ProviderHistoryRecord,
  type ProviderRecord,
} from "@/lib/adminApi";
import {
  SlideOver,
  StatusBadge,
  dangerBtnClass,
  inputClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/features/admin/ui";
import { DetailMetaGrid } from "@/features/admin/AdminControls";
import { ProviderDocumentsSection } from "@/features/admin/providers/ProviderDocumentsSection";
import { useToast } from "@/features/admin/ToastContext";

type DecisionMode =
  | "approve"
  | "reject"
  | "request-update"
  | "reopen"
  | "suspend-op"
  | "reactivate-op"
  | "reject-doc"
  | null;

export function ProviderDetailDrawer({
  provider,
  loading,
  history,
  onClose,
  onMutated,
}: {
  provider: ProviderRecord | null;
  loading: boolean;
  history: ProviderHistoryRecord[];
  onClose: () => void;
  onMutated: (provider: ProviderRecord) => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [mutating, setMutating] = useState(false);
  const [decisionMode, setDecisionMode] = useState<DecisionMode>(null);
  const [decisionTargetDocId, setDecisionTargetDocId] = useState<string | null>(null);
  const [decisionReason, setDecisionReason] = useState("");
  const [internalNote, setInternalNote] = useState("");
  const [requiredDocsText, setRequiredDocsText] = useState("CERTIFICATE");

  async function runQuickWorkflow(action: "submit" | "start-review") {
    if (!provider?.application) return;
    setMutating(true);
    try {
      if (action === "submit") {
        await submitProviderApplication(
          provider.application.id,
          provider.application.version
        );
      } else {
        await startReviewApplication(
          provider.application.id,
          provider.application.version
        );
      }
      pushToast({ variant: "success", title: "Đã cập nhật trạng thái hồ sơ" });
      await onMutated(provider);
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Thao tác thất bại",
        description: formatErrorMessage(err),
      });
    } finally {
      setMutating(false);
    }
  }

  async function handleApproveDoc(docId: string) {
    if (!provider?.application) return;
    setMutating(true);
    try {
      await approveProviderDocument(docId, provider.application.version);
      pushToast({ variant: "success", title: "Đã duyệt tài liệu" });
      await onMutated(provider);
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Duyệt tài liệu thất bại",
        description: formatErrorMessage(err),
      });
    } finally {
      setMutating(false);
    }
  }

  async function handleDownloadDoc(docId: string) {
    try {
      await downloadProviderDocument(docId);
      pushToast({ variant: "info", title: "Đang tải tài liệu xuống" });
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Tải tài liệu thất bại",
        description: formatErrorMessage(err),
      });
    }
  }

  async function handleDecisionSubmit(e: FormEvent) {
    e.preventDefault();
    if (!provider || !decisionMode) return;
    setMutating(true);
    try {
      const app = provider.application;
      if (decisionMode === "approve" && app) {
        const specIds =
          provider.specialties?.map((s) => s.id) ??
          provider.approvedSpecialtyIds ??
          [];
        await approveApplication(app.id, {
          version: app.version,
          approvedSpecialtyIds: specIds,
          internalNote: internalNote.trim() || undefined,
        });
      } else if (decisionMode === "reject" && app) {
        await rejectApplication(app.id, {
          version: app.version,
          reason: decisionReason.trim(),
        });
      } else if (decisionMode === "request-update" && app) {
        const reqDocs = requiredDocsText
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        await requestUpdateApplication(app.id, {
          version: app.version,
          reason: decisionReason.trim(),
          requiredDocuments: reqDocs,
        });
      } else if (decisionMode === "reopen" && app) {
        await reopenApplication(app.id, {
          version: app.version,
          reason: decisionReason.trim(),
        });
      } else if (decisionMode === "reject-doc" && app && decisionTargetDocId) {
        await rejectProviderDocument(
          decisionTargetDocId,
          app.version,
          decisionReason.trim()
        );
      } else if (decisionMode === "suspend-op") {
        await suspendProvider(
          provider.id,
          provider.version ?? 1,
          decisionReason.trim()
        );
      } else if (decisionMode === "reactivate-op") {
        await reactivateProvider(
          provider.id,
          provider.version ?? 1,
          decisionReason.trim()
        );
      }

      pushToast({ variant: "success", title: "Đã cập nhật hồ sơ nhà cung cấp" });
      setDecisionMode(null);
      setDecisionReason("");
      setInternalNote("");
      await onMutated(provider);
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Thao tác thất bại",
        description: formatErrorMessage(err),
      });
    } finally {
      setMutating(false);
    }
  }

  return (
    <SlideOver
      open={!!provider}
      onClose={() => {
        setDecisionMode(null);
        onClose();
      }}
      title={provider?.displayName || "Chi tiết nhà cung cấp"}
      subtitle={
        provider
          ? `Provider ${shortId(provider.id)} · App v${provider.application?.version ?? "—"}`
          : undefined
      }
    >
      {provider && (
        <div className="space-y-5">
          <DetailMetaGrid
            items={[
              {
                label: "Loại hình",
                value: (
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {provider.type}
                  </span>
                ),
              },
              {
                label: "Hồ sơ",
                value: (
                  <StatusBadge value={provider.application?.status || provider.status} />
                ),
              },
              {
                label: "Vận hành",
                value: <StatusBadge value={provider.operation || "—"} />,
              },
              {
                label: "Version",
                value: (
                  <span className="font-mono text-slate-800 tabular-nums dark:text-slate-200">
                    App v{provider.application?.version ?? "—"} / Prov v
                    {provider.version ?? "—"}
                  </span>
                ),
              },
            ]}
          />

          <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Luồng xét duyệt & vận hành
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={mutating}
                onClick={() => runQuickWorkflow("submit")}
                className={secondaryBtnClass}
              >
                <Send className="h-3.5 w-3.5" />
                Submit
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => runQuickWorkflow("start-review")}
                className={secondaryBtnClass}
              >
                <FileCheck2 className="h-3.5 w-3.5 text-sky-500" />
                Nhận duyệt
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => setDecisionMode("approve")}
                className={primaryBtnClass}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Phê duyệt
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => setDecisionMode("request-update")}
                className={secondaryBtnClass}
              >
                Yêu cầu bổ sung
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => setDecisionMode("reject")}
                className={dangerBtnClass}
              >
                <XCircle className="h-3.5 w-3.5" />
                Từ chối
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => setDecisionMode("reopen")}
                className={secondaryBtnClass}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Mở lại
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => setDecisionMode("suspend-op")}
                className={secondaryBtnClass}
              >
                <PauseCircle className="h-3.5 w-3.5 text-amber-500" />
                Tạm dừng VH
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => setDecisionMode("reactivate-op")}
                className={secondaryBtnClass}
              >
                <PlayCircle className="h-3.5 w-3.5 text-emerald-500" />
                Kích hoạt VH
              </button>
            </div>

            {decisionMode && (
              <form
                onSubmit={handleDecisionSubmit}
                className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/60"
              >
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Xác nhận:{" "}
                  <span className="uppercase text-teal-700 dark:text-teal-400">
                    {decisionMode}
                  </span>
                </p>
                {decisionMode === "approve" ? (
                  <div>
                    <label className="mb-1 block text-xs text-slate-600 dark:text-slate-400">
                      Ghi chú nội bộ (tùy chọn)
                    </label>
                    <input
                      type="text"
                      value={internalNote}
                      onChange={(e) => setInternalNote(e.target.value)}
                      placeholder="Ghi chú nội bộ..."
                      className={inputClass}
                    />
                  </div>
                ) : (
                  <>
                    {decisionMode === "request-update" && (
                      <div>
                        <label className="mb-1 block text-xs text-slate-600 dark:text-slate-400">
                          Loại tài liệu cần bổ sung (phân cách bởi dấu phẩy)
                        </label>
                        <input
                          type="text"
                          required
                          value={requiredDocsText}
                          onChange={(e) => setRequiredDocsText(e.target.value)}
                          placeholder="CERTIFICATE, IDENTITY_FRONT"
                          className={`${inputClass} font-mono text-xs`}
                        />
                      </div>
                    )}
                    <div>
                      <label className="mb-1 block text-xs text-slate-600 dark:text-slate-400">
                        Lý do (bắt buộc)
                      </label>
                      <input
                        type="text"
                        required
                        value={decisionReason}
                        onChange={(e) => setDecisionReason(e.target.value)}
                        placeholder="Nhập lý do chi tiết..."
                        className={inputClass}
                      />
                    </div>
                  </>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDecisionMode(null)}
                    className={secondaryBtnClass}
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={mutating}
                    className={
                      decisionMode === "reject" || decisionMode === "reject-doc"
                        ? dangerBtnClass
                        : primaryBtnClass
                    }
                  >
                    {mutating ? "Đang xử lý..." : "Xác nhận"}
                  </button>
                </div>
              </form>
            )}
          </div>

          <ProviderDocumentsSection
            documents={provider.documents}
            loading={loading}
            mutating={mutating}
            onDownload={handleDownloadDoc}
            onApprove={handleApproveDoc}
            onReject={(docId) => {
              setDecisionTargetDocId(docId);
              setDecisionMode("reject-doc");
            }}
          />

          <div className="space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Lịch sử xét duyệt ({history.length})
            </p>
            {history.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chưa có lịch sử chuyển trạng thái.
              </p>
            ) : (
              <div className="space-y-2">
                {history.map((h, idx) => (
                  <div
                    key={h.id ?? `${idx}-${h.version}`}
                    className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge value={h.action || h.status} />
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        v{h.version ?? "—"} · {formatDateTime(h.createdAt)}
                      </span>
                    </div>
                    {h.reason && (
                      <p className="mt-1.5 text-slate-700 dark:text-slate-300">
                        {h.reason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </SlideOver>
  );
}
