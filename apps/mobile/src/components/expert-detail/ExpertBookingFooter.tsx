import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  formatVnd,
  type BookingServiceMode,
  type PublicServicePackage,
} from '../../services/expertsApi';
import { COLORS, RADII, SPACING } from '../../theme/tokens';

interface ExpertBookingFooterProps {
  selectedPackage: PublicServicePackage | null;
  activeMode: BookingServiceMode;
  updatingLocation: boolean;
  isMissingBaseCoords: boolean;
  isOutOfRadius: boolean;
  isHomeUnavailable: boolean;
  maxRadiusKm: number;
  estimatedTravelFeeVnd: number | null;
  selectedSlot: string | null;
  canContinue: boolean;
  onContinue: () => void;
}

export function ExpertBookingFooter({
  selectedPackage,
  activeMode,
  updatingLocation,
  isMissingBaseCoords,
  isOutOfRadius,
  isHomeUnavailable,
  maxRadiusKm,
  estimatedTravelFeeVnd,
  selectedSlot,
  canContinue,
  onContinue,
}: ExpertBookingFooterProps) {
  return (
    <View style={styles.footer}>
      <View style={styles.footerMeta}>
        <Text style={styles.footerLabel}>
          {selectedPackage
            ? `${selectedPackage.durationMinutes} phút · ${
                activeMode === 'HOME' ? 'Tại nhà' : 'Tại phòng'
              }`
            : 'Chưa chọn gói'}
        </Text>
        <Text style={styles.footerPrice}>
          {selectedPackage ? formatVnd(selectedPackage.priceVnd) : '—'}
        </Text>
        {activeMode === 'HOME' && updatingLocation && (
          <Text style={styles.footerTravelHint}>
            Đang cập nhật phí di chuyển...
          </Text>
        )}
        {selectedPackage && activeMode === 'HOME' && isMissingBaseCoords && (
          <Text style={[styles.footerTravelHint, styles.footerOutOfRadius]}>
            Chưa cập nhật tọa độ gốc
          </Text>
        )}
        {selectedPackage && activeMode === 'HOME' && isOutOfRadius && (
          <Text style={[styles.footerTravelHint, styles.footerOutOfRadius]}>
            Vượt bán kính phục vụ ({maxRadiusKm} km)
          </Text>
        )}
        {selectedPackage &&
          activeMode === 'HOME' &&
          !isHomeUnavailable &&
          estimatedTravelFeeVnd != null && (
            <Text style={styles.footerTravelHint}>
              {estimatedTravelFeeVnd > 0
                ? `+${formatVnd(estimatedTravelFeeVnd)} phí di chuyển dự kiến`
                : 'Miễn phí di chuyển'}
            </Text>
          )}
      </View>
      <Pressable
        onPress={onContinue}
        disabled={!canContinue}
        accessibilityRole="button"
        style={({ pressed }) => [
          styles.ctaBtn,
          !canContinue && styles.ctaBtnDisabled,
          pressed && styles.pressed,
        ]}
      >
        <Text style={[styles.ctaText, !canContinue && styles.ctaTextDisabled]}>
          {isMissingBaseCoords
            ? 'Chưa hỗ trợ'
            : isOutOfRadius
              ? 'Ngoài bán kính'
              : selectedSlot
                ? 'Tiếp tục sàng lọc'
                : 'Chọn giờ hẹn'}
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: Platform.OS === 'ios' ? 28 : SPACING.lg,
  },
  footerMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  footerLabel: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  footerPrice: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  footerTravelHint: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.primaryDark,
  },
  footerOutOfRadius: {
    color: COLORS.danger,
  },
  ctaBtn: {
    flexShrink: 0,
    paddingHorizontal: SPACING.xl,
    paddingVertical: 10,
    minHeight: 48,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaBtnDisabled: {
    backgroundColor: COLORS.border,
  },
  ctaText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.white,
  },
  ctaTextDisabled: {
    color: COLORS.textSecondary,
  },
  pressed: {
    opacity: 0.85,
  },
});
