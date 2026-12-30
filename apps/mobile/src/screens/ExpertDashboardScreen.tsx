import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BookingDetailModal } from '../components/BookingDetailModal';
import { WalletModal, type WalletModalTab } from '../components/WalletModal';
import {
  acceptExpertBooking,
  departExpertBooking,
  getExpertAvailability,
  getMyExpertBookings,
  getMyExpertWallet,
  getUserProfile,
  type AuthUser,
  type BookingStatus,
  type ExpertAvailabilityConfig,
  type ExpertBookingItem,
  type ExpertWalletSummary,
  type UserProfileData,
} from '../services/authApi';
import { COLORS, RADII, SPACING } from '../theme/tokens';

interface ExpertDashboardScreenProps {
  authUser: AuthUser;
  onOpenAvailability: () => void;
  onOpenServices: () => void;
  onOpenProfile: () => void;
}

const BOOKING_STATUS_LABEL: Record<BookingStatus, string> = {
  PENDING_ACCEPTANCE: 'Chờ nhận ca',
  CONFIRMED: 'Đã xác nhận',
  ON_THE_WAY: 'Đang đi',
  CHECKED_IN: 'Đang tập',
  COMPLETED: 'Hoàn thành',
  REJECTED: 'Đã từ chối',
  CANCELLED: 'Đã hủy',
};

function formatBookingTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())} · ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

function isToday(iso: string): boolean {
  const d = new Date(iso);
  const now = new Date();
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Chào buổi sáng';
  if (h < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

const SHIFT_STEPS: Array<{ key: BookingStatus; label: string }> = [
  { key: 'CONFIRMED', label: 'Nhận ca' },
  { key: 'ON_THE_WAY', label: 'Đang đi' },
  { key: 'CHECKED_IN', label: 'Đang tập' },
  { key: 'COMPLETED', label: 'Xong' },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function ExpertDashboardScreen({
  authUser,
  onOpenAvailability,
  onOpenProfile,
}: ExpertDashboardScreenProps) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [departingId, setDepartingId] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfileData | null>(null);
  const [availability, setAvailability] =
    useState<ExpertAvailabilityConfig | null>(null);
  const [bookings, setBookings] = useState<ExpertBookingItem[]>([]);
  const [wallet, setWallet] = useState<ExpertWalletSummary | null>(null);
  const [walletModalVisible, setWalletModalVisible] = useState(false);
  const [walletModalTab, setWalletModalTab] =
    useState<WalletModalTab>('TOP_UP');
  const [hideBalance, setHideBalance] = useState(false);
  const [bookingFilter, setBookingFilter] = useState<
    'PENDING' | 'ACTIVE' | 'DONE'
  >('ACTIVE');
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [showAllBookings, setShowAllBookings] = useState(false);
  const [selectedBooking, setSelectedBooking] =
    useState<ExpertBookingItem | null>(null);

  const loadDashboard = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setErrorMsg(null);
      try {
        const [prof, avail, myBookings, myWallet] = await Promise.all([
          getUserProfile(authUser.accessToken),
          getExpertAvailability(authUser.accessToken).catch(() => null),
          getMyExpertBookings(authUser.accessToken).catch(() => []),
          getMyExpertWallet(authUser.accessToken).catch(() => null),
        ]);
        setProfile(prof);
        setAvailability(avail);
        setBookings(myBookings);
        setWallet(myWallet);
        if (
          !isRefresh &&
          myBookings.some((b) => b.status === 'PENDING_ACCEPTANCE')
        ) {
          setBookingFilter('PENDING');
        }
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

  const openMaps = (item: ExpertBookingItem) => {
    const query =
      item.targetLat != null && item.targetLng != null
        ? `${item.targetLat},${item.targetLng}`
        : encodeURIComponent(item.addressText);
    void Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`);
  };

  const callClient = (phone: string) => {
    void Linking.openURL(`tel:${phone}`);
  };

  const handleQuickDepart = async (bookingId: string) => {
    setDepartingId(bookingId);
    try {
      const updated = await departExpertBooking(
        bookingId,
        authUser.accessToken
      );
      setBookings((prev) =>
        prev.map((b) => (b.id === updated.id ? updated : b))
      );
    } catch (err) {
      Alert.alert(
        'Không thể cập nhật',
        err instanceof Error ? err.message : 'Vui lòng thử lại sau.'
      );
    } finally {
      setDepartingId(null);
    }
  };

  const handleQuickAccept = async (bookingId: string) => {
    setAcceptingId(bookingId);
    try {
      const updated = await acceptExpertBooking(
        bookingId,
        authUser.accessToken
      );
      setBookings((prev) =>
        prev.map((b) => (b.id === updated.id ? updated : b))
      );
    } catch (err) {
      Alert.alert(
        'Không thể nhận ca',
        err instanceof Error ? err.message : 'Vui lòng thử lại sau.'
      );
    } finally {
      setAcceptingId(null);
    }
  };

  const openWallet = (tab: WalletModalTab) => {
    setWalletModalTab(tab);
    setWalletModalVisible(true);
  };

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const pendingBookings = bookings.filter(
    (b) => b.status === 'PENDING_ACCEPTANCE'
  );
  const activeBookings = bookings.filter(
    (b) =>
      b.status === 'CONFIRMED' ||
      b.status === 'ON_THE_WAY' ||
      b.status === 'CHECKED_IN'
  );
  const completedBookings = bookings.filter((b) => b.status === 'COMPLETED');
  const visibleBookings =
    bookingFilter === 'PENDING'
      ? pendingBookings
      : bookingFilter === 'ACTIVE'
        ? activeBookings
        : completedBookings;

  const status = profile?.expertProfile?.verificationStatus ?? 'PENDING';
  const isApproved = status === 'APPROVED';
  const isRejected = status === 'REJECTED';
  const displayName =
    profile?.fullName?.trim() || authUser.email.split('@')[0] || 'Chuyên gia';
  const activeDaysCount =
    availability?.weeklySlots.filter((s) => s.enabled).length ?? 0;

  return (
    <View style={styles.root}>
      {/* Compact Header */}
      <View style={styles.header}>
        <Pressable onPress={onOpenProfile} style={styles.headerProfileRow}>
          {profile?.avatarUrl ? (
            <Image
              source={{ uri: profile.avatarUrl }}
              style={styles.avatarImg}
            />
          ) : (
            <View style={styles.avatarFallback}>
              <Text style={styles.avatarInitials}>
                {getInitials(displayName)}
              </Text>
            </View>
          )}
          <View style={styles.headerTextCol}>
            <Text style={styles.greetingEyebrow}>{getTimeGreeting()}</Text>
            <Text style={styles.greetingText} numberOfLines={1}>
              {displayName}
            </Text>
            <View style={styles.statusInline}>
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
              <Text style={styles.subText} numberOfLines={1}>
                {isApproved
                  ? 'Đã xác thực · Đang mở nhận lịch'
                  : isRejected
                    ? 'Hồ sơ cần bổ sung'
                    : 'Đang chờ Admin thẩm định'}
              </Text>
            </View>
          </View>
        </Pressable>

        <Pressable
          onPress={() => {
            const alertCount = activeBookings.filter(
              (b) => (b.screening?.medicalAlerts.length ?? 0) > 0
            ).length;
            Alert.alert(
              'Thông báo ca làm việc',
              activeBookings.length > 0
                ? `Bạn có ${activeBookings.length} ca sắp tới (${alertCount} ca có cảnh báo y tế).`
                : 'Hiện chưa có ca nào sắp tới.'
            );
          }}
          style={({ pressed }) => [
            styles.headerIconBtn,
            pressed && { opacity: 0.75 },
          ]}
        >
          <Ionicons
            name="notifications-outline"
            size={19}
            color={COLORS.textPrimary}
          />
          {activeBookings.length > 0 && <View style={styles.bellBadgeDot} />}
        </Pressable>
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
              colors={[COLORS.primary]}
              tintColor={COLORS.primary}
            />
          }
        >
          {!isApproved && (
            <View
              style={[
                styles.gateCard,
                isRejected ? styles.gateCardRejected : styles.gateCardPending,
              ]}
            >
              <Text style={styles.gateTitle}>
                {isRejected
                  ? 'Hồ sơ cần bổ sung thông tin'
                  : 'Tài khoản đang chờ thẩm định (≤ 24h)'}
              </Text>
              <Text style={styles.gateSub}>
                {isRejected
                  ? 'Vui lòng kiểm tra lại ảnh CCCD hoặc bằng cấp để được duyệt.'
                  : 'Quyền nhận ca từ khách hàng sẽ mở tự động ngay sau khi Admin phê duyệt.'}
              </Text>
              <Pressable
                onPress={onOpenProfile}
                style={({ pressed }) => [
                  styles.gateActionBtn,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text style={styles.gateActionText}>
                  {isRejected ? 'Bổ sung hồ sơ ngay' : 'Xem hồ sơ'}
                </Text>
              </Pressable>
            </View>
          )}

          {/* Hero Wallet & Summary Card */}
          {isApproved && (
            <View style={styles.heroCard}>
              <View style={styles.heroCircleTop} />
              <View style={styles.heroCircleBottom} />

              <View style={styles.heroTop}>
                <View style={{ flex: 1 }}>
                  <View style={styles.heroEyebrowRow}>
                    <Text style={styles.heroEyebrow}>Số dư ví khả dụng</Text>
                    <Pressable
                      onPress={() => setHideBalance((prev) => !prev)}
                      hitSlop={8}
                    >
                      <Ionicons
                        name={hideBalance ? 'eye-off-outline' : 'eye-outline'}
                        size={15}
                        color="rgba(255,255,255,0.85)"
                      />
                    </Pressable>
                  </View>
                  <Text style={styles.heroRevenue}>
                    {hideBalance
                      ? '••••••đ'
                      : `${(wallet?.balanceVnd ?? 0).toLocaleString('vi-VN')}đ`}
                  </Text>
                  {(wallet?.pendingWithdrawVnd ?? 0) > 0 && (
                    <Text style={styles.heroPendingText}>
                      Đang chờ rút:{' '}
                      {wallet!.pendingWithdrawVnd.toLocaleString('vi-VN')}đ
                    </Text>
                  )}
                </View>
                <Pressable
                  onPress={() => openWallet('HISTORY')}
                  style={({ pressed }) => [
                    styles.heroBadge,
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <Ionicons
                    name="receipt-outline"
                    size={13}
                    color={COLORS.white}
                  />
                  <Text style={styles.heroBadgeText}>Lịch sử</Text>
                  <Ionicons
                    name="chevron-forward"
                    size={12}
                    color="rgba(255,255,255,0.85)"
                  />
                </Pressable>
              </View>

              <View style={styles.heroWalletActions}>
                <Pressable
                  onPress={() => openWallet('TOP_UP')}
                  style={({ pressed }) => [
                    styles.walletActionPrimary,
                    pressed && { opacity: 0.88 },
                  ]}
                >
                  <Ionicons
                    name="add-circle"
                    size={17}
                    color={COLORS.primaryDark}
                  />
                  <Text style={styles.walletActionPrimaryText}>Nạp tiền</Text>
                </Pressable>
                <Pressable
                  onPress={() => openWallet('WITHDRAW')}
                  style={({ pressed }) => [
                    styles.walletActionGlass,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  <Ionicons
                    name="arrow-up-circle-outline"
                    size={17}
                    color={COLORS.white}
                  />
                  <Text style={styles.walletActionGlassText}>Rút tiền</Text>
                </Pressable>
              </View>

              <View style={styles.heroStatsRow}>
                <View style={styles.heroStatItem}>
                  <Text style={styles.heroStatNum}>{activeBookings.length}</Text>
                  <Text style={styles.heroStatLabel}>Ca sắp tới</Text>
                </View>
                <View style={styles.heroStatDivider} />
                <View style={styles.heroStatItem}>
                  <Text style={styles.heroStatNum}>
                    {completedBookings.length}
                  </Text>
                  <Text style={styles.heroStatLabel}>Đã hoàn thành</Text>
                </View>
              </View>
            </View>
          )}

          {/* Unified Commercial Config Strip */}
          <Pressable
            onPress={onOpenAvailability}
            style={({ pressed }) => [
              styles.configBar,
              pressed && { opacity: 0.88 },
            ]}
          >
            <View style={[styles.configCol, { flex: 1.25 }]}>
              <Ionicons
                name="medkit-outline"
                size={15}
                color={COLORS.primary}
              />
              <View style={styles.configTextCol}>
                <Text style={styles.metricValue} numberOfLines={1}>
                  {availability?.acceptsHome && availability?.acceptsClinic
                    ? 'Nhà & Phòng'
                    : availability?.acceptsHome
                      ? 'Tại nhà'
                      : 'Tại phòng'}
                </Text>
                <Text style={styles.metricLabel}>Hình thức</Text>
              </View>
            </View>
            <View style={styles.configDivider} />
            <View style={styles.configCol}>
              <Ionicons
                name="navigate-outline"
                size={15}
                color={COLORS.primary}
              />
              <View style={styles.configTextCol}>
                <Text style={styles.metricValue}>
                  {availability?.maxRadiusKm ?? 10} km
                </Text>
                <Text style={styles.metricLabel}>Bán kính</Text>
              </View>
            </View>
            <View style={styles.configDivider} />
            <View style={styles.configCol}>
              <Ionicons
                name="calendar-outline"
                size={15}
                color={COLORS.primary}
              />
              <View style={styles.configTextCol}>
                <Text style={styles.metricValue}>
                  {activeDaysCount} ngày/tuần
                </Text>
                <Text style={styles.metricLabel}>Lịch mở</Text>
              </View>
            </View>
          </Pressable>

          {/* Bookings Section */}
          {isApproved && (
            <View style={styles.sectionBlock}>
              {pendingBookings.length > 0 && bookingFilter !== 'PENDING' && (
                <Pressable
                  onPress={() => {
                    setBookingFilter('PENDING');
                    setShowAllBookings(false);
                  }}
                  style={styles.pendingAlertBanner}
                >
                  <View style={styles.pendingAlertLeft}>
                    <Ionicons name="flash" size={16} color="#B45309" />
                    <Text style={styles.pendingAlertText}>
                      Có {pendingBookings.length} ca mới đang chờ bạn nhận
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color="#B45309" />
                </Pressable>
              )}

              <View style={styles.bookingsHeader}>
                <View style={styles.bookingsTitleRow}>
                  <Text style={styles.bookingsTitle}>Ca làm việc</Text>
                  {visibleBookings.length > 2 && (
                    <Pressable
                      onPress={() => setShowAllBookings((prev) => !prev)}
                      style={styles.inlineShowAllBtn}
                    >
                      <Text style={styles.showAllText}>
                        {showAllBookings
                          ? 'Thu gọn'
                          : `Xem tất cả (${visibleBookings.length})`}
                      </Text>
                      <Ionicons
                        name={showAllBookings ? 'chevron-up' : 'chevron-down'}
                        size={14}
                        color={COLORS.primaryDark}
                      />
                    </Pressable>
                  )}
                </View>
                <View style={styles.filterPills}>
                  {(
                    [
                      {
                        key: 'PENDING',
                        label: `Chờ nhận (${pendingBookings.length})`,
                      },
                      {
                        key: 'ACTIVE',
                        label: `Sắp tới (${activeBookings.length})`,
                      },
                      {
                        key: 'DONE',
                        label: `Đã xong (${completedBookings.length})`,
                      },
                    ] as const
                  ).map((tab) => {
                    const active = bookingFilter === tab.key;
                    return (
                      <Pressable
                        key={tab.key}
                        onPress={() => {
                          setBookingFilter(tab.key);
                          setShowAllBookings(false);
                        }}
                        style={[
                          styles.filterPill,
                          active && styles.filterPillActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            active && styles.filterPillTextActive,
                          ]}
                        >
                          {tab.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {visibleBookings.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>
                    {bookingFilter === 'PENDING'
                      ? 'Hiện không có yêu cầu ca mới nào.'
                      : bookingFilter === 'ACTIVE'
                        ? 'Hiện chưa có ca nào sắp tới.'
                        : 'Chưa có ca nào hoàn thành.'}
                  </Text>
                </View>
              ) : (
                <>
                  {(showAllBookings
                    ? visibleBookings
                    : visibleBookings.slice(0, 2)
                  ).map((item) => {
                  const hasAlert =
                    (item.screening?.medicalAlerts.length ?? 0) > 0;
                  const isActiveShift =
                    item.status === 'ON_THE_WAY' ||
                    item.status === 'CHECKED_IN';
                  const isOnTheWay = item.status === 'ON_THE_WAY';
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() => setSelectedBooking(item)}
                      style={({ pressed }) => [
                        styles.bookingCard,
                        isActiveShift && styles.bookingCardHighlight,
                        pressed && { opacity: 0.9 },
                      ]}
                    >
                      <View style={styles.bookingTop}>
                        <View style={styles.bookingTimeRow}>
                          <Text style={styles.bookingTime}>
                            {formatBookingTime(item.scheduledStart)} ·{' '}
                            {item.durationMinutes}p ·{' '}
                            {item.serviceMode === 'HOME'
                              ? 'Tại nhà'
                              : 'Tại phòng'}
                          </Text>
                          {isToday(item.scheduledStart) && (
                            <View style={styles.todayPill}>
                              <Text style={styles.todayPillText}>Hôm nay</Text>
                            </View>
                          )}
                        </View>
                        <View
                          style={[
                            styles.bookingStatusPill,
                            isOnTheWay && styles.bookingStatusPillWarm,
                          ]}
                        >
                          <Text
                            style={[
                              styles.bookingStatusText,
                              isOnTheWay && styles.bookingStatusTextWarm,
                            ]}
                          >
                            {BOOKING_STATUS_LABEL[item.status]}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.bookingTitleRow}>
                        <Text style={styles.bookingTitle} numberOfLines={1}>
                          {item.serviceName}
                        </Text>
                        <Text style={styles.bookingPrice}>
                          {item.totalPriceVnd.toLocaleString('vi-VN')}đ
                        </Text>
                      </View>

                      <Text style={styles.bookingMeta} numberOfLines={1}>
                        {item.clientName} · {item.addressText}
                      </Text>

                      {isActiveShift && (
                        <>
                          <View style={styles.stepperRow}>
                            {SHIFT_STEPS.map((step, sIdx) => {
                              const currentIdx = SHIFT_STEPS.findIndex(
                                (s) => s.key === item.status
                              );
                              const reached = sIdx <= currentIdx;
                              return (
                                <View key={step.key} style={styles.stepItem}>
                                  <View
                                    style={[
                                      styles.stepBar,
                                      reached && styles.stepBarActive,
                                    ]}
                                  />
                                  <Text
                                    style={[
                                      styles.stepLabel,
                                      reached && styles.stepLabelActive,
                                    ]}
                                  >
                                    {step.label}
                                  </Text>
                                </View>
                              );
                            })}
                          </View>

                          <View style={styles.quickActionRow}>
                            {item.clientPhone && (
                              <Pressable
                                onPress={() => callClient(item.clientPhone!)}
                                style={styles.quickChipBtn}
                              >
                                <Ionicons
                                  name="call-outline"
                                  size={13}
                                  color={COLORS.primaryDark}
                                />
                                <Text style={styles.quickChipText}>
                                  Gọi khách
                                </Text>
                              </Pressable>
                            )}
                            {item.serviceMode === 'HOME' && (
                              <Pressable
                                onPress={() => openMaps(item)}
                                style={styles.quickChipBtn}
                              >
                                <Ionicons
                                  name="map-outline"
                                  size={13}
                                  color={COLORS.primaryDark}
                                />
                                <Text style={styles.quickChipText}>
                                  Chỉ đường
                                </Text>
                              </Pressable>
                            )}
                            <Pressable
                              onPress={() => setSelectedBooking(item)}
                              style={styles.quickChipPrimaryBtn}
                            >
                              <Ionicons
                                name={
                                  item.status === 'ON_THE_WAY'
                                    ? 'camera-outline'
                                    : 'checkmark-done-outline'
                                }
                                size={13}
                                color={COLORS.white}
                              />
                              <Text style={styles.quickChipPrimaryText}>
                                {item.status === 'ON_THE_WAY'
                                  ? 'Xác nhận đã đến'
                                  : 'Check-out'}
                              </Text>
                            </Pressable>
                          </View>
                        </>
                      )}

                      {item.status === 'PENDING_ACCEPTANCE' && (
                        <View style={styles.quickActionRow}>
                          <Pressable
                            onPress={() => setSelectedBooking(item)}
                            style={styles.quickChipBtn}
                          >
                            <Ionicons
                              name="document-text-outline"
                              size={13}
                              color={COLORS.primaryDark}
                            />
                            <Text style={styles.quickChipText}>
                              Xem & Từ chối
                            </Text>
                          </Pressable>
                          <Pressable
                            onPress={() => void handleQuickAccept(item.id)}
                            disabled={acceptingId === item.id}
                            style={[
                              styles.quickChipPrimaryBtn,
                              acceptingId === item.id && { opacity: 0.65 },
                            ]}
                          >
                            <Ionicons
                              name="checkmark-circle-outline"
                              size={13}
                              color={COLORS.white}
                            />
                            <Text style={styles.quickChipPrimaryText}>
                              {acceptingId === item.id
                                ? 'Đang nhận...'
                                : 'Nhận ca'}
                            </Text>
                          </Pressable>
                        </View>
                      )}

                      {!isActiveShift && item.status === 'CONFIRMED' && (
                        <View style={styles.quickActionRow}>
                          {item.clientPhone && (
                            <Pressable
                              onPress={() => callClient(item.clientPhone!)}
                              style={styles.quickChipBtn}
                            >
                              <Ionicons
                                name="call-outline"
                                size={13}
                                color={COLORS.primaryDark}
                              />
                              <Text style={styles.quickChipText}>
                                Gọi khách
                              </Text>
                            </Pressable>
                          )}
                          {item.serviceMode === 'HOME' ? (
                            <>
                              <Pressable
                                onPress={() => openMaps(item)}
                                style={styles.quickChipBtn}
                              >
                                <Ionicons
                                  name="map-outline"
                                  size={13}
                                  color={COLORS.primaryDark}
                                />
                                <Text style={styles.quickChipText}>
                                  Chỉ đường
                                </Text>
                              </Pressable>
                              <Pressable
                                onPress={() => void handleQuickDepart(item.id)}
                                disabled={departingId === item.id}
                                style={[
                                  styles.quickChipPrimaryBtn,
                                  departingId === item.id && { opacity: 0.65 },
                                ]}
                              >
                                <Ionicons
                                  name="bicycle-outline"
                                  size={13}
                                  color={COLORS.white}
                                />
                                <Text style={styles.quickChipPrimaryText}>
                                  {departingId === item.id
                                    ? 'Đang cập nhật...'
                                    : 'Bắt đầu đi'}
                                </Text>
                              </Pressable>
                            </>
                          ) : (
                            <Pressable
                              onPress={() => setSelectedBooking(item)}
                              style={styles.quickChipPrimaryBtn}
                            >
                              <Ionicons
                                name="camera-outline"
                                size={13}
                                color={COLORS.white}
                              />
                              <Text style={styles.quickChipPrimaryText}>
                                Check-in
                              </Text>
                            </Pressable>
                          )}
                        </View>
                      )}

                      {hasAlert && (
                        <View style={styles.alertRow}>
                          <View style={styles.alertLeft}>
                            <Ionicons
                              name="alert-circle-outline"
                              size={14}
                              color={COLORS.danger}
                            />
                            <Text style={styles.alertText}>
                              Có cảnh báo y tế
                            </Text>
                          </View>
                          <Ionicons
                            name="chevron-forward"
                            size={14}
                            color={COLORS.textMuted}
                          />
                        </View>
                      )}
                    </Pressable>
                  );
                })}
                </>
              )}
            </View>
          )}
        </ScrollView>
      )}

      <BookingDetailModal
        booking={selectedBooking}
        accessToken={authUser.accessToken}
        onClose={() => setSelectedBooking(null)}
        onUpdated={(updated) => {
          setBookings((prev) =>
            prev.map((b) => (b.id === updated.id ? updated : b))
          );
          setSelectedBooking(updated);
          if (updated.status === 'COMPLETED') {
            void getMyExpertWallet(authUser.accessToken)
              .then(setWallet)
              .catch(() => null);
          }
        }}
      />

      <WalletModal
        visible={walletModalVisible}
        initialTab={walletModalTab}
        wallet={wallet}
        accessToken={authUser.accessToken}
        onClose={() => setWalletModalVisible(false)}
        onUpdated={setWallet}
      />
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
    gap: SPACING.sm,
    paddingTop: Platform.OS === 'web' ? 16 : Platform.OS === 'ios' ? 52 : 34,
    paddingHorizontal: SPACING.xl,
    paddingBottom: 6,
    backgroundColor: '#F8FAFC',
  },
  headerProfileRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  avatarImg: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.surfaceMuted,
  },
  avatarFallback: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  headerTextCol: {
    flex: 1,
    gap: 2,
  },
  greetingEyebrow: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  greetingText: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  statusInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  subText: {
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  headerIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bellBadgeDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.danger,
    borderWidth: 1.5,
    borderColor: COLORS.surface,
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
    paddingTop: 12,
    paddingBottom: SPACING.xl,
    gap: 12,
  },
  gateCard: {
    borderRadius: RADII.lg,
    padding: SPACING.lg,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  gateCardPending: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  gateCardRejected: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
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
    marginTop: 4,
    height: 40,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gateActionText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  heroCard: {
    backgroundColor: '#0F766E',
    borderRadius: RADII.xl,
    padding: 14,
    gap: 10,
    overflow: 'hidden',
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 4,
  },
  heroCircleTop: {
    position: 'absolute',
    top: -36,
    right: -28,
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  heroCircleBottom: {
    position: 'absolute',
    bottom: -48,
    left: -24,
    width: 110,
    height: 110,
    borderRadius: 55,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  heroEyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  heroEyebrow: {
    fontSize: 12.5,
    fontWeight: '600',
    color: 'rgba(255,255,255,0.85)',
  },
  heroRevenue: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.5,
    color: COLORS.white,
    marginTop: 1,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADII.pill,
  },
  heroBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  heroStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.16)',
    paddingTop: 8,
  },
  heroStatItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  heroStatNum: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.white,
  },
  heroStatLabel: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
  },
  heroStatDivider: {
    width: 1,
    height: 16,
    backgroundColor: 'rgba(255,255,255,0.24)',
  },
  heroPendingText: {
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 2,
  },
  heroWalletActions: {
    flexDirection: 'row',
    gap: 10,
  },
  walletActionPrimary: {
    flex: 1,
    height: 36,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  walletActionPrimaryText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  walletActionGlass: {
    flex: 1,
    height: 36,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.3)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  walletActionGlassText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.white,
  },
  configBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    paddingVertical: 10,
    paddingHorizontal: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  configCol: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  configTextCol: {
    gap: 1,
  },
  configDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E2E8F0',
  },
  metricValue: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  metricLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  sectionBlock: {
    gap: SPACING.sm,
  },
  bookingsHeader: {
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: 8,
  },
  bookingsTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inlineShowAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  pendingAlertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADII.md,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  pendingAlertLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pendingAlertText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#B45309',
  },
  bookingsTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  filterPills: {
    flexDirection: 'row',
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterPillActive: {
    backgroundColor: COLORS.textPrimary,
    borderColor: COLORS.textPrimary,
  },
  filterPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  filterPillTextActive: {
    color: COLORS.white,
    fontWeight: '700',
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  bookingCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: '#EEF2F6',
    padding: 12,
    gap: 4,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  bookingCardHighlight: {
    backgroundColor: '#CCFBF1',
    borderColor: COLORS.primary,
    borderWidth: 1.5,
  },
  bookingTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bookingTime: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  bookingStatusPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.primarySoft,
  },
  bookingStatusPillWarm: {
    backgroundColor: '#FEF3C7',
  },
  bookingStatusText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  bookingStatusTextWarm: {
    color: '#B45309',
  },
  bookingTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  bookingTitle: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  bookingPrice: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  bookingMeta: {
    fontSize: 13,
    color: COLORS.textSecondary,
  },
  bookingTimeRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  todayPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    backgroundColor: '#E0F2FE',
  },
  todayPillText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#0369A1',
  },
  stepperRow: {
    flexDirection: 'row',
    gap: 5,
    marginTop: 6,
  },
  stepItem: {
    flex: 1,
    gap: 3,
  },
  stepBar: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(13, 148, 136, 0.2)',
  },
  stepBarActive: {
    backgroundColor: COLORS.primary,
  },
  stepLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  stepLabelActive: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  quickActionRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  quickChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  quickChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  quickChipPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.primary,
  },
  quickChipPrimaryText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.white,
  },
  alertRow: {
    marginTop: 2,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  alertLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  alertText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.danger,
  },
  showAllText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
});
