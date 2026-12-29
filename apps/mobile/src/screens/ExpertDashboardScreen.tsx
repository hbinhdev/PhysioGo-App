import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  getExpertAvailability,
  getUserProfile,
  type AuthUser,
  type ExpertAvailabilityConfig,
  type UserProfileData,
} from '../services/authApi';
import { COLORS, RADII, SPACING } from '../theme/tokens';

interface ExpertDashboardScreenProps {
  authUser: AuthUser;
  onOpenAvailability: () => void;
  onOpenServices: () => void;
  onOpenProfile: () => void;
}

export function ExpertDashboardScreen({
  authUser,
  onOpenAvailability,
  onOpenServices,
  onOpenProfile,
}: ExpertDashboardScreenProps) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [availability, setAvailability] =
    useState<ExpertAvailabilityConfig | null>(null);

  const loadDashboard = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);
      try {
        const [prof, avail] = await Promise.all([
          getUserProfile(authUser.accessToken),
          getExpertAvailability(authUser.accessToken).catch(() => null),
        ]);
        setProfile(prof);
        setAvailability(avail);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Không thể tải dữ liệu cổng đối tác.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authUser.accessToken]
  );

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const status = profile?.expertProfile?.verificationStatus ?? 'PENDING';
  const isApproved = status === 'APPROVED';
  const isRejected = status === 'REJECTED';
  const displayName =
    profile?.fullName?.trim() || authUser.email.split('@')[0] || 'Chuyên gia';

  const activeDaysCount =
    availability?.weeklySlots.filter((s) => s.enabled).length ?? 0;

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.greetingText}>Xin chào, {displayName}</Text>
          <Text style={styles.subText}>Cổng đối tác Chuyên gia PhysioGo</Text>
        </View>
        <View
          style={[
            styles.statusPill,
            isApproved
              ? styles.pillApproved
              : isRejected
                ? styles.pillRejected
                : styles.pillPending,
          ]}
        >
          <View
            style={[
              styles.statusDot,
              {
                backgroundColor: isApproved
                  ? COLORS.success
                  : isRejected
                    ? COLORS.danger
                    : '#D97706',
              },
            ]}
          />
          <Text
            style={[
              styles.statusPillText,
              {
                color: isApproved
                  ? COLORS.primaryDark
                  : isRejected
                    ? COLORS.danger
                    : '#B45309',
              },
            ]}
          >
            {isApproved
              ? 'Đã xác thực'
              : isRejected
                ? 'Cần bổ sung'
                : 'Chờ duyệt'}
          </Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : errorMsg ? (
        <View style={styles.centerBox}>
          <Ionicons
            name="cloud-offline-outline"
            size={36}
            color={COLORS.danger}
          />
          <Text style={styles.errorTitle}>Không tải được tổng quan</Text>
          <Text style={styles.errorSub}>{errorMsg}</Text>
          <Pressable
            onPress={() => void loadDashboard()}
            style={styles.retryBtn}
          >
            <Text style={styles.retryBtnText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadDashboard(true)}
              tintColor={COLORS.primary}
              colors={[COLORS.primary]}
            />
          }
        >
          {/* Verification Gate Card */}
          {!isApproved ? (
            <View
              style={[
                styles.gateCard,
                isRejected ? styles.gateCardRejected : styles.gateCardPending,
              ]}
            >
              <View style={styles.gateTop}>
                <View
                  style={[
                    styles.gateIconWrap,
                    {
                      backgroundColor: isRejected ? '#FEE2E2' : '#FEF3C7',
                    },
                  ]}
                >
                  <Ionicons
                    name={isRejected ? 'alert-circle' : 'time-outline'}
                    size={22}
                    color={isRejected ? COLORS.danger : '#D97706'}
                  />
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.gateTitle}>
                    {isRejected
                      ? 'Hồ sơ cần bổ sung thông tin'
                      : 'Tài khoản đang chờ Admin thẩm định'}
                  </Text>
                  <Text style={styles.gateSub}>
                    {isRejected
                      ? 'Vui lòng kiểm tra và tải lại ảnh CCCD hoặc bằng cấp để được duyệt lại.'
                      : 'Trong thời gian chờ (≤ 24 giờ), tính năng nhận ca từ khách hàng tạm khóa. Bạn có thể cấu hình sẵn Lịch làm & Hồ sơ.'}
                  </Text>
                </View>
              </View>

              <Pressable
                onPress={onOpenProfile}
                style={({ pressed }) => [
                  styles.gateActionBtn,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text style={styles.gateActionText}>
                  {isRejected
                    ? 'Bổ sung hồ sơ ngay'
                    : 'Xem lại hồ sơ & bằng cấp'}
                </Text>
                <Ionicons
                  name="arrow-forward"
                  size={15}
                  color={COLORS.primaryDark}
                />
              </Pressable>
            </View>
          ) : (
            <View style={styles.activeBanner}>
              <Ionicons
                name="checkmark-circle"
                size={22}
                color={COLORS.white}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.activeBannerTitle}>
                  Tài khoản đã được kích hoạt
                </Text>
                <Text style={styles.activeBannerSub}>
                  Hồ sơ của bạn đã hiển thị cho khách hàng đặt lịch tại Đà Nẵng.
                </Text>
              </View>
            </View>
          )}

          {/* Booking Receive Lock / Status */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Trạng thái nhận lịch</Text>
              <View
                style={[
                  styles.lockTag,
                  isApproved ? styles.lockTagOpen : styles.lockTagClosed,
                ]}
              >
                <Ionicons
                  name={isApproved ? 'radio-button-on' : 'lock-closed'}
                  size={12}
                  color={isApproved ? COLORS.success : COLORS.textMuted}
                />
                <Text
                  style={[
                    styles.lockTagText,
                    isApproved && { color: COLORS.primaryDark },
                  ]}
                >
                  {isApproved ? 'Đang mở' : 'Đang khóa'}
                </Text>
              </View>
            </View>
            <Text style={styles.cardSub}>
              {isApproved
                ? 'Khách hàng trong bán kính phục vụ có thể gửi yêu cầu đặt lịch cho bạn.'
                : 'Hồ sơ của bạn chưa hiển thị với khách hàng. Quyền nhận ca sẽ tự động mở ngay sau khi Admin phê duyệt.'}
            </Text>
          </View>

          {/* Preparation Shortcut: Schedule & Radius */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Chuẩn bị lịch làm việc</Text>

            <View style={styles.summaryGrid}>
              <View style={styles.summaryItem}>
                <Text style={styles.summaryValue}>
                  {availability?.acceptsHome && availability?.acceptsClinic
                    ? 'Tại nhà & Phòng'
                    : availability?.acceptsHome
                      ? 'Tại nhà'
                      : 'Tại phòng'}
                </Text>
                <Text style={styles.summaryLabel}>Hình thức</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={styles.summaryValue}>
                  {availability?.maxRadiusKm ?? 10} km
                </Text>
                <Text style={styles.summaryLabel}>Bán kính tối đa</Text>
              </View>
              <View style={styles.summaryDivider} />
              <View style={styles.summaryItem}>
                <Text style={styles.summaryValue}>
                  {activeDaysCount} ngày/tuần
                </Text>
                <Text style={styles.summaryLabel}>Lịch mở</Text>
              </View>
            </View>

            <Pressable
              onPress={onOpenAvailability}
              style={({ pressed }) => [
                styles.primaryOutlineBtn,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Ionicons
                name="calendar-outline"
                size={17}
                color={COLORS.primaryDark}
              />
              <Text style={styles.primaryOutlineText}>
                Cấu hình lịch làm & bán kính
              </Text>
            </Pressable>

            <Pressable
              onPress={onOpenServices}
              style={({ pressed }) => [
                styles.primaryOutlineBtn,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Ionicons
                name="pricetags-outline"
                size={17}
                color={COLORS.primaryDark}
              />
              <Text style={styles.primaryOutlineText}>
                Quản lý gói dịch vụ cá nhân
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingTop: Platform.OS === 'web' ? 16 : Platform.OS === 'ios' ? 56 : 40,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceTrack,
  },
  headerLeft: {
    flex: 1,
    gap: 2,
  },
  greetingText: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  subText: {
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  pillPending: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  pillRejected: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  pillApproved: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xxl,
    gap: SPACING.sm,
  },
  errorTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  errorSub: {
    fontSize: 13.5,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: SPACING.xs,
    minHeight: 44,
    paddingHorizontal: SPACING.xl,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.white,
  },
  scrollContent: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  gateCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  gateCardPending: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  gateCardRejected: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  gateTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  gateIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gateTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  gateSub: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textSecondary,
  },
  gateActionBtn: {
    height: 42,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  gateActionText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  activeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.lg,
    borderRadius: RADII.lg,
    backgroundColor: COLORS.primary,
  },
  activeBannerTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.white,
  },
  activeBannerSub: {
    fontSize: 12.5,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.9)',
  },
  card: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  cardSub: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textMuted,
  },
  lockTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.pill,
  },
  lockTagClosed: {
    backgroundColor: COLORS.surfaceMuted,
  },
  lockTagOpen: {
    backgroundColor: COLORS.primarySoft,
  },
  lockTagText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  summaryGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surfaceMuted,
  },
  summaryItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  summaryValue: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  summaryLabel: {
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  summaryDivider: {
    width: 1,
    height: 24,
    backgroundColor: COLORS.border,
  },
  primaryOutlineBtn: {
    height: 46,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryOutlineText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
});

