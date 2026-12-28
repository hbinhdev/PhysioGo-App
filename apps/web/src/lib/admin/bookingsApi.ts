import { adminRequest, buildQuery } from "@/lib/admin/client";

export interface BookingShiftRecord {
  id: string;
  providerId: string;
  specialtyId: string;
  staff: string;
  bed: string;
  start: string;
  end: string;
  duration: number;
  buffer: number;
  price: number;
  status?: string;
  closedAt?: string | null;
}

export interface AvailabilitySlot {
  shiftId: string;
  start: string;
  end?: string;
  staff?: string;
  bed?: string;
  specialtyId?: string;
  price?: number;
  duration?: number;
}

export interface BookingEventRecord {
  id?: string;
  status: string;
  reason?: string | null;
  actorId?: string | null;
  createdAt?: string;
}

export interface BookingRecord {
  id: string;
  shiftId: string;
  providerId?: string;
  specialtyId?: string;
  customerId: string;
  staff?: string;
  bed?: string;
  start: string;
  end?: string;
  duration?: number;
  price?: number;
  source?: "COUNTER" | "ONLINE" | string;
  status: string;
  version: number;
  events?: BookingEventRecord[];
  createdAt?: string;
}

export function listBookingShifts(params: {
  providerId: string;
  date: string;
  staff?: string;
  specialtyId?: string;
}): Promise<BookingShiftRecord[] | { data: BookingShiftRecord[] }> {
  return adminRequest(`/admin/booking-shifts${buildQuery(params)}`);
}

export function createBookingShift(payload: {
  providerId: string;
  specialtyId: string;
  staff: string;
  bed: string;
  start: string;
  end: string;
  duration: number;
  buffer: number;
  price: number;
}): Promise<unknown> {
  return adminRequest("/admin/booking-shifts", { method: "POST", body: payload });
}

export function closeBookingShift(shiftId: string): Promise<unknown> {
  return adminRequest(`/admin/booking-shifts/${shiftId}/close`, {
    method: "PATCH",
  });
}

export function listAvailability(params: {
  providerId: string;
  date: string;
  staff?: string;
  specialtyId?: string;
}): Promise<AvailabilitySlot[] | { data: AvailabilitySlot[] }> {
  return adminRequest(`/admin/availability${buildQuery(params)}`);
}

export function listBookings(params: {
  providerId: string;
  date: string;
  staff?: string;
  specialtyId?: string;
}): Promise<BookingRecord[] | { data: BookingRecord[] }> {
  return adminRequest(`/admin/bookings${buildQuery(params)}`);
}

export function getBookingDetail(
  bookingId: string
): Promise<BookingRecord & { data?: BookingRecord }> {
  return adminRequest(`/admin/bookings/${bookingId}`);
}

export function createBooking(payload: {
  shiftId: string;
  start: string;
  customerId: string;
  source: "COUNTER" | "ONLINE";
  requestId: string;
}): Promise<unknown> {
  return adminRequest("/admin/bookings", { method: "POST", body: payload });
}

export function rescheduleBooking(
  bookingId: string,
  payload: { version: number; shiftId: string; start: string }
): Promise<unknown> {
  return adminRequest(`/admin/bookings/${bookingId}/reschedule`, {
    method: "PATCH",
    body: payload,
  });
}

export function cancelBooking(
  bookingId: string,
  payload: { version: number; reason: string }
): Promise<unknown> {
  return adminRequest(`/admin/bookings/${bookingId}/cancel`, {
    method: "PATCH",
    body: payload,
  });
}

export function recordBookingEvent(
  bookingId: string,
  payload: { version: number; status: "NO_SHOW" | "IN_PROGRESS" | "COMPLETED" }
): Promise<unknown> {
  return adminRequest(`/admin/bookings/${bookingId}/events`, {
    method: "POST",
    body: payload,
  });
}
