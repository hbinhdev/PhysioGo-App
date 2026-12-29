import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  formatVnd,
  getInitials,
  getSpecialtyBadgeLabel,
  type BookingServiceMode,
  type PublicExpertDetail,
} from '../../services/expertsApi';
import { COLORS, RADII, SPACING } from '../../theme/tokens';

interface ExpertHeroCardProps {
  detail: PublicExpertDetail;
  activeMode: BookingServiceMode;
  displayDistrict: string | null;
  updatingLocation: boolean;
}

export function ExpertHeroCard({
  detail,
  activeMode,
  displayDistrict,
  updatingLocation,
}: ExpertHeroCardProps) {
  const isPhysio = detail.specialtyTier === 'PHYSIOTHERAPY';

  return (
    <>
      {/* Hero Profile Card */}
      <View style={styles.profileCard}>
        <View style={styles.profileTop}>
          {detail.avatarUrl ? (
            <Image
              source={{ uri: detail.avatarUrl }}
              style={styles.avatarImg}
            />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitials}>
                {getInitials(detail.displayName)}
              </Text>
            </View>
          )}
          <View style={styles.profileMeta}>
            <View style={styles.nameRow}>
              <Text style={styles.nameText}>{detail.displayName}</Text>
              <Ionicons
                name="checkmark-circle"
                size={17}
                color={COLORS.primary}
              />
            </View>
            <View
              style={[
                styles.specialtyBadge,
                isPhysio ? styles.badgePhysio : styles.badgeStretch,
              ]}
            >
              <Text
                style={[
                  styles.specialtyBadgeText,
                  isPhysio ? styles.badgePhysioText : styles.badgeStretchText,
                ]}
              >
                {getSpecialtyBadgeLabel(detail.specialtyTier)}
              </Text>
            </View>
            <View style={styles.statsRow}>
              <Text style={styles.ratingText}>
                {detail.ratingCount > 0
                  ? `★ ${detail.ratingAvg.toFixed(1)} (${detail.ratingCount})`
                  : 'Chưa có đánh giá'}
              </Text>
              <Text style={styles.dot}>•</Text>
              <Text style={styles.statText}>
                {detail.yearsOfExperience} năm kinh nghiệm
              </Text>
            </View>
          </View>
        </View>

        {detail.bio && <Text style={styles.bioText}>{detail.bio}</Text>}

        <View style={styles.infoList}>
          {displayDistrict && (
            <View style={styles.infoRow}>
              <Ionicons
                name="location-outline"
                size={16}
                color={COLORS.primary}
              />
              <Text style={styles.infoText}>
                {displayDistrict}
                {activeMode === 'HOME' &&
                !updatingLocation &&
                detail.distanceKm != null
                  ? ` · Cách bạn ~${detail.distanceKm} km`
                  : ''}
              </Text>
            </View>
          )}
          {detail.acceptsClinic && detail.clinicAddress && (
            <View style={styles.infoRow}>
              <Ionicons
                name="business-outline"
                size={16}
                color={COLORS.primary}
              />
              <Text style={styles.infoText}>{detail.clinicAddress}</Text>
            </View>
          )}
          {detail.acceptsHome && (
            <View style={styles.infoRow}>
              <Ionicons name="car-outline" size={16} color={COLORS.primary} />
              <Text style={styles.infoText}>
                Nhận tại nhà tối đa {detail.maxRadiusKm} km · Miễn phí{' '}
                {detail.freeTravelRadiusKm} km đầu ·{' '}
                {formatVnd(detail.extraKmFeeVnd)}/km vượt
              </Text>
            </View>
          )}
        </View>
      </View>

      {/* Verified Credentials */}
      {detail.credentials.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            Bằng cấp & Chứng chỉ đã xác thực
          </Text>
          <View style={styles.card}>
            {detail.credentials.map((cred) => (
              <View key={cred.id} style={styles.credentialRow}>
                <Ionicons
                  name="shield-checkmark"
                  size={18}
                  color={COLORS.success}
                />
                <Text style={styles.credentialText}>{cred.title}</Text>
              </View>
            ))}
          </View>
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  profileCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  profileTop: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  avatarImg: {
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  avatarFallback: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  profileMeta: {
    flex: 1,
    gap: 5,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  nameText: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    flexShrink: 1,
  },
  specialtyBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  badgePhysio: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  badgeStretch: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  specialtyBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  badgePhysioText: {
    color: COLORS.primaryDark,
  },
  badgeStretchText: {
    color: '#92400E',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ratingText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  dot: {
    color: COLORS.textPlaceholder,
  },
  statText: {
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  bioText: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.textBody,
  },
  infoList: {
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textSecondary,
  },
  section: {
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md + 2,
    gap: SPACING.sm + 2,
  },
  credentialRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  credentialText: {
    flex: 1,
    fontSize: 13.5,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
});
