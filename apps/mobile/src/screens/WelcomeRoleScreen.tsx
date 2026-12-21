import React from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Path, Rect } from 'react-native-svg';
import { COLORS, RADII, SPACING } from '../theme/tokens';

export type UserRole = 'CLIENT' | 'EXPERT';

interface WelcomeRoleScreenProps {
  onSelectRole: (role: UserRole, mode: 'LOGIN' | 'REGISTER') => void;
  onBrowseGuests: () => void;
}

function BrandMark() {
  return (
    <Svg width={40} height={40} viewBox="0 0 42 42">
      <Rect width="42" height="42" rx="12" fill="#0F766E" />
      <Path
        d="M10 22h5l2.7-7 4.6 13 2.8-6H32"
        stroke="#FFFFFF"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

const TRUST_PILLS = [
  {
    icon: 'shield-checkmark-outline' as const,
    label: '100% Chuyên gia xác thực',
  },
  {
    icon: 'home-outline' as const,
    label: 'Tại nhà & phòng khám',
  },
  {
    icon: 'heart-outline' as const,
    label: 'Lộ trình cá nhân hóa',
  },
];

export function WelcomeRoleScreen({
  onSelectRole,
  onBrowseGuests,
}: WelcomeRoleScreenProps) {
  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      {/* Header */}
      <View style={styles.headerBar}>
        <View style={styles.brandRow}>
          <BrandMark />
          <View>
            <Text style={styles.brandName}>PhysioGo</Text>
            <Text style={styles.brandTagline}>Mobility & Rehabilitation</Text>
          </View>
        </View>

        <Pressable
          onPress={onBrowseGuests}
          hitSlop={8}
          style={({ pressed }) => [
            styles.exploreBtn,
            pressed && styles.exploreBtnPressed,
          ]}
        >
          <Text style={styles.exploreBtnText}>Khám phá</Text>
          <Ionicons name="arrow-forward" size={14} color={COLORS.primary} />
        </Pressable>
      </View>

      {/* Editorial Illustration */}
      <View style={styles.illustrationWrap}>
        <Image
          source={require('../../assets/physio-hero.jpg')}
          style={styles.illustrationImage}
          resizeMode="contain"
        />
      </View>

      {/* Value Proposition */}
      <View style={styles.heroCopy}>
        <Text style={styles.heroTitle}>
          {'Phục hồi vận động.\nTự tin bước tiếp.'}
        </Text>
        <Text style={styles.heroSubtitle}>
          Giải pháp vật lý trị liệu chuẩn y khoa tại nhà & phòng khám. Đồng hành
          cùng đội ngũ chuyên gia được xác thực.
        </Text>
      </View>

      {/* Stacked Trust Pills */}
      <View style={styles.pillsStack}>
        {TRUST_PILLS.map((item) => (
          <View key={item.label} style={styles.trustPill}>
            <Ionicons name={item.icon} size={16} color={COLORS.primary} />
            <Text style={styles.trustPillText}>{item.label}</Text>
          </View>
        ))}
      </View>

      {/* Bottom Actions */}
      <View style={styles.actionsSection}>
        <Pressable
          onPress={() => onSelectRole('CLIENT', 'LOGIN')}
          style={({ pressed }) => [
            styles.primaryBtn,
            pressed && styles.primaryBtnPressed,
          ]}
        >
          <Text style={styles.primaryBtnText}>Bắt đầu ngay</Text>
          <Ionicons name="arrow-forward" size={18} color={COLORS.white} />
        </Pressable>

        <Pressable
          onPress={() => onSelectRole('EXPERT', 'LOGIN')}
          style={({ pressed }) => [
            styles.secondaryBtn,
            pressed && styles.secondaryBtnPressed,
          ]}
        >
          <Ionicons
            name="medkit-outline"
            size={18}
            color={COLORS.textSecondary}
          />
          <Text style={styles.secondaryBtnText}>
            Tôi là Chuyên gia phục hồi
          </Text>
        </Pressable>

        <View style={styles.footerRow}>
          <Text style={styles.footerText}>Đã có tài khoản? </Text>
          <Pressable
            onPress={() => onSelectRole('CLIENT', 'LOGIN')}
            hitSlop={6}
          >
            <Text style={styles.footerLink}>Đăng nhập</Text>
          </Pressable>
          <Text style={styles.footerText}>
            {' '}
            • Bạn có thể thay đổi vai trò sau
          </Text>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F7FBFA',
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: '#F7FBFA',
    paddingHorizontal: SPACING.xl,
    paddingTop: Platform.OS === 'ios' ? 54 : 42,
    paddingBottom: SPACING.xl,
    justifyContent: 'space-between',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  brandName: {
    fontSize: 19,
    fontWeight: '800',
    color: COLORS.textPrimary,
    letterSpacing: -0.4,
  },
  brandTagline: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
  exploreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADII.sm,
  },
  exploreBtnPressed: {
    backgroundColor: COLORS.primarySoft,
  },
  exploreBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.primary,
  },
  illustrationWrap: {
    marginTop: SPACING.sm,
    width: '100%',
    height: 248,
    backgroundColor: '#F7FBFA',
    position: 'relative',
    overflow: 'hidden',
  },
  illustrationImage: {
    width: '100%',
    height: '100%',
  },
  heroCopy: {
    marginTop: SPACING.sm,
  },
  heroTitle: {
    fontSize: 27,
    fontWeight: '800',
    lineHeight: 34,
    color: COLORS.textPrimary,
    letterSpacing: -0.6,
  },
  heroSubtitle: {
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.textBody,
    marginTop: SPACING.sm,
  },
  pillsStack: {
    marginTop: SPACING.lg,
    alignItems: 'flex-start',
    gap: SPACING.sm,
  },
  trustPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.pill,
    backgroundColor: '#E6F4F1',
  },
  trustPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  actionsSection: {
    marginTop: SPACING.xl,
    gap: SPACING.md,
  },
  primaryBtn: {
    height: 54,
    borderRadius: RADII.md + 2,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  primaryBtnPressed: {
    backgroundColor: COLORS.primaryPressed,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.white,
  },
  secondaryBtn: {
    height: 52,
    borderRadius: RADII.md + 2,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  secondaryBtnPressed: {
    backgroundColor: COLORS.surfacePressed,
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  footerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: SPACING.xs,
  },
  footerText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  footerLink: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
});
