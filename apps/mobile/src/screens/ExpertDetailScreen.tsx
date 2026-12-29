import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AddressPickerModal } from '../components/AddressPickerModal';
import { ExpertBookingFooter } from '../components/expert-detail/ExpertBookingFooter';
import { ExpertHeroCard } from '../components/expert-detail/ExpertHeroCard';
import { ExpertPackageSection } from '../components/expert-detail/ExpertPackageSection';
import { ExpertReviewsSection } from '../components/expert-detail/ExpertReviewsSection';
import {
  buildNext7Days,
  ExpertSlotPicker,
  meetsLeadTime,
  MINUTE_MS,
  vietnamDate,
} from '../components/expert-detail/ExpertSlotPicker';
import type { SelectedLocation } from '../constants/locations';
import {
  formatVnd,
  getExpertAvailabilitySlots,
  getExpertDetail,
  getExpertReviews,
  isAbortError,
  type AvailabilitySlotItem,
  type BookingServiceMode,
  type PublicExpertDetail,
  type PublicReviewItem,
  type PublicServicePackage,
} from '../services/expertsApi';
import { COLORS, RADII, SPACING } from '../theme/tokens';

interface ExpertDetailScreenProps {
  expertId: string;
  initialServiceMode: BookingServiceMode;
  location: SelectedLocation;
  onChangeLocation: (location: SelectedLocation) => void;
  onBack: () => void;
  onRequireAuth?: () => void;
  isAuthenticated: boolean;
}

export function ExpertDetailScreen({
  expertId,
  initialServiceMode,
  location,
  onChangeLocation,
  onBack,
  onRequireAuth,
  isAuthenticated,
}: ExpertDetailScreenProps) {
  const [now, setNow] = useState(Date.now);
  const today = vietnamDate(now);
  const dayOptions = useMemo(() => buildNext7Days(today), [today]);

  const [profile, setProfile] = useState<{
    detail: PublicExpertDetail;
    coords: { lat: number; lng: number };
  } | null>(null);
  const detail = profile?.detail ?? null;
  const updatingLocation =
    profile != null &&
    (profile.coords.lat !== location.lat || profile.coords.lng !== location.lng);
  const [reviews, setReviews] = useState<PublicReviewItem[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState(false);
  const [reviewsRevision, setReviewsRevision] = useState(0);
  const loadedReviewsExpertIdRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [locationRefreshError, setLocationRefreshError] = useState<string | null>(
    null
  );
  const [addressModalOpen, setAddressModalOpen] = useState(false);

  const [activeMode, setActiveMode] =
    useState<BookingServiceMode>(initialServiceMode);
  const [selectedPackageId, setSelectedPackageId] = useState<string | null>(
    null
  );
  const [selectedDate, setSelectedDate] = useState(today);
  const [slots, setSlots] = useState<AvailabilitySlotItem[]>([]);
  const [slotSource, setSlotSource] = useState<
    'SCHEDULE_ONLY' | 'REAL_SCHEDULE'
  >('SCHEDULE_ONLY');
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [slotRevision, setSlotRevision] = useState(0);
  const [chosenTime, setSelectedSlot] = useState<string | null>(null);
  const selectedSlot =
    chosenTime && meetsLeadTime(selectedDate, chosenTime, now) ? chosenTime : null;

  useEffect(() => {
    function syncTime() {
      const current = Date.now();
      setNow(current);
      timer = setTimeout(syncTime, MINUTE_MS - (current % MINUTE_MS));
    }
    let timer = setTimeout(syncTime, MINUTE_MS - (Date.now() % MINUTE_MS));
    const subscription = AppState.addEventListener('change', (state) => {
      clearTimeout(timer);
      if (state === 'active') {
        syncTime();
        setLoadingSlots(true);
        setSlotRevision((revision) => revision + 1);
      }
    });
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  if (selectedDate < today) {
    setSelectedDate(today);
    setSelectedSlot(null);
  }

  const detailReqIdRef = useRef(0);
  const detailAbortRef = useRef<AbortController | null>(null);
  const loadedExpertIdRef = useRef<string | null>(null);
  const activeModeRef = useRef<BookingServiceMode>(activeMode);
  const selectedPackageIdRef = useRef<string | null>(selectedPackageId);
  const hasDetailRef = useRef(false);

  useEffect(() => {
    activeModeRef.current = activeMode;
  }, [activeMode]);

  useEffect(() => {
    selectedPackageIdRef.current = selectedPackageId;
  }, [selectedPackageId]);

  const loadDetail = useCallback(async () => {
    detailAbortRef.current?.abort();
    const controller = new AbortController();
    detailAbortRef.current = controller;
    const reqId = ++detailReqIdRef.current;
    const isNewExpert = loadedExpertIdRef.current !== expertId;

    if (isNewExpert) {
      loadedExpertIdRef.current = expertId;
      hasDetailRef.current = false;
      setProfile(null);
      setLocationRefreshError(null);
      setSelectedPackageId(null);
      selectedPackageIdRef.current = null;
      setSelectedSlot(null);
      setSlots([]);
      setSlotsError(null);
    }

    if (isNewExpert || !hasDetailRef.current) {
      setLoading(true);
    }
    setErrorMsg(null);
    setLocationRefreshError(null);
    try {
      const coords = { lat: location.lat, lng: location.lng };
      const expertData = await getExpertDetail(
        expertId,
        coords,
        controller.signal
      );
      if (reqId !== detailReqIdRef.current) return;

      hasDetailRef.current = true;
      setProfile({ detail: expertData, coords });
      setLoadingSlots(true);

      let nextMode: BookingServiceMode = isNewExpert
        ? initialServiceMode
        : activeModeRef.current;
      if (nextMode === 'HOME' && !expertData.acceptsHome && expertData.acceptsClinic) {
        nextMode = 'CLINIC';
      } else if (
        nextMode === 'CLINIC' &&
        !expertData.acceptsClinic &&
        expertData.acceptsHome
      ) {
        nextMode = 'HOME';
      }
      const modeChanged = activeModeRef.current !== nextMode;
      activeModeRef.current = nextMode;
      setActiveMode(nextMode);

      const pkgs =
        nextMode === 'HOME' ? expertData.homePackages : expertData.clinicPackages;
      const preservedPkgId =
        !isNewExpert &&
        selectedPackageIdRef.current &&
        pkgs.some((p) => p.id === selectedPackageIdRef.current)
          ? selectedPackageIdRef.current
          : (pkgs[0]?.id ?? null);
      if (modeChanged || preservedPkgId !== selectedPackageIdRef.current) {
        setSelectedSlot(null);
      }
      selectedPackageIdRef.current = preservedPkgId;
      setSelectedPackageId(preservedPkgId);
    } catch (err) {
      if (reqId !== detailReqIdRef.current || isAbortError(err)) return;
      const msg =
        err instanceof Error
          ? err.message
          : 'Không tải được hồ sơ chuyên gia.';
      if (hasDetailRef.current) {
        setLocationRefreshError(msg);
      } else {
        setErrorMsg(msg);
      }
    } finally {
      if (reqId === detailReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [expertId, initialServiceMode, location.lat, location.lng]);

  useEffect(() => {
    void loadDetail();
    return () => {
      detailAbortRef.current?.abort();
    };
  }, [loadDetail]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const isNewExpert = loadedReviewsExpertIdRef.current !== expertId;
    if (isNewExpert) {
      loadedReviewsExpertIdRef.current = expertId;
      setReviews([]);
    }
    setReviewsLoading(true);
    setReviewsError(false);

    getExpertReviews(expertId, 1, 10, controller.signal)
      .then((res) => {
        if (!active) return;
        setReviews(res.items);
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return;
        setReviews([]);
        setReviewsError(true);
      })
      .finally(() => {
        if (active) setReviewsLoading(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [expertId, reviewsRevision]);

  const activePackages: PublicServicePackage[] = useMemo(() => {
    if (!detail) return [];
    return activeMode === 'HOME' ? detail.homePackages : detail.clinicPackages;
  }, [detail, activeMode]);

  const selectedPackage = useMemo(
    () => activePackages.find((p) => p.id === selectedPackageId) ?? null,
    [activePackages, selectedPackageId]
  );

  const handleSwitchMode = (mode: BookingServiceMode) => {
    if (!detail || mode === activeMode) return;
    if (mode === 'HOME' && !detail.acceptsHome) return;
    if (mode === 'CLINIC' && !detail.acceptsClinic) return;
    setActiveMode(mode);
    setSelectedSlot(null);
    const nextPkgs =
      mode === 'HOME' ? detail.homePackages : detail.clinicPackages;
    setSelectedPackageId(nextPkgs[0]?.id ?? null);
  };

  useEffect(() => {
    if (!detail || !selectedPackageId || !selectedDate) {
      setSlots([]);
      setSlotsError(null);
      setLoadingSlots(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    setLoadingSlots(true);
    setSlotsError(null);

    getExpertAvailabilitySlots(
      detail.id,
      {
        date: selectedDate,
        serviceMode: activeMode,
        packageId: selectedPackageId,
      },
      controller.signal
    )
      .then((res) => {
        if (!active) return;
        setSlots(res.slots);
        setSlotSource(res.slotSource);
        setSelectedSlot((time) =>
          time && res.slots.some((slot) => slot.available && slot.startTime === time)
            ? time
            : null
        );
      })
      .catch((err) => {
        if (!active || isAbortError(err)) return;
        setSlots([]);
        setSlotsError(
          err instanceof Error
            ? err.message
            : 'Không tải được lịch trống.'
        );
      })
      .finally(() => {
        if (active) setLoadingSlots(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [detail, activeMode, selectedPackageId, selectedDate, slotRevision, today]);

  const isMissingBaseCoords =
    activeMode === 'HOME' &&
    !updatingLocation &&
    detail != null &&
    detail.distanceKm == null;

  const isOutOfRadius =
    activeMode === 'HOME' &&
    !updatingLocation &&
    detail != null &&
    (detail.withinServiceRadius === false ||
      (detail.withinServiceRadius == null &&
        detail.distanceKm != null &&
        detail.distanceKm > detail.maxRadiusKm));

  const isHomeUnavailable =
    isOutOfRadius || isMissingBaseCoords || (activeMode === 'HOME' && updatingLocation);
  const canContinue =
    !!selectedPackage &&
    !!selectedSlot &&
    !isHomeUnavailable &&
    !loadingSlots &&
    !slotsError;

  const showMessage = (title: string, message: string) => {
    if (Platform.OS === 'web') {
      const win = globalThis as { alert?: (msg: string) => void };
      if (typeof win.alert === 'function') {
        win.alert(`${title}\n\n${message}`);
      }
      return;
    }
    Alert.alert(title, message);
  };

  const handleContinue = () => {
    if (!canContinue || !detail || !selectedPackage || !selectedSlot) return;
    const current = Date.now();
    if (!meetsLeadTime(selectedDate, selectedSlot, current)) {
      setNow(current);
      setSelectedSlot(null);
      return;
    }
    if (!isAuthenticated && onRequireAuth) {
      onRequireAuth();
      return;
    }
    showMessage(
      'Sẵn sàng sang bước sàng lọc y tế (T-10)',
      `Chuyên gia: ${detail.displayName}\nHình thức: ${
        activeMode === 'HOME' ? 'Tại nhà' : 'Tại phòng khám'
      }\nGói: ${selectedPackage.name} (${formatVnd(
        selectedPackage.priceVnd
      )})\nThời gian: ${selectedSlot} ngày ${selectedDate}`
    );
  };

  const displayDistrict = detail
    ? activeMode === 'CLINIC'
      ? detail.acceptsClinic
        ? detail.clinicDistrict ?? null
        : null
      : detail.district
    : null;
  const estimatedTravelFeeVnd =
    detail && activeMode === 'HOME' ? detail.estimatedTravelFeeVnd : null;

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={onBack}
          style={styles.backBtn}
          accessibilityLabel="Quay lại"
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Hồ sơ chuyên gia
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      {loading ? (
        <View style={styles.stateBox}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.stateText}>Đang tải thông tin chuyên gia...</Text>
        </View>
      ) : errorMsg || !detail ? (
        <View style={styles.stateBox}>
          <Ionicons name="alert-circle-outline" size={40} color={COLORS.danger} />
          <Text style={styles.errorTitle}>Không tải được hồ sơ</Text>
          <Text style={styles.stateText}>{errorMsg}</Text>
          <Pressable onPress={() => void loadDetail()} style={styles.retryBtn}>
            <Text style={styles.retryBtnText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            showsVerticalScrollIndicator={false}
          >
            <ExpertHeroCard
              detail={detail}
              activeMode={activeMode}
              displayDistrict={displayDistrict}
              updatingLocation={updatingLocation}
            />

            <ExpertPackageSection
              detail={detail}
              activeMode={activeMode}
              activePackages={activePackages}
              selectedPackageId={selectedPackageId}
              locationLabel={location.label}
              locationRefreshError={locationRefreshError}
              isMissingBaseCoords={isMissingBaseCoords}
              isOutOfRadius={isOutOfRadius}
              onSwitchMode={handleSwitchMode}
              onOpenAddressModal={() => setAddressModalOpen(true)}
              onRetryDetail={() => void loadDetail()}
              onSelectPackage={(packageId) => {
                setSelectedPackageId(packageId);
                setSelectedSlot(null);
              }}
            />

            {selectedPackage && (
              <ExpertSlotPicker
                dayOptions={dayOptions}
                selectedDate={selectedDate}
                slots={slots}
                slotSource={slotSource}
                loadingSlots={loadingSlots}
                slotsError={slotsError}
                selectedSlot={selectedSlot}
                now={now}
                onSelectDate={(dateStr) => {
                  setSelectedDate(dateStr);
                  setSelectedSlot(null);
                }}
                onSelectSlot={setSelectedSlot}
                onRetrySlots={() => setSlotRevision((prev) => prev + 1)}
              />
            )}

            <ExpertReviewsSection
              ratingCount={detail.ratingCount}
              reviews={reviews}
              loading={reviewsLoading}
              error={reviewsError}
              onRetry={() => setReviewsRevision((prev) => prev + 1)}
            />
          </ScrollView>

          <ExpertBookingFooter
            selectedPackage={selectedPackage}
            activeMode={activeMode}
            updatingLocation={updatingLocation}
            isMissingBaseCoords={isMissingBaseCoords}
            isOutOfRadius={isOutOfRadius}
            isHomeUnavailable={isHomeUnavailable}
            maxRadiusKm={detail.maxRadiusKm}
            estimatedTravelFeeVnd={estimatedTravelFeeVnd}
            selectedSlot={selectedSlot}
            canContinue={canContinue}
            onContinue={handleContinue}
          />
        </>
      )}

      <AddressPickerModal
        visible={addressModalOpen}
        currentLocation={location}
        onSelect={onChangeLocation}
        onClose={() => setAddressModalOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.surfaceMuted,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'web' ? 16 : Platform.OS === 'ios' ? 54 : 38,
    paddingBottom: SPACING.md,
    paddingHorizontal: SPACING.lg,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceTrack,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  headerSpacer: {
    width: 44,
  },
  stateBox: {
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
  stateText: {
    fontSize: 13.5,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: SPACING.sm,
    paddingHorizontal: SPACING.xl,
    paddingVertical: 11,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
  },
  retryBtnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  scrollContent: {
    padding: SPACING.lg,
    paddingBottom: SPACING.xl,
    gap: SPACING.lg,
  },
});
