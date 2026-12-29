import React, { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DA_NANG_DISTRICTS } from '../constants/locations';
import type { SpecialtyTier } from '../services/authApi';
import type { ExpertSortBy, Gender } from '../services/expertsApi';
import { COLORS, RADII, SPACING } from '../theme/tokens';

export interface ExpertFilterValues {
  specialtyTier: SpecialtyTier | 'ALL';
  gender: Gender | 'ALL';
  pricePreset: 'ALL' | 'UNDER_300K' | 'FROM_300K_TO_500K' | 'OVER_500K';
  district: string | 'ALL';
  sortBy: ExpertSortBy;
}

export function pricePresetToRange(
  preset: ExpertFilterValues['pricePreset']
): { minPrice?: number; maxPrice?: number } {
  switch (preset) {
    case 'UNDER_300K':
      return { maxPrice: 299999 };
    case 'FROM_300K_TO_500K':
      return { minPrice: 300000, maxPrice: 500000 };
    case 'OVER_500K':
      return { minPrice: 500001 };
    default:
      return {};
  }
}

interface FilterSheetModalProps {
  visible: boolean;
  values: ExpertFilterValues;
  isHomeMode: boolean;
  onApply: (next: ExpertFilterValues) => void;
  onClose: () => void;
}

export function FilterSheetModal({
  visible,
  values,
  isHomeMode,
  onApply,
  onClose,
}: FilterSheetModalProps) {
  const [draft, setDraft] = useState<ExpertFilterValues>(values);

  useEffect(() => {
    if (visible) setDraft(values);
  }, [visible, values]);

  const handleReset = () => {
    setDraft({
      specialtyTier: 'ALL',
      gender: 'ALL',
      pricePreset: 'ALL',
      district: 'ALL',
      sortBy: isHomeMode ? 'DISTANCE' : 'RATING_DESC',
    });
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Đóng bộ lọc"
        />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Bộ lọc chuyên gia</Text>
            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityLabel="Đóng"
            >
              <Ionicons name="close" size={22} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}
          >
            <View style={styles.group}>
              <Text style={styles.groupLabel}>Nhóm chuyên môn</Text>
              <View style={styles.chipWrap}>
                {(
                  [
                    { key: 'ALL', label: 'Tất cả' },
                    { key: 'STRETCHING', label: 'Giãn cơ' },
                    { key: 'PHYSIOTHERAPY', label: 'VLTL / Nắn chỉnh' },
                  ] as const
                ).map((item) => {
                  const active = draft.specialtyTier === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() =>
                        setDraft((prev) => ({ ...prev, specialtyTier: item.key }))
                      }
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.group}>
              <Text style={styles.groupLabel}>Giới tính chuyên gia</Text>
              <View style={styles.chipWrap}>
                {(
                  [
                    { key: 'ALL', label: 'Tất cả' },
                    { key: 'MALE', label: 'Nam' },
                    { key: 'FEMALE', label: 'Nữ' },
                    { key: 'OTHER', label: 'Khác' },
                  ] as const
                ).map((item) => {
                  const active = draft.gender === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() =>
                        setDraft((prev) => ({ ...prev, gender: item.key }))
                      }
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {!isHomeMode && (
              <View style={styles.group}>
                <Text style={styles.groupLabel}>Quận / Huyện phòng khám</Text>
                <View style={styles.chipWrap}>
                  {[
                    { key: 'ALL', label: 'Tất cả quận/huyện' },
                    ...DA_NANG_DISTRICTS.map((loc) => ({
                      key: loc.district,
                      label: loc.district.replace(', Đà Nẵng', ''),
                    })),
                  ].map((item) => {
                    const active = draft.district === item.key;
                    return (
                      <Pressable
                        key={item.key}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() =>
                          setDraft((prev) => ({ ...prev, district: item.key }))
                        }
                        style={[styles.chip, active && styles.chipActive]}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            active && styles.chipTextActive,
                          ]}
                        >
                          {item.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}

            <View style={styles.group}>
              <Text style={styles.groupLabel}>Khoảng giá / buổi</Text>
              <View style={styles.chipWrap}>
                {(
                  [
                    { key: 'ALL', label: 'Tất cả mức giá' },
                    { key: 'UNDER_300K', label: 'Dưới 300k' },
                    { key: 'FROM_300K_TO_500K', label: '300k – 500k' },
                    { key: 'OVER_500K', label: 'Trên 500k' },
                  ] as const
                ).map((item) => {
                  const active = draft.pricePreset === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() =>
                        setDraft((prev) => ({ ...prev, pricePreset: item.key }))
                      }
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.group}>
              <Text style={styles.groupLabel}>Sắp xếp theo</Text>
              <View style={styles.chipWrap}>
                {(
                  [
                    ...(isHomeMode
                      ? ([{ key: 'DISTANCE', label: 'Gần nhất' }] as const)
                      : []),
                    { key: 'RATING_DESC', label: 'Đánh giá cao' },
                    { key: 'PRICE_ASC', label: 'Giá thấp → cao' },
                    { key: 'PRICE_DESC', label: 'Giá cao → thấp' },
                  ] as const
                ).map((item) => {
                  const active = draft.sortBy === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() =>
                        setDraft((prev) => ({ ...prev, sortBy: item.key }))
                      }
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          active && styles.chipTextActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              onPress={handleReset}
              accessibilityRole="button"
              style={({ pressed }) => [styles.resetBtn, pressed && styles.pressed]}
            >
              <Text style={styles.resetText}>Đặt lại</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onApply(draft);
                onClose();
              }}
              style={({ pressed }) => [styles.applyBtn, pressed && styles.pressed]}
            >
              <Text style={styles.applyText}>Áp dụng bộ lọc</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: Platform.OS === 'ios' ? 32 : SPACING.xl,
    maxHeight: '80%',
    gap: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceMuted,
  },
  body: {
    gap: SPACING.lg,
    paddingBottom: SPACING.md,
  },
  group: {
    gap: SPACING.sm,
  },
  groupLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  chip: {
    minHeight: 44,
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    justifyContent: 'center',
  },
  chipActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  chipTextActive: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  footer: {
    flexDirection: 'row',
    gap: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
  },
  resetBtn: {
    flex: 1,
    height: 48,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  applyBtn: {
    flex: 2,
    height: 48,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyText: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.white,
  },
  pressed: {
    opacity: 0.85,
  },
});
