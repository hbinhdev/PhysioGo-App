"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarClock, Plus, RefreshCw } from "lucide-react";
import {
  closeBookingShift,
  formatErrorMessage,
  getBookingDetail,
  listAvailability,
  listBookingShifts,
  listBookings,
  listProviders,
  listSpecialties,
  todayInUtc7,
  unwrapList,
  type AvailabilitySlot,
  type BookingRecord,
  type BookingShiftRecord,
  type ProviderRecord,
  type SpecialtyRecord,
} from "@/lib/adminApi";
import {
  EmptyState,
  PageHeader,
  TableSkeleton,
  inputClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/features/admin/ui";
import { SegmentedTabs } from "@/features/admin/AdminControls";
import { CreateShiftModal } from "@/features/admin/bookings/CreateShiftModal";
import { CreateBookingModal } from "@/features/admin/bookings/CreateBookingModal";
import { BookingDetailDrawer } from "@/features/admin/bookings/BookingDetailDrawer";
import {
  AvailabilityGrid,
  BookingsTable,
  ShiftsTable,
} from "@/features/admin/bookings/BookingsTabViews";
import { useToast } from "@/features/admin/ToastContext";

export default function AdminBookingsPage() {
  const { pushToast } = useToast();

  const [providers, setProviders] = useState<ProviderRecord[]>([]);
  const [specialties, setSpecialties] = useState<SpecialtyRecord[]>([]);
  const [providerId, setProviderId] = useState("");
  const [date, setDate] = useState(todayInUtc7);
  const [staffFilter, setStaffFilter] = useState("");
  const [specialtyId, setSpecialtyId] = useState("");

  const [tab, setTab] = useState<"bookings" | "shifts" | "slots">("bookings");
  const [loading, setLoading] = useState(false);

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [shifts, setShifts] = useState<BookingShiftRecord[]>([]);
  const [slots, setSlots] = useState<AvailabilitySlot[]>([]);

  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [bookingSlot, setBookingSlot] = useState<AvailabilitySlot | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    async function initMeta() {
      try {
        const [provRes, specRes] = await Promise.all([
          listProviders({ limit: 50 }, false),
          listSpecialties(),
        ]);
        const provList = provRes.data ?? [];
        setProviders(provList);
        setSpecialties(unwrapList(specRes));
        if (provList[0]?.id) setProviderId(provList[0].id);
      } catch (err) {
        pushToast({
          variant: "error",
          title: "Không tải được danh sách nhà cung cấp",
          description: formatErrorMessage(err),
        });
      }
    }
    void initMeta();
  }, [pushToast]);

  const loadDayData = useCallback(async () => {
    if (!providerId || !date) return;
    setLoading(true);
    try {
      const query = {
        providerId,
        date,
        staff: staffFilter.trim() || undefined,
        specialtyId: specialtyId || undefined,
      };
      const [bookingsRes, shiftsRes, slotsRes] = await Promise.all([
        listBookings(query),
        listBookingShifts(query),
        listAvailability(query),
      ]);
      setBookings(unwrapList(bookingsRes));
      setShifts(unwrapList(shiftsRes));
      setSlots(unwrapList(slotsRes));
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Không tải được dữ liệu lịch hẹn",
        description: formatErrorMessage(err),
      });
    } finally {
      setLoading(false);
    }
  }, [providerId, date, staffFilter, specialtyId, pushToast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadDayData();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadDayData]);

  const openBookingDetail = useCallback(
    async (b: BookingRecord) => {
      setSelectedBooking(b);
      setDetailLoading(true);
      try {
        const res = await getBookingDetail(b.id);
        const fresh = (res.data ?? res) as BookingRecord;
        if (fresh?.id) setSelectedBooking(fresh);
      } catch (err) {
        pushToast({
          variant: "error",
          title: "Không tải được chi tiết lịch hẹn",
          description: formatErrorMessage(err),
        });
      } finally {
        setDetailLoading(false);
      }
    },
    [pushToast]
  );

  async function handleCloseShift(shiftId: string) {
    try {
      await closeBookingShift(shiftId);
      pushToast({
        variant: "success",
        title: "Đã đóng ca làm việc",
        description: "Ca sẽ ngừng nhận lịch mới nhưng không hủy các lịch đã đặt.",
      });
      loadDayData();
    } catch (err) {
      pushToast({
        variant: "error",
        title: "Đóng ca thất bại",
        description: formatErrorMessage(err),
      });
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Lịch hẹn & Ca làm việc"
        description="Điều phối ca làm việc, kiểm tra khung giờ trống và quản lý vòng đời lịch hẹn (UTC+7)."
        actions={
          <>
            <button
              type="button"
              onClick={loadDayData}
              disabled={loading || !providerId}
              className={secondaryBtnClass}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Làm mới
            </button>
            <button
              type="button"
              disabled={!providerId}
              onClick={() => setShiftModalOpen(true)}
              className={primaryBtnClass}
            >
              <Plus className="h-4 w-4" />
              Mở ca làm việc
            </button>
          </>
        }
      />

      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Nhà cung cấp
            </label>
            <select
              value={providerId}
              onChange={(e) => setProviderId(e.target.value)}
              className={inputClass}
            >
              <option value="">— Chọn nhà cung cấp —</option>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.displayName} ({p.type})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Ngày vận hành (UTC+7)
            </label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={`${inputClass} tabular-nums`}
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Chuyên khoa
            </label>
            <select
              value={specialtyId}
              onChange={(e) => setSpecialtyId(e.target.value)}
              className={inputClass}
            >
              <option value="">Tất cả chuyên khoa</option>
              {specialties.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Mã nhân sự (tuỳ chọn)
            </label>
            <input
              type="text"
              value={staffFilter}
              onChange={(e) => setStaffFilter(e.target.value)}
              placeholder="VD: STAFF_01"
              className={`${inputClass} font-mono text-xs`}
            />
          </div>
        </div>

        <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
          <SegmentedTabs
            value={tab}
            onChange={setTab}
            options={[
              { value: "bookings", label: `Lịch hẹn (${bookings.length})` },
              { value: "shifts", label: `Ca làm việc (${shifts.length})` },
              { value: "slots", label: `Slot trống (${slots.length})` },
            ]}
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {!providerId ? (
          <div className="p-6">
            <EmptyState
              icon={CalendarClock}
              title="Chọn nhà cung cấp để xem lịch"
              description="Chọn một nhà cung cấp đã được phê duyệt ở thanh lọc phía trên."
            />
          </div>
        ) : loading ? (
          <TableSkeleton rows={5} cols={5} />
        ) : tab === "bookings" ? (
          <BookingsTable bookings={bookings} onSelect={openBookingDetail} />
        ) : tab === "shifts" ? (
          <ShiftsTable shifts={shifts} onCloseShift={handleCloseShift} />
        ) : (
          <AvailabilityGrid slots={slots} onSelectSlot={setBookingSlot} />
        )}
      </div>

      <CreateShiftModal
        open={shiftModalOpen}
        providerId={providerId}
        date={date}
        specialties={specialties}
        onClose={() => setShiftModalOpen(false)}
        onCreated={loadDayData}
      />

      <CreateBookingModal
        slot={bookingSlot}
        onClose={() => setBookingSlot(null)}
        onCreated={() => {
          setTab("bookings");
          loadDayData();
        }}
      />

      <BookingDetailDrawer
        booking={selectedBooking}
        loading={detailLoading}
        onClose={() => setSelectedBooking(null)}
        onMutated={async (b) => {
          await Promise.all([loadDayData(), openBookingDetail(b)]);
        }}
      />
    </div>
  );
}
