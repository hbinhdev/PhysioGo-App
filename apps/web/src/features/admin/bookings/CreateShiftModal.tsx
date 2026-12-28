"use client";

import { useState, type FormEvent } from "react";
import {
  createBookingShift,
  formatErrorMessage,
  type SpecialtyRecord,
} from "@/lib/adminApi";
import {
  Modal,
  inputClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/features/admin/ui";
import { useToast } from "@/features/admin/ToastContext";

export function CreateShiftModal({
  open,
  providerId,
  date,
  specialties,
  onClose,
  onCreated,
}: {
  open: boolean;
  providerId: string;
  date: string;
  specialties: SpecialtyRecord[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const { pushToast } = useToast();
  const [specialtyId, setSpecialtyId] = useState("");
  const [staff, setStaff] = useState("STAFF_01");
  const [bed, setBed] = useState("BED_01");
  const [startTime, setStartTime] = useState("08:00");
  const [endTime, setEndTime] = useState("12:00");
  const [duration, setDuration] = useState("60");
  const [buffer, setBuffer] = useState("15");
  const [price, setPrice] = useState("350000");
  const [saving, setSaving] = useState(false);

  const effectiveSpecId = specialtyId || specialties[0]?.id || "";

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!providerId || !effectiveSpecId) {
      pushToast({
        variant: "warning",
        title: "Thiếu thông tin",
        description: "Cần chọn nhà cung cấp và chuyên khoa.",
      });
      return;
    }
    setSaving(true);
    try {
      await createBookingShift({
        providerId,
        specialtyId: effectiveSpecId,
        staff: staff.trim().toUpperCase(),
        bed: bed.trim().toUpperCase(),
        start: `${date}T${startTime}:00+07:00`,
        end: `${date}T${endTime}:00+07:00`,
        duration: Number(duration),
        buffer: Number(buffer),
        price: Number(price),
      });
      pushToast({ variant: "success", title: "Đã tạo ca làm việc mới" });
      onClose();
      onCreated();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Tạo ca làm việc thất bại",
        description: formatErrorMessage(err),
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Mở ca làm việc mới"
      description={`Tạo khung giờ nhận lịch cho ngày ${date} (UTC+7).`}
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            Chuyên khoa
          </label>
          <select
            required
            value={effectiveSpecId}
            onChange={(e) => setSpecialtyId(e.target.value)}
            className={inputClass}
          >
            <option value="">— Chọn chuyên khoa —</option>
            {specialties.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Mã nhân sự (staff)
            </label>
            <input
              type="text"
              required
              value={staff}
              onChange={(e) => setStaff(e.target.value)}
              className={`${inputClass} font-mono text-xs`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Mã giường (bed)
            </label>
            <input
              type="text"
              required
              value={bed}
              onChange={(e) => setBed(e.target.value)}
              className={`${inputClass} font-mono text-xs`}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Giờ bắt đầu
            </label>
            <input
              type="time"
              required
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className={inputClass}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Giờ kết thúc
            </label>
            <input
              type="time"
              required
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className={inputClass}
            />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Thời lượng (phút)
            </label>
            <input
              type="number"
              min={10}
              required
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Buffer (phút)
            </label>
            <input
              type="number"
              min={0}
              required
              value={buffer}
              onChange={(e) => setBuffer(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Giá (VND)
            </label>
            <input
              type="number"
              min={0}
              step={1000}
              required
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={secondaryBtnClass}>
            Hủy
          </button>
          <button type="submit" disabled={saving} className={primaryBtnClass}>
            {saving ? "Đang tạo..." : "Tạo ca làm việc"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
