import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AddressPickerModal } from '../components/AddressPickerModal';
import {
  DA_NANG_DISTRICTS,
  type SelectedLocation,
} from '../constants/locations';
import {
  ApiError,
  getExpertAvailability,
  updateExpertAvailability,
  type AuthUser,
  type ExpertAvailabilityConfig,
  type WeeklyScheduleSlot,
} from '../services/authApi';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface AvailabilityScreenProps {
  authUser: AuthUser;
  onBack?: () => void;
}

const DAY_LABELS: Record<number, string> = {
  1: 'Thứ 2',
  2: 'Thứ 3',
  3: 'Thứ 4',
  4: 'Thứ 5',
  5: 'Thứ 6',
  6: 'Thứ 7',
  0: 'Chủ nhật',
};

const TIME_PRESETS = [
  { label: 'Sáng', startTime: '08:00', endTime: '12:00' },
  { label: 'Chiều', startTime: '13:30', endTime: '18:00' },
  { label: 'Cả ngày', startTime: '08:00', endTime: '17:30' },
];

const SERVICE_MODE_OPTIONS: ReadonlyArray<{
  key: WeeklyScheduleSlot['serviceMode'];
  label: string;
}> = [
  { key: 'HOME', label: 'Tại nhà' },
  { key: 'CLINIC', label: 'Tại phòng' },
  { key: 'BOTH', label: 'Cả hai' },
];

const SERVICE_MODE_LABELS: Record<WeeklyScheduleSlot['serviceMode'], string> = {
  HOME: 'Tại nhà',
  CLINIC: 'Tại phòng',
  BOTH: 'Cả hai',
};

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function formatMoneyInput(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return '';
  return digits
    .replace(/^0+(?=\d)/, '')
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function formatTimeInput(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

export function AvailabilityScreen({
  authUser,
  onBack,
}: AvailabilityScreenProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [acceptsHome, setAcceptsHome] = useState(true);
  const [acceptsClinic, setAcceptsClinic] = useState(true);
  const [maxRadiusKm, setMaxRadiusKm] = useState('10');
  const [freeTravelRadiusKm, setFreeTravelRadiusKm] = useState('3');
  const [extraKmFeeVnd, setExtraKmFeeVnd] = useState('15000');
  const [bufferMinutes, setBufferMinutes] = useState('15');
  const [baseLat, setBaseLat] = useState<number | null>(null);
  const [baseLng, setBaseLng] = useState<number | null>(null);
  const [baseAddress, setBaseAddress] = useState<string>('');
  const [baseSource, setBaseSource] =
    useState<SelectedLocation['source']>('PRESET');
  const [clinicAddress, setClinicAddress] = useState<string>('');
  const [clinicDistrict, setClinicDistrict] = useState<string>('');
  const [district, setDistrict] = useState<string>('');
  const [locationPickerOpen, setLocationPickerOpen] = useState(false);
  const [weeklySlots, setWeeklySlots] = useState<WeeklyScheduleSlot[]>([]);
  const [expandedDay, setExpandedDay] = useState<number | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const hydrate = useCallback((cfg: ExpertAvailabilityConfig) => {
    setAcceptsHome(cfg.acceptsHome);
    setAcceptsClinic(cfg.acceptsClinic);
    setMaxRadiusKm(String(cfg.maxRadiusKm));
    setFreeTravelRadiusKm(String(cfg.freeTravelRadiusKm ?? 3));
    setExtraKmFeeVnd(formatMoneyInput(String(cfg.extraKmFeeVnd)));
    setBufferMinutes(String(cfg.bufferMinutes));
    setBaseLat(cfg.baseLat ?? null);
    setBaseLng(cfg.baseLng ?? null);
    setBaseAddress(cfg.baseAddress ?? '');
    if (cfg.baseLat != null && cfg.baseLng != null) {
      const matchesPreset = DA_NANG_DISTRICTS.some(
        (loc) =>
          loc.district === cfg.district &&
          Math.abs(loc.lat - cfg.baseLat!) < 1e-4 &&
          Math.abs(loc.lng - cfg.baseLng!) < 1e-4
      );
      setBaseSource(
        matchesPreset ? 'PRESET' : cfg.district ? 'PLACES' : 'GPS'
      );
    } else {
      setBaseSource('PRESET');
    }
    setClinicAddress(cfg.clinicAddress ?? '');
    setClinicDistrict(cfg.clinicDistrict ?? '');
    setDistrict(cfg.district ?? '');
    setWeeklySlots(cfg.weeklySlots);
    setHydrated(true);
  }, []);

  const loadAvailability = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const cfg = await getExpertAvailability(authUser.accessToken);
      hydrate(cfg);
    } catch (err) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải cấu hình lịch làm việc.'
      );
    } finally {
      setLoading(false);
    }
  }, [authUser.accessToken, hydrate]);

  useEffect(() => {
    void loadAvailability();
  }, [loadAvailability]);

  const updateSlot = (
    dayOfWeek: number,
    patch: Partial<WeeklyScheduleSlot>
  ) => {
    setSuccessMsg(null);
    setWeeklySlots((prev) =>
      prev.map((slot) =>
        slot.dayOfWeek === dayOfWeek ? { ...slot, ...patch } : slot
      )
    );
  };

  const applySlotToEnabledDays = (source: WeeklyScheduleSlot) => {
    setError(null);
    setWeeklySlots((prev) =>
      prev.map((slot) =>
        slot.enabled
          ? {
              ...slot,
              startTime: source.startTime,
              endTime: source.endTime,
              serviceMode: source.serviceMode,
            }
          : slot
      )
    );
    setSuccessMsg(
      `Đã sao chép khung giờ ${DAY_LABELS[source.dayOfWeek]} cho các ngày đang bật. Nhớ bấm "Lưu cấu hình lịch" để lưu lại.`
    );
  };

  const handleSave = async () => {
    setError(null);
    setSuccessMsg(null);

    if (!acceptsHome && !acceptsClinic) {
      setError(
        'Vui lòng bật ít nhất một hình thức nhận khách (Tại nhà hoặc Tại phòng).'
      );
      return;
    }

    const radius = Number.parseInt(maxRadiusKm, 10);
    if (Number.isNaN(radius) || radius < 1 || radius > 50) {
      setError('Bán kính phục vụ phải nằm trong khoảng 1 – 50 km.');
      return;
    }

    const freeKm = Number.parseInt(freeTravelRadiusKm, 10);
    if (Number.isNaN(freeKm) || freeKm < 0 || freeKm > radius) {
      setError(
        `Số km miễn phí di chuyển phải từ 0 đến ${radius} km (không vượt quá bán kính tối đa).`
      );
      return;
    }

    const fee = Number.parseInt(extraKmFeeVnd.replace(/[^0-9]/g, ''), 10);
    if (Number.isNaN(fee) || fee < 0 || fee > 500000) {
      setError('Phí vượt km phải từ 0 đến 500.000đ.');
      return;
    }

    const buffer = Number.parseInt(bufferMinutes, 10);
    if (Number.isNaN(buffer) || buffer < 0 || buffer > 120) {
      setError('Thời gian đệm giữa các ca phải từ 0 – 120 phút.');
      return;
    }

    for (const slot of weeklySlots) {
      if (!TIME_REGEX.test(slot.startTime) || !TIME_REGEX.test(slot.endTime)) {
        setError(
          `Khung giờ ${DAY_LABELS[slot.dayOfWeek]} chưa đúng định dạng HH:mm (VD: 08:00).`
        );
        return;
      }
      if (slot.enabled && slot.startTime >= slot.endTime) {
        setError(
          `Giờ kết thúc của ${DAY_LABELS[slot.dayOfWeek]} phải lớn hơn giờ bắt đầu.`
        );
        return;
      }
    }

    setSaving(true);
    try {
      const updated = await updateExpertAvailability(
        {
          acceptsHome,
          acceptsClinic,
          maxRadiusKm: radius,
          freeTravelRadiusKm: freeKm,
          extraKmFeeVnd: fee,
          bufferMinutes: buffer,
          baseLat,
          baseLng,
          baseAddress: baseAddress.trim() || null,
          clinicAddress: clinicAddress.trim() || null,
          clinicDistrict: clinicDistrict.trim() || null,
          district: district.trim() || null,
          weeklySlots,
        },
        authUser.accessToken
      );
      hydrate(updated);
      setSuccessMsg('Đã lưu cấu hình lịch làm việc & bán kính thành công.');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể lưu cấu hình lúc này.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Header */}
      <View style={styles.topBar}>
        {onBack ? (
          <TouchableOpacity onPress={onBack} style={styles.iconBtn}>
            <Ionicons name="arrow-back" size={20} color={COLORS.textPrimary} />
          </TouchableOpacity>
        ) : (
          <View style={styles.iconSpacer} />
        )}
        <Text style={styles.topTitle}>Lịch làm & Bán kính</Text>
        <View style={styles.iconSpacer} />
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Đang tải cấu hình...</Text>
        </View>
      ) : !hydrated && loadError ? (
        <View style={styles.centerBox}>
          <Ionicons
            name="cloud-offline-outline"
            size={36}
            color={COLORS.danger}
          />
          <Text style={styles.errorStateTitle}>Không tải được cấu hình</Text>
          <Text style={styles.errorStateText}>{loadError}</Text>
          <Pressable
            onPress={() => void loadAvailability()}
            style={styles.retryBtn}
          >
            <Text style={styles.retryBtnText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {successMsg && (
            <View style={styles.successBanner}>
              <Ionicons
                name="checkmark-circle"
                size={17}
                color={COLORS.success}
              />
              <Text style={styles.successBannerText}>{successMsg}</Text>
            </View>
          )}

          {error && (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={17} color={COLORS.danger} />
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          )}

          {/* Service Mode Toggles */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Hình thức nhận khách</Text>
            <View style={styles.toggleRow}>
              <View style={styles.toggleMeta}>
                <Text style={styles.toggleLabel}>Nhận khách Tại nhà</Text>
                <Text style={styles.toggleSub}>
                  Di chuyển tới địa chỉ khách hàng đặt lịch
                </Text>
              </View>
              <Switch
                value={acceptsHome}
                onValueChange={setAcceptsHome}
                trackColor={{ false: COLORS.border, true: COLORS.primary }}
                thumbColor={COLORS.white}
              />
            </View>

            <View style={styles.divider} />

            <View style={styles.toggleRow}>
              <View style={styles.toggleMeta}>
                <Text style={styles.toggleLabel}>Nhận khách Tại phòng</Text>
                <Text style={styles.toggleSub}>
                  Khách hàng đến phòng trị liệu của bạn
                </Text>
              </View>
              <Switch
                value={acceptsClinic}
                onValueChange={setAcceptsClinic}
                trackColor={{ false: COLORS.border, true: COLORS.primary }}
                thumbColor={COLORS.white}
              />
            </View>
          </View>

          {/* Base Location & Clinic Address */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Vị trí gốc & Địa chỉ phòng khám</Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Khu vực / tọa độ xuất phát</Text>
              <Pressable
                onPress={() => setLocationPickerOpen(true)}
                style={styles.locationPickerBtn}
              >
                <Ionicons
                  name="location-outline"
                  size={18}
                  color={COLORS.primary}
                />
                <Text
                  style={[
                    styles.locationPickerText,
                    baseLat == null && styles.locationPlaceholder,
                  ]}
                  numberOfLines={2}
                >
                  {baseLat != null && baseLng != null
                    ? baseAddress || district || `${baseLat.toFixed(4)}, ${baseLng.toFixed(4)}`
                    : 'Chọn quận/huyện hoặc vị trí GPS gốc'}
                </Text>
                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color={COLORS.textMuted}
                />
              </Pressable>
              {acceptsHome && (baseLat == null || baseLng == null) && (
                <Text style={styles.warningHint}>
                  Bạn đang bật nhận khách Tại nhà nhưng chưa chọn tọa độ gốc — hồ sơ sẽ chưa hiển thị ở tìm kiếm Tại nhà.
                </Text>
              )}
            </View>

            {acceptsClinic && (
              <>
                <View style={styles.fieldGroup}>
                  <View style={styles.labelRow}>
                    <Text style={styles.label}>Quận / huyện phòng khám</Text>
                    {!!district.trim() && clinicDistrict !== district && (
                      <Pressable
                        onPress={() => {
                          setSuccessMsg(null);
                          setClinicDistrict(district);
                        }}
                        style={styles.syncDistrictBtn}
                      >
                        <Text style={styles.syncDistrictText}>
                          Giống khu vực xuất phát
                        </Text>
                      </Pressable>
                    )}
                  </View>
                  <View style={styles.chipWrap}>
                    {DA_NANG_DISTRICTS.map((loc) => {
                      const active = clinicDistrict === loc.district;
                      return (
                        <Pressable
                          key={loc.district}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => {
                            setSuccessMsg(null);
                            setClinicDistrict(
                              active ? '' : (loc.district ?? '')
                            );
                          }}
                          style={[
                            styles.districtChip,
                            active && styles.districtChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.districtChipText,
                              active && styles.districtChipTextActive,
                            ]}
                          >
                            {(loc.district ?? loc.label).replace(', Đà Nẵng', '')}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  {!clinicDistrict.trim() && (
                    <Text style={styles.warningHint}>
                      Chọn quận/huyện phòng khám để khách dễ tìm thấy bạn khi lọc dịch vụ Tại phòng.
                    </Text>
                  )}
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Địa chỉ phòng khám công khai</Text>
                  <TextInput
                    style={styles.input}
                    value={clinicAddress}
                    onChangeText={setClinicAddress}
                    placeholder="VD: 112 Nguyễn Văn Linh, Hải Châu, Đà Nẵng"
                    placeholderTextColor={COLORS.textPlaceholder}
                    maxLength={300}
                  />
                </View>
              </>
            )}
          </View>

          {/* Home Radius & Buffer */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Bán kính & Thời gian đệm</Text>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Bán kính phục vụ tối đa (km)</Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                value={maxRadiusKm}
                onChangeText={(v) => setMaxRadiusKm(v.replace(/[^0-9]/g, ''))}
                placeholder="Nhập số km (1 – 50)"
                placeholderTextColor={COLORS.textPlaceholder}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Số km miễn phí di chuyển đầu tiên</Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                value={freeTravelRadiusKm}
                onChangeText={(v) =>
                  setFreeTravelRadiusKm(v.replace(/[^0-9]/g, ''))
                }
                placeholder="Nhập số km miễn phí (VD: 3)"
                placeholderTextColor={COLORS.textPlaceholder}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Phí km vượt (VNĐ / km)</Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                value={extraKmFeeVnd}
                onChangeText={(v) => setExtraKmFeeVnd(formatMoneyInput(v))}
                placeholder="Nhập phí (VD: 15.000, 0 nếu miễn phí)"
                placeholderTextColor={COLORS.textPlaceholder}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>
                Thời gian đệm giữa các ca (phút)
              </Text>
              <TextInput
                style={styles.input}
                keyboardType="number-pad"
                value={bufferMinutes}
                onChangeText={(v) => setBufferMinutes(v.replace(/[^0-9]/g, ''))}
                placeholder="Nhập số phút (0 – 120)"
                placeholderTextColor={COLORS.textPlaceholder}
              />
            </View>
          </View>

          {/* Weekly Schedule */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.cardTitle}>Khung giờ làm việc theo thứ</Text>
              <Text style={styles.cardMetaText}>
                {weeklySlots.filter((s) => s.enabled).length}/7 ngày mở
              </Text>
            </View>
            {weeklySlots.map((slot, idx) => {
              const isExpanded = slot.enabled && expandedDay === slot.dayOfWeek;
              const modeLabel = SERVICE_MODE_LABELS[slot.serviceMode];
              return (
                <View
                  key={slot.dayOfWeek}
                  style={[styles.dayBlock, idx > 0 && styles.dayDivider]}
                >
                  <View style={styles.dayHeader}>
                    <Pressable
                      onPress={() => {
                        if (!slot.enabled) return;
                        setExpandedDay(isExpanded ? null : slot.dayOfWeek);
                      }}
                      style={styles.daySummaryBtn}
                    >
                      <View style={styles.dayTextCol}>
                        <Text style={styles.dayTitle}>
                          {DAY_LABELS[slot.dayOfWeek]}
                        </Text>
                        <Text
                          style={[
                            styles.daySummary,
                            !slot.enabled && styles.daySummaryOff,
                          ]}
                        >
                          {slot.enabled
                            ? `${slot.startTime} – ${slot.endTime} · ${modeLabel}`
                            : 'Nghỉ'}
                        </Text>
                      </View>
                      {slot.enabled && (
                        <Ionicons
                          name={isExpanded ? 'chevron-up' : 'chevron-down'}
                          size={16}
                          color={COLORS.textMuted}
                        />
                      )}
                    </Pressable>
                    <Switch
                      value={slot.enabled}
                      onValueChange={(val) => {
                        updateSlot(slot.dayOfWeek, { enabled: val });
                        if (val) {
                          setExpandedDay(slot.dayOfWeek);
                        } else if (expandedDay === slot.dayOfWeek) {
                          setExpandedDay(null);
                        }
                      }}
                      trackColor={{ false: COLORS.border, true: COLORS.primary }}
                      thumbColor={COLORS.white}
                    />
                  </View>

                  {isExpanded && (
                    <View style={styles.dayEditor}>
                      <View style={styles.timeRow}>
                        <View style={styles.timeCol}>
                          <Text style={styles.timeLabel}>Bắt đầu</Text>
                          <TextInput
                            style={styles.timeInput}
                            keyboardType="numbers-and-punctuation"
                            value={slot.startTime}
                            onChangeText={(v) =>
                              updateSlot(slot.dayOfWeek, {
                                startTime: formatTimeInput(v),
                              })
                            }
                            placeholder="08:00"
                            maxLength={5}
                          />
                        </View>
                        <Text style={styles.timeDash}>→</Text>
                        <View style={styles.timeCol}>
                          <Text style={styles.timeLabel}>Kết thúc</Text>
                          <TextInput
                            style={styles.timeInput}
                            keyboardType="numbers-and-punctuation"
                            value={slot.endTime}
                            onChangeText={(v) =>
                              updateSlot(slot.dayOfWeek, {
                                endTime: formatTimeInput(v),
                              })
                            }
                            placeholder="17:30"
                            maxLength={5}
                          />
                        </View>
                      </View>

                      <View style={styles.presetRow}>
                        {TIME_PRESETS.map((preset) => {
                          const active =
                            slot.startTime === preset.startTime &&
                            slot.endTime === preset.endTime;
                          return (
                            <Pressable
                              key={preset.label}
                              onPress={() =>
                                updateSlot(slot.dayOfWeek, {
                                  startTime: preset.startTime,
                                  endTime: preset.endTime,
                                })
                              }
                              style={[
                                styles.presetBtn,
                                active && styles.presetBtnActive,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.presetText,
                                  active && styles.presetTextActive,
                                ]}
                              >
                                {preset.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      <View style={styles.modeTrack}>
                        {SERVICE_MODE_OPTIONS.map((m) => {
                          const active = slot.serviceMode === m.key;
                          return (
                            <Pressable
                              key={m.key}
                              onPress={() =>
                                updateSlot(slot.dayOfWeek, { serviceMode: m.key })
                              }
                              style={[
                                styles.modeThumb,
                                active && styles.modeThumbActive,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.modeText,
                                  active && styles.modeTextActive,
                                ]}
                              >
                                {m.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      <Pressable
                        onPress={() => applySlotToEnabledDays(slot)}
                        style={styles.copyAllBtn}
                      >
                        <Ionicons
                          name="copy-outline"
                          size={14}
                          color={COLORS.primaryDark}
                        />
                        <Text style={styles.copyAllText}>
                          Áp dụng cho tất cả ngày đang bật
                        </Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}

      {!loading && hydrated && (
        <View style={styles.bottomBar}>
          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={({ pressed }) => [
              styles.primaryBtn,
              saving && styles.btnDisabled,
              pressed && !saving && styles.btnPressed,
            ]}
          >
            {saving ? (
              <ActivityIndicator color={COLORS.white} />
            ) : (
              <>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={18}
                  color={COLORS.white}
                />
                <Text style={styles.primaryBtnText}>Lưu cấu hình lịch</Text>
              </>
            )}
          </Pressable>
        </View>
      )}
      <AddressPickerModal
        visible={locationPickerOpen}
        title="Chọn vị trí xuất phát / khu vực gốc"
        currentLocation={
          baseLat != null && baseLng != null
            ? ({
                label: baseAddress || district || 'Vị trí đã chọn',
                district: district || null,
                lat: baseLat,
                lng: baseLng,
                source: baseSource,
              } satisfies SelectedLocation)
            : null
        }
        onSelect={(loc) => {
          setSuccessMsg(null);
          setBaseLat(loc.lat);
          setBaseLng(loc.lng);
          setBaseAddress(loc.label);
          setBaseSource(loc.source);
          setDistrict(loc.district ?? '');
          if (!clinicDistrict.trim() && loc.district) {
            setClinicDistrict(loc.district);
          }
        }}
        onClose={() => setLocationPickerOpen(false)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'web' ? 16 : Platform.OS === 'ios' ? 56 : 40,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceTrack,
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSpacer: {
    width: 44,
    height: 44,
  },
  topTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  loadingText: {
    fontSize: 14,
    color: COLORS.textMuted,
  },
  errorStateTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 4,
  },
  errorStateText: {
    fontSize: 13.5,
    color: COLORS.textMuted,
    textAlign: 'center',
    paddingHorizontal: SPACING.xl,
  },
  retryBtn: {
    marginTop: SPACING.sm,
    paddingHorizontal: SPACING.xl,
    height: 44,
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
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  successBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.success,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.danger,
  },
  card: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  cardMetaText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.md,
  },
  toggleMeta: {
    flex: 1,
    gap: 2,
  },
  toggleLabel: {
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  toggleSub: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.surfaceTrack,
  },
  fieldGroup: {
    gap: 8,
  },
  label: {
    ...TYPOGRAPHY.label,
  },
  input: {
    height: 46,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  dayBlock: {
    gap: 10,
  },
  dayDivider: {
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
    paddingTop: SPACING.sm,
  },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  daySummaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
    paddingRight: 4,
  },
  dayTextCol: {
    gap: 2,
  },
  dayTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  daySummary: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.primaryDark,
  },
  daySummaryOff: {
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  dayEditor: {
    gap: 10,
    paddingTop: 4,
    paddingBottom: 4,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.sm,
  },
  timeCol: {
    flex: 1,
    gap: 4,
  },
  timeLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  timeInput: {
    height: 42,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  timeDash: {
    paddingBottom: 10,
    fontSize: 14,
    color: COLORS.textMuted,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
  },
  presetBtn: {
    minHeight: 44,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: 'transparent',
    justifyContent: 'center',
  },
  presetBtnActive: {
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
  },
  presetText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  presetTextActive: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  copyAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.primarySoft,
  },
  copyAllText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.primaryDark,
  },
  modeTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.sm,
    padding: 3,
    gap: 3,
  },
  modeThumb: {
    flex: 1,
    minHeight: 44,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modeThumbActive: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modeText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  modeTextActive: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  bottomBar: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: Platform.OS === 'ios' ? 28 : SPACING.lg,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
  },
  primaryBtn: {
    height: 52,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  btnDisabled: {
    opacity: 0.65,
  },
  btnPressed: {
    opacity: 0.9,
  },
  locationPickerBtn: {
    minHeight: 46,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  locationPickerText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  locationPlaceholder: {
    color: COLORS.textPlaceholder,
    fontWeight: '500',
  },
  warningHint: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.danger,
    fontWeight: '500',
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  districtChip: {
    minHeight: 44,
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    justifyContent: 'center',
  },
  districtChipActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  districtChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  districtChipTextActive: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  primaryBtnText: {
    fontSize: 15.5,
    fontWeight: '700',
    color: COLORS.white,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  syncDistrictBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  syncDistrictText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
});

