import { Injectable } from '@nestjs/common';
import type {
  AvailabilitySlotItem,
  BookingServiceMode,
  ServiceMode,
} from '@app/shared';

export interface ScheduleWindow {
  dayOfWeek: number;
  enabled: boolean;
  startTime: string;
  endTime: string;
  serviceMode: ServiceMode;
}

export interface SlotGenerationInput {
  expertProfileId: string;
  date: string;
  serviceMode: BookingServiceMode;
  durationMinutes: number;
  bufferMinutes: number;
  schedule: ScheduleWindow | null;
  now?: Date;
}

export interface SlotGenerationResult {
  slotSource: 'SCHEDULE_ONLY' | 'REAL_SCHEDULE';
  slots: AvailabilitySlotItem[];
}

export const AVAILABILITY_SLOT_PROVIDER = Symbol('AVAILABILITY_SLOT_PROVIDER');

/**
 * Extension point for T-14 (conflict detection with bookings + travel buffer + Redis locks).
 */
export interface AvailabilitySlotProvider {
  generateSlots(input: SlotGenerationInput): Promise<SlotGenerationResult>;
}

const SLOT_STEP_MINUTES = 30;
const VN_TIME_ZONE = 'Asia/Ho_Chi_Minh';

export function parseTimeToMinutes(hhmm: string): number {
  const [hours, minutes] = hhmm.split(':').map(Number);
  return hours * 60 + minutes;
}

export function formatMinutesToTime(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

export function getVietnamTodayAndMinutes(now: Date = new Date()): {
  dateStr: string;
  minutesSinceMidnight: number;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: VN_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));
  return {
    dateStr: `${get('year')}-${get('month')}-${get('day')}`,
    minutesSinceMidnight: hour * 60 + minute,
  };
}

export function isValidCalendarDateStr(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function getDayOfWeekForDateStr(dateStr: string): number {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

@Injectable()
export class ScheduleOnlySlotProvider implements AvailabilitySlotProvider {
  async generateSlots(
    input: SlotGenerationInput,
  ): Promise<SlotGenerationResult> {
    const { schedule, serviceMode, durationMinutes, date } = input;
    if (
      !schedule ||
      !schedule.enabled ||
      (schedule.serviceMode !== 'BOTH' && schedule.serviceMode !== serviceMode)
    ) {
      return { slotSource: 'SCHEDULE_ONLY', slots: [] };
    }

    const startMinutes = parseTimeToMinutes(schedule.startTime);
    const endMinutes = parseTimeToMinutes(schedule.endTime);
    if (startMinutes >= endMinutes) {
      return { slotSource: 'SCHEDULE_ONLY', slots: [] };
    }

    const vnNow = getVietnamTodayAndMinutes(input.now);
    const isToday = date === vnNow.dateStr;
    const minStartForToday = vnNow.minutesSinceMidnight + 30;

    const slots: AvailabilitySlotItem[] = [];
    for (
      let cursor = startMinutes;
      cursor + durationMinutes <= endMinutes;
      cursor += SLOT_STEP_MINUTES
    ) {
      const isPast = isToday && cursor < minStartForToday;
      slots.push({
        startTime: formatMinutesToTime(cursor),
        endTime: formatMinutesToTime(cursor + durationMinutes),
        available: !isPast,
        ...(isPast ? { reason: 'PAST' as const } : {}),
      });
    }

    return {
      slotSource: 'SCHEDULE_ONLY',
      slots,
    };
  }
}
