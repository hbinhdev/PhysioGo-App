"use client";

import { CalendarClock, Clock, Lock } from "lucide-react";
import {
  formatDateTime,
  formatVnd,
  shortId,
  type AvailabilitySlot,
  type BookingRecord,
  type BookingShiftRecord,
} from "@/lib/adminApi";
import { EmptyState, StatusBadge } from "@/features/admin/ui";

export function BookingsTable({
  bookings,
  onSelect,
}: {
  bookings: BookingRecord[];
  onSelect: (b: BookingRecord) => void;
}) {
  if (bookings.length === 0) {
    return (
      <div className="p-6">
        <EmptyState
          icon={CalendarClock}
          title="Chưa có lịch hẹn trong ngày này"
          description="Chuyển sang tab Slot trống để đặt lịch mới hoặc mở thêm ca làm việc."
        />
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
          <tr>
            <th className="px-4 py-3 font-medium">Giờ hẹn</th>
            <th className="px-4 py-3 font-medium">Khách hàng / Mã</th>
            <th className="px-4 py-3 font-medium">Nhân sự / Giường</th>
            <th className="px-4 py-3 font-medium">Giá</th>
            <th className="px-4 py-3 font-medium">Trạng thái</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
          {bookings.map((b) => (
            <tr
              key={b.id}
              onClick={() => onSelect(b)}
              className="transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
            >
              <td className="whitespace-nowrap px-4 py-3 text-xs font-medium text-slate-900 tabular-nums dark:text-slate-100">
                {formatDateTime(b.start)}
              </td>
              <td className="px-4 py-3">
                <p className="font-mono text-xs text-slate-800 dark:text-slate-200">
                  KH: {shortId(b.customerId)}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Nguồn: {b.source || "—"}
                </p>
              </td>
              <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                {b.staff || "—"} / {b.bed || "—"}
              </td>
              <td className="px-4 py-3 text-xs font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                {formatVnd(b.price)}
              </td>
              <td className="px-4 py-3">
                <StatusBadge value={b.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ShiftsTable({
  shifts,
  onCloseShift,
}: {
  shifts: BookingShiftRecord[];
  onCloseShift: (shiftId: string) => void;
}) {
  if (shifts.length === 0) {
    return (
      <div className="p-6">
        <EmptyState
          icon={Clock}
          title="Chưa có ca làm việc nào"
          description="Bấm 'Mở ca làm việc' để tạo khung giờ nhận lịch cho ngày này."
        />
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
          <tr>
            <th className="px-4 py-3 font-medium">Khung giờ</th>
            <th className="px-4 py-3 font-medium">Nhân sự / Giường</th>
            <th className="px-4 py-3 font-medium">Thời lượng + Buffer</th>
            <th className="px-4 py-3 font-medium">Giá</th>
            <th className="px-4 py-3 font-medium">Trạng thái</th>
            <th className="px-4 py-3 text-right font-medium">Thao tác</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
          {shifts.map((sh) => {
            const isClosed = Boolean(sh.closedAt) || sh.status === "CLOSED";
            return (
              <tr key={sh.id}>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-800 tabular-nums dark:text-slate-200">
                  {formatDateTime(sh.start)} → {formatDateTime(sh.end)}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-700 dark:text-slate-300">
                  {sh.staff} / {sh.bed}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600 tabular-nums dark:text-slate-400">
                  {sh.duration}p + {sh.buffer}p
                </td>
                <td className="px-4 py-3 text-xs font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                  {formatVnd(sh.price)}
                </td>
                <td className="px-4 py-3">
                  <StatusBadge value={isClosed ? "CLOSED" : sh.status || "OPEN"} />
                </td>
                <td className="px-4 py-3 text-right">
                  {!isClosed && (
                    <button
                      type="button"
                      onClick={() => onCloseShift(sh.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Lock className="h-3 w-3" />
                      Đóng ca
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function AvailabilityGrid({
  slots,
  onSelectSlot,
}: {
  slots: AvailabilitySlot[];
  onSelectSlot: (slot: AvailabilitySlot) => void;
}) {
  if (slots.length === 0) {
    return (
      <div className="p-6">
        <EmptyState
          icon={Clock}
          title="Không có khung giờ trống"
          description="Tất cả slot đã được đặt hoặc chưa có ca làm việc mở trong ngày này."
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
      {slots.map((slot, idx) => (
        <button
          key={`${slot.shiftId}-${slot.start}-${idx}`}
          type="button"
          onClick={() => onSelectSlot(slot)}
          className="flex flex-col items-start rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-left transition-colors hover:border-teal-600 hover:bg-teal-50/40 dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-teal-400 dark:hover:bg-teal-500/10 cursor-pointer"
        >
          <div className="flex w-full items-center justify-between gap-2">
            <span className="text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
              {formatDateTime(slot.start)}
            </span>
            <span className="rounded bg-teal-100 px-1.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-500/20 dark:text-teal-300">
              Đặt ngay
            </span>
          </div>
          <p className="mt-1 font-mono text-xs text-slate-500 dark:text-slate-400">
            {slot.staff || "—"} / {slot.bed || "—"} · Shift {shortId(slot.shiftId)}
          </p>
          {slot.price !== undefined && (
            <p className="mt-1.5 text-xs font-semibold text-teal-700 tabular-nums dark:text-teal-400">
              {formatVnd(slot.price)}
            </p>
          )}
        </button>
      ))}
    </div>
  );
}
