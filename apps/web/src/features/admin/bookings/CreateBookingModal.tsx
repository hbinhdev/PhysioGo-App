"use client";

import { useState, type FormEvent } from "react";
import {
  createBooking,
  formatDateTime,
  formatErrorMessage,
  type AvailabilitySlot,
} from "@/lib/adminApi";
import {
  Modal,
  inputClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/features/admin/ui";
import { useToast } from "@/features/admin/ToastContext";

export function CreateBookingModal({
  slot,
  onClose,
  onCreated,
}: {
  slot: AvailabilitySlot | null;
  onClose: () => void;
  onCreated: () => void;
}) {
  const { pushToast } = useToast();
  const [customerId, setCustomerId] = useState("");
  const [source, setSource] = useState<"COUNTER" | "ONLINE">("COUNTER");
  const [creating, setCreating] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!slot || !customerId.trim()) return;
    setCreating(true);
    try {
      const requestId =
        typeof crypto !== "undefined" && crypto.randomUUID
          ? crypto.randomUUID()
          : `${Date.now()}-0000-4000-8000-000000000000`;
      await createBooking({
        shiftId: slot.shiftId,
        start: slot.start,
        customerId: customerId.trim(),
        source,
        requestId,
      });
      pushToast({ variant: "success", title: "Đã tạo lịch hẹn thành công" });
      setCustomerId("");
      onClose();
      onCreated();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Đặt lịch thất bại",
        description: formatErrorMessage(err),
      });
    } finally {
      setCreating(false);
    }
  }

  return (
    <Modal
      open={!!slot}
      onClose={onClose}
      title="Tạo lịch hẹn mới"
      description={slot ? `Khung giờ: ${formatDateTime(slot.start)}` : undefined}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            UUID Khách hàng (customerId)
          </label>
          <input
            type="text"
            required
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
            placeholder="Nhập UUID tài khoản khách hàng..."
            className={`${inputClass} font-mono text-xs`}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Nguồn đặt lịch
          </label>
          <select
            value={source}
            onChange={(e) => setSource(e.target.value as "COUNTER" | "ONLINE")}
            className={inputClass}
          >
            <option value="COUNTER">COUNTER (Tại quầy)</option>
            <option value="ONLINE">ONLINE (Trực tuyến)</option>
          </select>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={secondaryBtnClass}>
            Hủy
          </button>
          <button type="submit" disabled={creating} className={primaryBtnClass}>
            {creating ? "Đang đặt..." : "Xác nhận đặt lịch"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
