import type { ServiceMode, WeeklyScheduleSlot } from '@app/shared';

export function buildDefaultWeeklySlots(
  serviceMode: ServiceMode = 'BOTH',
): WeeklyScheduleSlot[] {
  return [1, 2, 3, 4, 5, 6, 0].map((dayOfWeek) => ({
    dayOfWeek,
    enabled: dayOfWeek !== 0,
    startTime: '08:00',
    endTime: '17:30',
    serviceMode,
  }));
}

export const DEFAULT_WEEKLY_SLOTS: WeeklyScheduleSlot[] =
  buildDefaultWeeklySlots('BOTH');
