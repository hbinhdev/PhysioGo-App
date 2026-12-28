"use client";

import { useState, type FormEvent } from "react";
import { Ban, KeyRound, PauseCircle, PlayCircle, Shield } from "lucide-react";
import {
  banUser,
  formatDateTime,
  formatErrorMessage,
  reactivateUser,
  revokeUserSessions,
  shortId,
  suspendUser,
  type AdminUserRecord,
  type AuditLogRecord,
  type UserSessionRecord,
} from "@/lib/adminApi";
import {
  SlideOver,
  StatusBadge,
  TableSkeleton,
  dangerBtnClass,
  inputClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/features/admin/ui";
import { DetailMetaGrid, SegmentedTabs } from "@/features/admin/AdminControls";
import { useToast } from "@/features/admin/ToastContext";

type SecurityAction = "suspend" | "ban" | "reactivate" | "revoke";

export function UserDetailDrawer({
  user,
  loading,
  sessions,
  activity,
  onClose,
  onMutated,
}: {
  user: AdminUserRecord | null;
  loading: boolean;
  sessions: UserSessionRecord[];
  activity: AuditLogRecord[];
  onClose: () => void;
  onMutated: (user: AdminUserRecord) => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [drawerTab, setDrawerTab] = useState<"sessions" | "activity">("sessions");
  const [pendingAction, setPendingAction] = useState<SecurityAction | null>(null);
  const [actionReason, setActionReason] = useState("");
  const [suspendUntil, setSuspendUntil] = useState("");
  const [mutating, setMutating] = useState(false);

  async function handleSecurityAction(e: FormEvent) {
    e.preventDefault();
    if (!user || !pendingAction) return;
    if (!actionReason.trim()) {
      pushToast({
        variant: "warning",
        title: "Cần nhập lý do",
        description: "Mọi thao tác bảo mật đều được ghi vào nhật ký kiểm toán.",
      });
      return;
    }

    setMutating(true);
    try {
      if (pendingAction === "suspend") {
        if (!suspendUntil) {
          pushToast({
            variant: "warning",
            title: "Cần chọn thời điểm hết tạm khóa",
          });
          setMutating(false);
          return;
        }
        await suspendUser(
          user.id,
          actionReason.trim(),
          new Date(suspendUntil).toISOString()
        );
      } else if (pendingAction === "ban") {
        await banUser(user.id, actionReason.trim());
      } else if (pendingAction === "reactivate") {
        await reactivateUser(user.id, actionReason.trim());
      } else if (pendingAction === "revoke") {
        await revokeUserSessions(user.id, actionReason.trim());
      }

      pushToast({ variant: "success", title: "Đã thực hiện thao tác bảo mật" });
      setPendingAction(null);
      setActionReason("");
      setSuspendUntil("");
      await onMutated(user);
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
      open={!!user}
      onClose={() => {
        setPendingAction(null);
        onClose();
      }}
      title={user?.email || "Chi tiết tài khoản"}
      subtitle={user?.id}
    >
      {user && (
        <div className="space-y-5">
          <DetailMetaGrid
            items={[
              { label: "Vai trò", value: <StatusBadge value={user.role} /> },
              { label: "Trạng thái", value: <StatusBadge value={user.status} /> },
              {
                label: "Ngày tạo",
                value: (
                  <span className="font-medium text-slate-800 tabular-nums dark:text-slate-200">
                    {formatDateTime(user.createdAt)}
                  </span>
                ),
              },
              {
                label: "Tạm khóa đến",
                value: (
                  <span className="font-medium text-slate-800 tabular-nums dark:text-slate-200">
                    {formatDateTime(user.suspendedUntil)}
                  </span>
                ),
              },
            ]}
          />

          <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Shield className="h-3.5 w-3.5" />
              Thao tác bảo mật
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPendingAction("suspend")}
                className={secondaryBtnClass}
              >
                <PauseCircle className="h-4 w-4 text-amber-500" />
                Tạm khóa
              </button>
              <button
                type="button"
                onClick={() => setPendingAction("ban")}
                className={dangerBtnClass}
              >
                <Ban className="h-4 w-4" />
                Cấm vĩnh viễn
              </button>
              <button
                type="button"
                onClick={() => setPendingAction("reactivate")}
                className={secondaryBtnClass}
              >
                <PlayCircle className="h-4 w-4 text-emerald-500" />
                Kích hoạt lại
              </button>
              <button
                type="button"
                onClick={() => setPendingAction("revoke")}
                className={secondaryBtnClass}
              >
                <KeyRound className="h-4 w-4 text-slate-500" />
                Thu hồi phiên
              </button>
            </div>

            {pendingAction && (
              <form
                onSubmit={handleSecurityAction}
                className="mt-3 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/60"
              >
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Xác nhận thao tác:{" "}
                  <span className="uppercase text-teal-700 dark:text-teal-400">
                    {pendingAction}
                  </span>
                </p>
                {pendingAction === "suspend" && (
                  <div>
                    <label className="mb-1 block text-xs text-slate-600 dark:text-slate-400">
                      Tạm khóa đến thời điểm
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={suspendUntil}
                      onChange={(e) => setSuspendUntil(e.target.value)}
                      className={inputClass}
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs text-slate-600 dark:text-slate-400">
                    Lý do thực hiện (bắt buộc)
                  </label>
                  <input
                    type="text"
                    required
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                    placeholder="Nhập lý do để lưu audit log..."
                    className={inputClass}
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setPendingAction(null)}
                    className={secondaryBtnClass}
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={mutating}
                    className={
                      pendingAction === "ban" ? dangerBtnClass : primaryBtnClass
                    }
                  >
                    {mutating ? "Đang xử lý..." : "Xác nhận"}
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="space-y-3">
            <SegmentedTabs
              value={drawerTab}
              onChange={setDrawerTab}
              options={[
                { value: "sessions", label: `Phiên đang hoạt động (${sessions.length})` },
                { value: "activity", label: `Lịch sử tác động (${activity.length})` },
              ]}
            />

            {loading ? (
              <TableSkeleton rows={3} cols={2} />
            ) : drawerTab === "sessions" ? (
              sessions.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Không có phiên đăng nhập nào đang hoạt động.
                </p>
              ) : (
                <div className="space-y-2">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
                    >
                      <p className="font-mono text-slate-800 dark:text-slate-200">
                        {s.ipAddress || "IP ẩn"} · {shortId(s.id)}
                      </p>
                      {s.userAgent && (
                        <p className="mt-1 truncate text-slate-500 dark:text-slate-400">
                          {s.userAgent}
                        </p>
                      )}
                      <p className="mt-1 text-slate-500 tabular-nums dark:text-slate-400">
                        Hết hạn: {formatDateTime(s.expiresAt)}
                      </p>
                    </div>
                  ))}
                </div>
              )
            ) : activity.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chưa có bản ghi kiểm toán nào tác động lên tài khoản này.
              </p>
            ) : (
              <div className="space-y-2">
                {activity.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge value={log.action} />
                      <span className="text-slate-500 tabular-nums dark:text-slate-400">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                    {log.reason && (
                      <p className="mt-1.5 text-slate-700 dark:text-slate-300">
                        {log.reason}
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
