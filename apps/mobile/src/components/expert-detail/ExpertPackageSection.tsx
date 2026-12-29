import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  formatVnd,
  type BookingServiceMode,
  type PublicExpertDetail,
  type PublicServicePackage,
} from '../../services/expertsApi';
import { COLORS, RADII, SPACING } from '../../theme/tokens';

interface ExpertPackageSectionProps {
  detail: PublicExpertDetail;
  activeMode: BookingServiceMode;
  activePackages: PublicServicePackage[];
  selectedPackageId: string | null;
  locationLabel: string;
  locationRefreshError: string | null;
  isMissingBaseCoords: boolean;
  isOutOfRadius: boolean;
  onSwitchMode: (mode: BookingServiceMode) => void;
  onOpenAddressModal: () => void;
  onRetryDetail: () => void;
  onSelectPackage: (packageId: string) => void;
}

export function ExpertPackageSection({
  detail,
  activeMode,
  activePackages,
  selectedPackageId,
  locationLabel,
  locationRefreshError,
  isMissingBaseCoords,
  isOutOfRadius,
  onSwitchMode,
  onOpenAddressModal,
  onRetryDetail,
  onSelectPackage,
}: ExpertPackageSectionProps) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Gói dịch vụ</Text>
      <View style={styles.modeTabs}>
        <Pressable
          onPress={() => onSwitchMode('HOME')}
          disabled={!detail.acceptsHome}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeMode === 'HOME' }}
          style={[
            styles.modeTab,
            activeMode === 'HOME' && styles.modeTabActive,
            !detail.acceptsHome && styles.modeTabDisabled,
          ]}
        >
          <Ionicons
            name="home-outline"
            size={16}
            color={
              activeMode === 'HOME'
                ? COLORS.primaryDark
                : !detail.acceptsHome
                  ? COLORS.textPlaceholder
                  : COLORS.textMuted
            }
          />
          <Text
            style={[
              styles.modeTabText,
              activeMode === 'HOME' && styles.modeTabTextActive,
              !detail.acceptsHome && styles.modeTabTextDisabled,
            ]}
          >
            Tại nhà ({detail.homePackages.length})
          </Text>
        </Pressable>

        <Pressable
          onPress={() => onSwitchMode('CLINIC')}
          disabled={!detail.acceptsClinic}
          accessibilityRole="tab"
          accessibilityState={{ selected: activeMode === 'CLINIC' }}
          style={[
            styles.modeTab,
            activeMode === 'CLINIC' && styles.modeTabActive,
            !detail.acceptsClinic && styles.modeTabDisabled,
          ]}
        >
          <Ionicons
            name="medkit-outline"
            size={16}
            color={
              activeMode === 'CLINIC'
                ? COLORS.primaryDark
                : !detail.acceptsClinic
                  ? COLORS.textPlaceholder
                  : COLORS.textMuted
            }
          />
          <Text
            style={[
              styles.modeTabText,
              activeMode === 'CLINIC' && styles.modeTabTextActive,
              !detail.acceptsClinic && styles.modeTabTextDisabled,
            ]}
          >
            Tại phòng ({detail.clinicPackages.length})
          </Text>
        </Pressable>
      </View>

      {activeMode === 'HOME' && detail.acceptsHome && (
        <Pressable
          onPress={onOpenAddressModal}
          style={({ pressed }) => [styles.addressBar, pressed && styles.pressed]}
        >
          <View style={styles.addressIconWrap}>
            <Ionicons name="navigate" size={16} color={COLORS.primary} />
          </View>
          <View style={styles.addressMeta}>
            <Text style={styles.addressLabel}>Địa chỉ phục vụ tại nhà</Text>
            <Text style={styles.addressValue} numberOfLines={1}>
              {locationLabel}
            </Text>
          </View>
          <Text style={styles.addressChange}>Đổi</Text>
        </Pressable>
      )}

      {activeMode === 'HOME' && locationRefreshError && (
        <View style={styles.outOfRadiusBox}>
          <Ionicons
            name="alert-circle-outline"
            size={18}
            color={COLORS.danger}
          />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={styles.outOfRadiusText}>
              Không cập nhật được khoảng cách và phí di chuyển:{' '}
              {locationRefreshError}
            </Text>
            <Pressable onPress={onRetryDetail} style={styles.retryInlineBtn}>
              <Text style={styles.retryInlineBtnText}>Thử lại</Text>
            </Pressable>
          </View>
        </View>
      )}

      {isMissingBaseCoords && (
        <View style={styles.outOfRadiusBox}>
          <Ionicons name="warning-outline" size={18} color={COLORS.danger} />
          <Text style={styles.outOfRadiusText}>
            Chuyên gia chưa cập nhật tọa độ gốc để nhận khách tại nhà. Vui lòng
            chuyển sang hình thức Tại phòng.
          </Text>
        </View>
      )}

      {isOutOfRadius && (
        <View style={styles.outOfRadiusBox}>
          <Ionicons name="warning-outline" size={18} color={COLORS.danger} />
          <Text style={styles.outOfRadiusText}>
            Vị trí hiện tại cách chuyên gia ~{detail.distanceKm} km, vượt quá
            bán kính phục vụ tối đa ({detail.maxRadiusKm} km). Vui lòng đổi địa
            chỉ hoặc chuyển sang hình thức Tại phòng.
          </Text>
        </View>
      )}

      {activePackages.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>
            Chuyên gia chưa có gói dịch vụ nào cho hình thức này.
          </Text>
        </View>
      ) : (
        <View style={styles.pkgList}>
          {activePackages.map((pkg) => {
            const selected = pkg.id === selectedPackageId;
            return (
              <Pressable
                key={pkg.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => {
                  if (selected) return;
                  onSelectPackage(pkg.id);
                }}
                style={[styles.pkgCard, selected && styles.pkgCardSelected]}
              >
                <View style={styles.pkgHeader}>
                  <Text style={styles.pkgName}>{pkg.name}</Text>
                  <Ionicons
                    name={selected ? 'radio-button-on' : 'radio-button-off'}
                    size={20}
                    color={selected ? COLORS.primary : COLORS.borderStrong}
                  />
                </View>
                {pkg.description && (
                  <Text style={styles.pkgDesc}>{pkg.description}</Text>
                )}
                <View style={styles.pkgFooter}>
                  <View style={styles.durationPill}>
                    <Ionicons
                      name="time-outline"
                      size={13}
                      color={COLORS.textMuted}
                    />
                    <Text style={styles.durationText}>
                      {pkg.durationMinutes} phút
                    </Text>
                  </View>
                  <Text style={styles.pkgPrice}>{formatVnd(pkg.priceVnd)}</Text>
                </View>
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
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  modeTabs: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 4,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADII.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modeTabActive: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  modeTabDisabled: {
    opacity: 0.45,
  },
  modeTabText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  modeTabTextActive: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  modeTabTextDisabled: {
    color: COLORS.textPlaceholder,
  },
  addressBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  addressIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addressMeta: {
    flex: 1,
    gap: 1,
  },
  addressLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.primaryDark,
  },
  addressValue: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  addressChange: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  pkgList: {
    gap: SPACING.sm + 2,
  },
  pkgCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md + 2,
    gap: 6,
  },
  pkgCardSelected: {
    borderColor: COLORS.primary,
    borderWidth: 1.5,
    backgroundColor: COLORS.primarySoft,
  },
  pkgHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  pkgName: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  pkgDesc: {
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textBody,
  },
  pkgFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  durationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  durationText: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  pkgPrice: {
    fontSize: 15.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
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
  outOfRadiusBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: COLORS.dangerBg,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  outOfRadiusText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.danger,
    fontWeight: '600',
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
  pressed: {
    opacity: 0.85,
  },
});
