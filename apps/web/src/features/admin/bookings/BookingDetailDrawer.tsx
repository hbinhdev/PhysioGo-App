"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, Play, UserX, XCircle } from "lucide-react";
import {
  cancelBooking,
  formatDateTime,
  formatErrorMessage,
  formatVnd,
  recordBookingEvent,
  rescheduleBooking,
  shortId,
  type BookingRecord,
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
import { useToast } from "@/features/admin/ToastContext";

export function BookingDetailDrawer({
  booking,
  loading,
  onClose,
  onMutated,
}: {
  booking: BookingRecord | null;
  loading: boolean;
  onClose: () => void;
  onMutated: (booking: BookingRecord) => Promise<void>;
}) {
  const { pushToast } = useToast();
  const [mutating, setMutating] = useState(false);
  const [mode, setMode] = useState<"cancel" | "reschedule" | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [rescheduleShiftId, setRescheduleShiftId] = useState("");
  const [rescheduleStart, setRescheduleStart] = useState("");

  async function handleEvent(status: "IN_PROGRESS" | "COMPLETED" | "NO_SHOW") {
    if (!booking) return;
    setMutating(true);
    try {
      await recordBookingEvent(booking.id, { version: booking.version, status });
      pushToast({ variant: "success", title: `Đã chuyển trạng thái sang ${status}` });
      await onMutated(booking);
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Cập nhật trạng thái thất bại",
        description: formatErrorMessage(err),
      });
    } finally {
      setMutating(false);
    }
  }

  async function handleCancel(e: FormEvent) {
    e.preventDefault();
    if (!booking || !cancelReason.trim()) return;
    setMutating(true);
    try {
      await cancelBooking(booking.id, {
        version: booking.version,
        reason: cancelReason.trim(),
      });
      pushToast({ variant: "success", title: "Đã hủy lịch hẹn và giải phóng slot" });
      setMode(null);
      setCancelReason("");
      await onMutated(booking);
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Hủy lịch thất bại",
        description: formatErrorMessage(err),
      });
    } finally {
      setMutating(false);
    }
  }

  async function handleReschedule(e: FormEvent) {
    e.preventDefault();
    if (!booking || !rescheduleShiftId.trim() || !rescheduleStart.trim()) return;
    setMutating(true);
    try {
      await rescheduleBooking(booking.id, {
        version: booking.version,
        shiftId: rescheduleShiftId.trim(),
        start: rescheduleStart.trim(),
      });
      pushToast({ variant: "success", title: "Đã đổi lịch hẹn thành công" });
      setMode(null);
      await onMutated(booking);
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Đổi lịch thất bại",
        description: formatErrorMessage(err),
      });
    } finally {
      setMutating(false);
    }
  }

  return (
    <SlideOver
      open={!!booking}
      onClose={() => {
        setMode(null);
        onClose();
      }}
      title="Chi tiết lịch hẹn"
      subtitle={booking ? `${booking.id} · v${booking.version}` : undefined}
    >
      {booking && (
        <div className="space-y-5">
          <DetailMetaGrid
            items={[
              { label: "Trạng thái", value: <StatusBadge value={booking.status} /> },
              {
                label: "Giá đã chốt",
                value: (
                  <span className="font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                    {formatVnd(booking.price)}
                  </span>
                ),
              },
              {
                label: "Thời gian hẹn",
                value: (
                  <span className="font-medium text-slate-800 tabular-nums dark:text-slate-200">
                    {formatDateTime(booking.start)}
                  </span>
                ),
              },
              {
                label: "Khách hàng",
                value: (
                  <span className="truncate font-mono text-slate-800 dark:text-slate-200">
                    {shortId(booking.customerId)}
                  </span>
                ),
              },
            ]}
          />

          <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Cập nhật tiến trình
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={mutating}
                onClick={() => handleEvent("IN_PROGRESS")}
                className={secondaryBtnClass}
              >
                <Play className="h-3.5 w-3.5 text-sky-500" />
                Bắt đầu
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => handleEvent("COMPLETED")}
                className={primaryBtnClass}
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Hoàn thành
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => handleEvent("NO_SHOW")}
                className={secondaryBtnClass}
              >
                <UserX className="h-3.5 w-3.5 text-rose-500" />
                Khách vắng
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => {
                  setRescheduleShiftId(booking.shiftId);
                  setRescheduleStart(booking.start);
                  setMode(mode === "reschedule" ? null : "reschedule");
                }}
                className={secondaryBtnClass}
              >
                Đổi lịch
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => setMode(mode === "cancel" ? null : "cancel")}
                className={dangerBtnClass}
              >
                <XCircle className="h-3.5 w-3.5" />
                Hủy lịch
              </button>
            </div>

            {mode === "cancel" && (
              <form
                onSubmit={handleCancel}
                className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/60"
              >
                <input
                  type="text"
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Lý do hủy lịch hẹn..."
                  className={inputClass}
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setMode(null)}
                    className={secondaryBtnClass}
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={mutating}
                    className={dangerBtnClass}
                  >
                    Xác nhận hủy
                  </button>
                </div>
              </form>
            )}

            {mode === "reschedule" && (
              <form
                onSubmit={handleReschedule}
                className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/60"
              >
                <input
                  type="text"
                  required
                  value={rescheduleShiftId}
                  onChange={(e) => setRescheduleShiftId(e.target.value)}
                  placeholder="Shift UUID mới..."
                  className={`${inputClass} font-mono text-xs`}
                />
                <input
                  type="text"
                  required
                  value={rescheduleStart}
                  onChange={(e) => setRescheduleStart(e.target.value)}
                  placeholder="ISO timestamp mới (vd: 2026-12-27T09:00:00+07:00)"
                  className={`${inputClass} font-mono text-xs`}
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setMode(null)}
                    className={secondaryBtnClass}
                  >
                    Đóng
                  </button>
                  <button
                    type="submit"
                    disabled={mutating}
                    className={primaryBtnClass}
                  >
                    Lưu đổi lịch
                  </button>
                </div>
              </form>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Lịch sử sự kiện {loading ? "(đang tải...)" : ""}
            </p>
            {!booking.events || booking.events.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Chưa có sự kiện nào được ghi nhận.
              </p>
            ) : (
              <div className="space-y-2">
                {booking.events.map((ev, idx) => (
                  <div
                    key={ev.id ?? idx}
                    className="rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge value={ev.status} />
                      <span className="text-slate-500 tabular-nums dark:text-slate-400">
                        {formatDateTime(ev.createdAt)}
                      </span>
                    </div>
                    {ev.reason && (
                      <p className="mt-1 text-slate-700 dark:text-slate-300">
                        {ev.reason}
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
