import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { AvailabilitySlotItem } from '../../services/expertsApi';
import { COLORS, RADII, SPACING } from '../../theme/tokens';

export interface DayOption {
  dateStr: string;
  weekdayLabel: string;
  dayNumber: string;
  isToday: boolean;
}

const WEEKDAY_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];

export const MINUTE_MS = 60_000;
const VN_OFFSET_MS = 7 * 60 * MINUTE_MS;

export function vietnamDate(now: number): string {
  return new Date(now + VN_OFFSET_MS).toISOString().slice(0, 10);
}

// Match the schedule API's minute precision, regardless of device timezone.
export function meetsLeadTime(
  date: string,
  startTime: string,
  now: number
): boolean {
  const start = Date.parse(`${date}T${startTime}:00+07:00`);
  return start / MINUTE_MS >= Math.floor(now / MINUTE_MS) + 30;
}

export function buildNext7Days(today: string): DayOption[] {
  const days: DayOption[] = [];
  const [y, m, d] = today.split('-').map(Number);

  for (let i = 0; i < 7; i++) {
    const dt = new Date(Date.UTC(y, m - 1, d + i));
    const yy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    days.push({
      dateStr: `${yy}-${mm}-${dd}`,
      weekdayLabel: i === 0 ? 'Hôm nay' : WEEKDAY_VI[dt.getUTCDay()],
      dayNumber: dd,
      isToday: i === 0,
    });
  }
  return days;
}

interface ExpertSlotPickerProps {
  dayOptions: DayOption[];
  selectedDate: string;
  slots: AvailabilitySlotItem[];
  slotSource: 'SCHEDULE_ONLY' | 'REAL_SCHEDULE';
  loadingSlots: boolean;
  slotsError: string | null;
  selectedSlot: string | null;
  now: number;
  onSelectDate: (dateStr: string) => void;
  onSelectSlot: (startTime: string) => void;
  onRetrySlots: () => void;
}

export function ExpertSlotPicker({
  dayOptions,
  selectedDate,
  slots,
  slotSource,
  loadingSlots,
  slotsError,
  selectedSlot,
  now,
  onSelectDate,
  onSelectSlot,
  onRetrySlots,
}: ExpertSlotPickerProps) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionTitleRow}>
        <Text style={styles.sectionTitle}>Chọn ngày & giờ trống</Text>
        {slotSource === 'SCHEDULE_ONLY' && (
          <Text style={styles.sourceHint}>Theo lịch làm việc</Text>
        )}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.dateRow}
      >
        {dayOptions.map((day) => {
          const active = day.dateStr === selectedDate;
          return (
            <Pressable
              key={day.dateStr}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (active) return;
                onSelectDate(day.dateStr);
              }}
              style={[styles.datePill, active && styles.datePillActive]}
            >
              <Text
                style={[styles.dateWeekday, active && styles.dateTextActive]}
              >
                {day.weekdayLabel}
              </Text>
              <Text
                style={[styles.dateNumber, active && styles.dateTextActive]}
              >
                {day.dayNumber}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loadingSlots ? (
        <View style={styles.slotsCenter}>
          <ActivityIndicator color={COLORS.primary} />
        </View>
      ) : slotsError ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>{slotsError}</Text>
          <Pressable onPress={onRetrySlots} style={styles.retryInlineBtn}>
            <Text style={styles.retryInlineBtnText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : slots.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>
            Chuyên gia nghỉ hoặc không có khung giờ trống ngày này.
          </Text>
        </View>
      ) : (
        <View style={styles.slotGrid}>
          {slots.map((slot) => {
            const available =
              slot.available && meetsLeadTime(selectedDate, slot.startTime, now);
            const active = selectedSlot === slot.startTime;
            return (
              <Pressable
                key={slot.startTime}
                disabled={!available}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => onSelectSlot(slot.startTime)}
                style={[
                  styles.slotChip,
                  !available && styles.slotChipDisabled,
                  active && styles.slotChipActive,
                ]}
              >
                <Text
                  style={[
                    styles.slotText,
                    !available && styles.slotTextDisabled,
                    active && styles.slotTextActive,
                  ]}
                >
                  {slot.startTime}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: SPACING.sm,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  sourceHint: {
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  dateRow: {
    gap: SPACING.sm,
    paddingVertical: 2,
  },
  datePill: {
    minWidth: 66,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    gap: 2,
  },
  datePillActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  dateWeekday: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  dateNumber: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  dateTextActive: {
    color: COLORS.white,
  },
  slotsCenter: {
    paddingVertical: SPACING.lg,
    alignItems: 'center',
  },
  slotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  slotChip: {
    width: '23%',
    minHeight: 44,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.sm,
  },
  slotChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  slotChipDisabled: {
    backgroundColor: COLORS.surfaceTrack,
    borderColor: COLORS.surfaceTrack,
  },
  slotText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  slotTextActive: {
    color: COLORS.white,
    fontWeight: '700',
  },
  slotTextDisabled: {
    color: COLORS.textPlaceholder,
    textDecorationLine: 'line-through',
  },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 6,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  retryInlineBtn: {
    marginTop: 4,
    minHeight: 44,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryInlineBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.white,
  },
});
