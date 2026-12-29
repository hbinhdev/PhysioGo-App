import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AddressPickerModal } from '../components/AddressPickerModal';
import {
  FilterSheetModal,
  pricePresetToRange,
  type ExpertFilterValues,
} from '../components/FilterSheetModal';
import type { SelectedLocation } from '../constants/locations';
import type { AuthUser } from '../services/authApi';
import {
  formatVnd,
  getInitials,
  getSpecialtyBadgeLabel,
  isAbortError,
  searchExperts,
  type BookingServiceMode,
  type PublicExpertSummary,
} from '../services/expertsApi';
import { COLORS, RADII, SPACING } from '../theme/tokens';

interface HomeScreenProps {
  mode: 'HOME' | 'EXPERTS';
  authUser: AuthUser | null;
  location: SelectedLocation;
  onChangeLocation: (location: SelectedLocation) => void;
  onOpenExpertsTab: () => void;
  onOpenProfileTab?: () => void;
  onRequireAuth?: () => void;
  onSelectExpert?: (
    expertId: string,
    context: { serviceMode: BookingServiceMode }
  ) => void;
}

const PAGE_LIMIT = 12;

export function HomeScreen({
  mode,
  authUser,
  location,
  onChangeLocation,
  onOpenExpertsTab,
  onOpenProfileTab,
  onRequireAuth,
  onSelectExpert,
}: HomeScreenProps) {
  const [serviceMode, setServiceMode] = useState<BookingServiceMode>('HOME');
  const [addressModalOpen, setAddressModalOpen] = useState(false);
  const [filterModalOpen, setFilterModalOpen] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [filters, setFilters] = useState<ExpertFilterValues>({
    specialtyTier: 'ALL',
    gender: 'ALL',
    pricePreset: 'ALL',
    district: 'ALL',
    sortBy: 'DISTANCE',
  });

  const [experts, setExperts] = useState<PublicExpertSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);

  const requestIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(searchQuery.trim()), 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.specialtyTier !== 'ALL') count++;
    if (filters.gender !== 'ALL') count++;
    if (filters.pricePreset !== 'ALL') count++;
    if (serviceMode === 'CLINIC' && filters.district !== 'ALL') count++;
    const defaultSort = serviceMode === 'HOME' ? 'DISTANCE' : 'RATING_DESC';
    if (filters.sortBy !== defaultSort) count++;
    return count;
  }, [filters, serviceMode]);

  const fetchExperts = useCallback(
    async (targetPage: number, append: boolean, isRefresh = false) => {
      if (append && abortControllerRef.current) return;
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const reqId = ++requestIdRef.current;

      if (isRefresh) {
        setRefreshing(true);
        setErrorMsg(null);
        setLoadMoreError(null);
      } else if (append) {
        setLoadingMore(true);
        setLoadMoreError(null);
      } else {
        setLoading(true);
        setErrorMsg(null);
        setLoadMoreError(null);
      }

      try {
        const priceRange = pricePresetToRange(filters.pricePreset);
        const res = await searchExperts(
          {
            serviceMode,
            specialtyTier:
              filters.specialtyTier === 'ALL'
                ? undefined
                : filters.specialtyTier,
            gender: filters.gender === 'ALL' ? undefined : filters.gender,
            minPrice: priceRange.minPrice,
            maxPrice: priceRange.maxPrice,
            lat: serviceMode === 'HOME' ? location.lat : undefined,
            lng: serviceMode === 'HOME' ? location.lng : undefined,
            district:
              serviceMode === 'CLINIC' && filters.district !== 'ALL'
                ? filters.district
                : undefined,
            q: debouncedQuery || undefined,
            sortBy:
              serviceMode === 'CLINIC' && filters.sortBy === 'DISTANCE'
                ? 'RATING_DESC'
                : filters.sortBy,
            page: targetPage,
            limit: PAGE_LIMIT,
          },
          controller.signal
        );

        if (reqId !== requestIdRef.current) return;

        setExperts((prev) => {
          if (!append) return res.items;
          const seen = new Set(prev.map((item) => item.id));
          return [...prev, ...res.items.filter((item) => !seen.has(item.id))];
        });
        setTotal(res.total);
        setPage(res.page);
        setHasMore(res.items.length > 0 && res.page * res.limit < res.total);
      } catch (err) {
        if (reqId !== requestIdRef.current || isAbortError(err)) return;
        const message =
          err instanceof Error
            ? err.message
            : 'Không thể tải danh sách chuyên gia.';
        if (append) {
          setLoadMoreError(message);
        } else {
          setErrorMsg(message);
        }
      } finally {
        if (reqId === requestIdRef.current) {
          abortControllerRef.current = null;
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
        }
      }
    },
    [serviceMode, location.lat, location.lng, filters, debouncedQuery]
  );

  useEffect(() => {
    void fetchExperts(1, false);
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [fetchExperts]);

  const handleResetFilters = () => {
    setSearchQuery('');
    setDebouncedQuery('');
    setFilters({
      specialtyTier: 'ALL',
      gender: 'ALL',
      pricePreset: 'ALL',
      district: 'ALL',
      sortBy: serviceMode === 'HOME' ? 'DISTANCE' : 'RATING_DESC',
    });
  };

  const handleOpenExpert = (expertId: string) => {
    onSelectExpert?.(expertId, { serviceMode });
  };

  const greetingName = authUser
    ? authUser.email.split('@')[0]
    : 'Khách ghé thăm';

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.greetingLabel}>
            {mode === 'HOME'
              ? `Xin chào, ${greetingName}`
              : 'Đội ngũ chuyên gia'}
          </Text>
          <Pressable
            accessibilityRole="button"
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 4 }}
            onPress={() => {
              if (serviceMode === 'HOME') {
                setAddressModalOpen(true);
              } else {
                setFilterModalOpen(true);
              }
            }}
            style={styles.locationRow}
          >
            <Ionicons name="location-sharp" size={14} color={COLORS.primary} />
            <Text style={styles.locationText} numberOfLines={1}>
              {serviceMode === 'HOME'
                ? location.label
                : filters.district !== 'ALL'
                  ? `${filters.district.replace(', Đà Nẵng', '')} · Khám tại phòng`
                  : 'Tất cả quận/huyện · Khám tại phòng'}
            </Text>
            <Ionicons
              name="chevron-down"
              size={14}
              color={COLORS.textMuted}
            />
          </Pressable>
        </View>

        {authUser ? (
          <TouchableOpacity
            onPress={onOpenProfileTab}
            style={styles.avatarBtn}
            accessibilityRole="button"
            accessibilityLabel="Mở hồ sơ"
          >
            <Ionicons name="person" size={18} color={COLORS.primary} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={onRequireAuth}
            style={styles.loginPill}
            accessibilityRole="button"
          >
            <Text style={styles.loginPillText}>Đăng nhập</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void fetchExperts(1, false, true)}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        {/* Service Mode Switch */}
        <View style={styles.modeSwitch}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: serviceMode === 'HOME' }}
            onPress={() => {
              if (serviceMode === 'HOME') return;
              setServiceMode('HOME');
              setFilters((prev) => ({
                ...prev,
                sortBy:
                  prev.sortBy === 'RATING_DESC' ? 'DISTANCE' : prev.sortBy,
              }));
            }}
            style={[
              styles.modeBtn,
              serviceMode === 'HOME' && styles.modeBtnActive,
            ]}
          >
            <Ionicons
              name="home-outline"
              size={16}
              color={
                serviceMode === 'HOME' ? COLORS.white : COLORS.textSecondary
              }
            />
            <Text
              style={[
                styles.modeBtnText,
                serviceMode === 'HOME' && styles.modeBtnTextActive,
              ]}
            >
              Tại nhà
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: serviceMode === 'CLINIC' }}
            onPress={() => {
              if (serviceMode === 'CLINIC') return;
              setServiceMode('CLINIC');
              setFilters((prev) => ({
                ...prev,
                sortBy: prev.sortBy === 'DISTANCE' ? 'RATING_DESC' : prev.sortBy,
              }));
            }}
            style={[
              styles.modeBtn,
              serviceMode === 'CLINIC' && styles.modeBtnActive,
            ]}
          >
            <Ionicons
              name="medkit-outline"
              size={16}
              color={
                serviceMode === 'CLINIC' ? COLORS.white : COLORS.textSecondary
              }
            />
            <Text
              style={[
                styles.modeBtnText,
                serviceMode === 'CLINIC' && styles.modeBtnTextActive,
              ]}
            >
              Tại phòng khám
            </Text>
          </Pressable>
        </View>

        {/* Address Picker Chip for Home Mode */}
        {serviceMode === 'HOME' && (
          <Pressable
            onPress={() => setAddressModalOpen(true)}
            style={({ pressed }) => [
              styles.addressBar,
              pressed && styles.pressed,
            ]}
          >
            <View style={styles.addressIconWrap}>
              <Ionicons name="navigate" size={16} color={COLORS.primary} />
            </View>
            <View style={styles.addressMeta}>
              <Text style={styles.addressLabel}>Địa chỉ phục vụ tại nhà</Text>
              <Text style={styles.addressValue} numberOfLines={1}>
                {location.label}
              </Text>
            </View>
            <Text style={styles.addressChange}>Đổi</Text>
          </Pressable>
        )}

        {/* Search Bar */}
        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Tìm chuyên gia, cổ vai gáy, gói dịch vụ..."
            placeholderTextColor={COLORS.textPlaceholder}
            value={searchQuery}
            onChangeText={setSearchQuery}
            maxLength={80}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Xóa từ khóa"
            >
              <Ionicons
                name="close-circle"
                size={18}
                color={COLORS.textPlaceholder}
              />
            </TouchableOpacity>
          )}
        </View>

        {mode === 'HOME' && (
          <>
            {/* Hero Banner */}
            <View style={styles.heroBanner}>
              <View style={styles.heroContent}>
                <View style={styles.heroBadge}>
                  <Text style={styles.heroBadgeText}>100% XÁC THỰC Y KHOA</Text>
                </View>
                <Text style={styles.heroTitle}>
                  Đặt lịch trị liệu & giãn cơ chuẩn y khoa
                </Text>
                <Text style={styles.heroSub}>
                  Tự động lọc chuyên gia trong bán kính phục vụ, minh bạch giá
                  và phụ phí di chuyển.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={onOpenExpertsTab}
                  style={({ pressed }) => [
                    styles.heroBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.heroBtnText}>Xem toàn bộ chuyên gia</Text>
                  <Ionicons
                    name="arrow-forward"
                    size={15}
                    color={COLORS.primary}
                  />
                </Pressable>
              </View>
            </View>

            {/* Service Categories */}
            <View style={styles.categoryRow}>
              <Pressable
                onPress={() => {
                  setFilters((prev) => ({
                    ...prev,
                    specialtyTier: 'STRETCHING',
                  }));
                  onOpenExpertsTab();
                }}
                style={({ pressed }) => [
                  styles.categoryCard,
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.categoryIcon, styles.stretchIconBg]}>
                  <Ionicons name="body-outline" size={21} color="#92400E" />
                </View>
                <Text style={styles.categoryTitle}>Giãn cơ</Text>
                <Text style={styles.categorySub}>
                  Giảm mỏi vai gáy, thư giãn cơ sâu
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setFilters((prev) => ({
                    ...prev,
                    specialtyTier: 'PHYSIOTHERAPY',
                  }));
                  onOpenExpertsTab();
                }}
                style={({ pressed }) => [
                  styles.categoryCard,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.categoryIcon}>
                  <Ionicons
                    name="medkit-outline"
                    size={21}
                    color={COLORS.primary}
                  />
                </View>
                <Text style={styles.categoryTitle}>VLTL / Nắn chỉnh</Text>
                <Text style={styles.categorySub}>
                  Phục hồi chấn thương & cột sống
                </Text>
              </Pressable>
            </View>
          </>
        )}

        {/* Section Header */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {mode === 'HOME'
              ? `Chuyên gia phù hợp (${total})`
              : `Danh sách chuyên gia (${total})`}
          </Text>
          {mode === 'HOME' && (
            <TouchableOpacity
              onPress={onOpenExpertsTab}
              hitSlop={12}
              style={styles.seeAllBtn}
              accessibilityRole="button"
            >
              <Text style={styles.seeAllText}>Xem tất cả →</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Quick Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Pressable
            accessibilityRole="button"
            onPress={() => setFilterModalOpen(true)}
            style={[
              styles.filterChip,
              activeFilterCount > 0 && styles.filterChipActive,
              styles.filterBtnChip,
            ]}
          >
            <Ionicons
              name="options-outline"
              size={15}
              color={
                activeFilterCount > 0
                  ? COLORS.primaryDark
                  : COLORS.textSecondary
              }
            />
            <Text
              style={[
                styles.filterChipText,
                activeFilterCount > 0 && styles.filterChipTextActive,
              ]}
            >
              Bộ lọc{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
            </Text>
          </Pressable>

          {(
            [
              { key: 'ALL', label: 'Tất cả' },
              { key: 'PHYSIOTHERAPY', label: 'VLTL / Nắn chỉnh' },
              { key: 'STRETCHING', label: 'Giãn cơ' },
            ] as const
          ).map((chip) => {
            const active = filters.specialtyTier === chip.key;
            return (
              <Pressable
                key={chip.key}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() =>
                  setFilters((prev) => ({ ...prev, specialtyTier: chip.key }))
                }
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    active && styles.filterChipTextActive,
                  ]}
                >
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Results / 4 UI States */}
        <View style={styles.listSection}>
          {loading ? (
            <View style={styles.listSection}>
              {[0, 1, 2].map((skeletonIdx) => (
                <View key={skeletonIdx} style={styles.skeletonCard}>
                  <View style={styles.expertTop}>
                    <View style={styles.skeletonAvatar} />
                    <View style={styles.skeletonInfo}>
                      <View style={[styles.skeletonLine, styles.skeletonLineLg]} />
                      <View style={[styles.skeletonLine, styles.skeletonLineSm]} />
                      <View style={[styles.skeletonLine, styles.skeletonLineMd]} />
                    </View>
                  </View>
                  <View style={[styles.skeletonLine, styles.skeletonLineFull]} />
                  <View style={styles.skeletonFooter}>
                    <View style={[styles.skeletonLine, styles.skeletonLineMd]} />
                    <View style={styles.skeletonBtn} />
                  </View>
                </View>
              ))}
            </View>
          ) : errorMsg ? (
            <View style={styles.stateBox}>
              <Ionicons
                name="cloud-offline-outline"
                size={34}
                color={COLORS.danger}
              />
              <Text style={styles.stateTitle}>Không tải được dữ liệu</Text>
              <Text style={styles.stateSub}>{errorMsg}</Text>
              <Pressable
                onPress={() => void fetchExperts(1, false)}
                style={styles.retryBtn}
              >
                <Text style={styles.retryBtnText}>Thử lại</Text>
              </Pressable>
            </View>
          ) : experts.length === 0 ? (
            <View style={styles.stateBox}>
              <Ionicons
                name="search-outline"
                size={34}
                color={COLORS.textPlaceholder}
              />
              <Text style={styles.stateTitle}>
                Chưa tìm thấy chuyên gia phù hợp
              </Text>
              <Text style={styles.stateSub}>
                Thử đổi địa chỉ, hình thức dịch vụ hoặc xóa bớt bộ lọc.
              </Text>
              <Pressable onPress={handleResetFilters} style={styles.resetBtn}>
                <Text style={styles.resetBtnText}>Xóa bộ lọc</Text>
              </Pressable>
            </View>
          ) : (
            <>
              {experts.map((item) => {
                const isPhysio = item.specialtyTier === 'PHYSIOTHERAPY';
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => handleOpenExpert(item.id)}
                    style={({ pressed }) => [
                      styles.expertCard,
                      pressed && styles.cardPressed,
                    ]}
                  >
                    <View style={styles.expertTop}>
                      {item.avatarUrl ? (
                        <Image
                          source={{ uri: item.avatarUrl }}
                          style={styles.expertAvatarImg}
                        />
                      ) : (
                        <View style={styles.expertAvatar}>
                          <Text style={styles.expertInitials}>
                            {getInitials(item.displayName)}
                          </Text>
                        </View>
                      )}

                      <View style={styles.expertInfo}>
                        <View style={styles.expertNameRow}>
                          <Text style={styles.expertName} numberOfLines={1}>
                            {item.displayName}
                          </Text>
                          <Ionicons
                            name="checkmark-circle"
                            size={15}
                            color={COLORS.primary}
                          />
                        </View>

                        <View
                          style={[
                            styles.tierBadge,
                            isPhysio ? styles.tierPhysio : styles.tierStretch,
                          ]}
                        >
                          <Text
                            style={[
                              styles.tierBadgeText,
                              isPhysio
                                ? styles.tierPhysioText
                                : styles.tierStretchText,
                            ]}
                          >
                            {getSpecialtyBadgeLabel(item.specialtyTier)}
                          </Text>
                        </View>

                        <View style={styles.metaRow}>
                          <Text style={styles.metaChip}>
                            {item.ratingCount > 0
                              ? `★ ${item.ratingAvg.toFixed(1)} (${item.ratingCount})`
                              : 'Mới'}
                          </Text>
                          <Text style={styles.metaDot}>•</Text>
                          <Text style={styles.metaText}>
                            {item.yearsOfExperience} năm KN
                          </Text>
                          {item.distanceKm != null && (
                            <>
                              <Text style={styles.metaDot}>•</Text>
                              <Text style={styles.metaDistance}>
                                ~{item.distanceKm} km
                              </Text>
                            </>
                          )}
                        </View>
                      </View>
                    </View>

                    {item.bio && (
                      <Text style={styles.expertBio} numberOfLines={2}>
                        {item.bio}
                      </Text>
                    )}

                    <View style={styles.expertFooter}>
                      <View style={styles.priceCol}>
                        {item.district ? (
                          <Text style={styles.districtText} numberOfLines={1}>
                            {item.district}
                          </Text>
                        ) : null}
                        <Text style={styles.priceText}>
                          Từ {formatVnd(item.minPriceVnd)}{' '}
                          <Text style={styles.priceUnit}>/ buổi</Text>
                        </Text>
                        {serviceMode === 'HOME' &&
                          item.estimatedTravelFeeVnd != null && (
                            <Text style={styles.travelFeeText}>
                              {item.estimatedTravelFeeVnd > 0
                                ? `Phụ phí di chuyển dự kiến: +${formatVnd(
                                    item.estimatedTravelFeeVnd
                                  )}`
                                : 'Miễn phí di chuyển'}
                            </Text>
                          )}
                      </View>

                      <View style={styles.bookBtn}>
                        <Text style={styles.bookBtnText}>Xem hồ sơ</Text>
                      </View>
                    </View>
                  </Pressable>
                );
              })}

              {loadMoreError && (
                <View style={styles.loadMoreErrorBox}>
                  <Text style={styles.loadMoreErrorText}>{loadMoreError}</Text>
                </View>
              )}

              {hasMore && (
                <Pressable
                  onPress={() => void fetchExperts(page + 1, true)}
                  disabled={loadingMore || refreshing}
                  style={styles.loadMoreBtn}
                >
                  {loadingMore ? (
                    <ActivityIndicator size="small" color={COLORS.primary} />
                  ) : (
                    <Text style={styles.loadMoreText}>
                      {loadMoreError
                        ? 'Thử tải thêm lại'
                        : `Xem thêm (${total - experts.length})`}
                    </Text>
                  )}
                </Pressable>
              )}
            </>
          )}
        </View>
      </ScrollView>

      <AddressPickerModal
        visible={addressModalOpen}
        currentLocation={location}
        onSelect={onChangeLocation}
        onClose={() => setAddressModalOpen(false)}
      />

      <FilterSheetModal
        visible={filterModalOpen}
        values={filters}
        isHomeMode={serviceMode === 'HOME'}
        onApply={setFilters}
        onClose={() => setFilterModalOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'web' ? 16 : Platform.OS === 'ios' ? 56 : 40,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceTrack,
    gap: SPACING.md,
  },
  headerLeft: {
    flex: 1,
    gap: 3,
  },
  greetingLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 32,
    gap: 4,
  },
  locationText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: COLORS.textMuted,
    flexShrink: 1,
  },
  avatarBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginPill: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.primary,
  },
  loginPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.white,
  },
  scrollContent: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm + 2,
    paddingBottom: SPACING.xxl,
    gap: SPACING.sm + 2,
  },
  modeSwitch: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 4,
  },
  modeBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADII.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  modeBtnActive: {
    backgroundColor: COLORS.primary,
  },
  modeBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  modeBtnTextActive: {
    color: COLORS.white,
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
  searchWrap: {
    height: 46,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    color: COLORS.textPrimary,
  },
  heroBanner: {
    borderRadius: RADII.lg,
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md + 2,
  },
  heroContent: {
    gap: 5,
  },
  heroBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  heroBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.white,
    letterSpacing: 0.4,
  },
  heroTitle: {
    fontSize: 16.5,
    lineHeight: 21,
    fontWeight: '800',
    color: COLORS.white,
  },
  heroSub: {
    fontSize: 12,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.88)',
  },
  heroBtn: {
    alignSelf: 'flex-start',
    marginTop: 2,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: COLORS.white,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    borderRadius: RADII.md,
  },
  heroBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: SPACING.sm + 2,
  },
  categoryCard: {
    flex: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    gap: 4,
  },
  categoryIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stretchIconBg: {
    backgroundColor: '#FEF3C7',
  },
  categoryTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  categorySub: {
    fontSize: 11.5,
    lineHeight: 15,
    color: COLORS.textMuted,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  seeAllBtn: {
    minHeight: 44,
    justifyContent: 'center',
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  filterRow: {
    gap: SPACING.sm,
  },
  filterChip: {
    minHeight: 44,
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    justifyContent: 'center',
  },
  filterBtnChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  filterChipActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  filterChipTextActive: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  listSection: {
    gap: SPACING.md,
  },
  expertCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    padding: SPACING.md + 2,
    gap: SPACING.sm + 2,
  },
  cardPressed: {
    backgroundColor: COLORS.surfaceMuted,
  },
  expertTop: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  expertAvatarImg: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  expertAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expertInitials: {
    fontSize: 15.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  expertInfo: {
    flex: 1,
    gap: 4,
  },
  expertNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  expertName: {
    fontSize: 15.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flexShrink: 1,
  },
  tierBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  tierPhysio: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  tierStretch: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  tierBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  tierPhysioText: {
    color: COLORS.primaryDark,
  },
  tierStretchText: {
    color: '#92400E',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
  },
  metaChip: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  metaDot: {
    fontSize: 12,
    color: COLORS.textPlaceholder,
  },
  metaText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  metaDistance: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  expertBio: {
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textBody,
  },
  expertFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
  },
  priceCol: {
    flex: 1,
    gap: 2,
  },
  districtText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  priceText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  priceUnit: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
  travelFeeText: {
    fontSize: 11.5,
    color: COLORS.primaryDark,
    fontWeight: '600',
  },
  bookBtn: {
    paddingHorizontal: SPACING.lg,
    minHeight: 44,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skeletonCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    padding: SPACING.md + 2,
    gap: SPACING.sm + 2,
  },
  skeletonAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.surfaceTrack,
  },
  skeletonInfo: {
    flex: 1,
    gap: 8,
    justifyContent: 'center',
  },
  skeletonLine: {
    height: 12,
    borderRadius: 6,
    backgroundColor: COLORS.surfaceTrack,
  },
  skeletonLineLg: {
    width: '68%',
    height: 14,
  },
  skeletonLineMd: {
    width: '48%',
  },
  skeletonLineSm: {
    width: '32%',
  },
  skeletonLineFull: {
    width: '92%',
  },
  skeletonFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
  },
  skeletonBtn: {
    width: 96,
    height: 44,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surfaceTrack,
  },
  bookBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.white,
  },
  loadMoreErrorBox: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.md,
    backgroundColor: COLORS.dangerBg,
  },
  loadMoreErrorText: {
    fontSize: 12.5,
    color: COLORS.danger,
    textAlign: 'center',
  },
  loadMoreBtn: {
    height: 44,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadMoreText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  stateBox: {
    alignItems: 'center',
    paddingVertical: SPACING.xxl,
    paddingHorizontal: SPACING.lg,
    gap: 8,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
  },
  stateTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  stateSub: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  retryBtn: {
    marginTop: 4,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: SPACING.xl,
    paddingVertical: 10,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
  },
  retryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.white,
  },
  resetBtn: {
    marginTop: 4,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
    paddingVertical: 9,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: COLORS.primarySoft,
  },
  resetBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  pressed: {
    opacity: 0.85,
  },
});
