import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CARE_GOALS,
  POPULAR_DISTRICTS,
  VN_PHONE_REGEX,
  normalizeViText,
} from '../constants/profileOptions';
import {
  ApiError,
  completeUserProfile,
  getUserProfile,
  type AuthUser,
  type UserProfileData,
} from '../services/authApi';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

type GenderType = 'MALE' | 'FEMALE' | 'OTHER';
type ServiceMode = 'HOME' | 'CLINIC' | 'BOTH';

interface ProfileScreenProps {
  authUser: AuthUser;
  onBack?: () => void;
  onLogout: () => void;
}

const VERIFICATION_BADGE: Record<
  'PENDING' | 'APPROVED' | 'REJECTED',
  { label: string; bg: string; border: string; text: string }
> = {
  PENDING: {
    label: 'Hồ sơ đang chờ Admin thẩm định',
    bg: '#FFFBEB',
    border: '#FDE68A',
    text: '#B45309',
  },
  APPROVED: {
    label: 'Chuyên gia đã xác thực',
    bg: COLORS.successSoft,
    border: COLORS.successBorder,
    text: COLORS.success,
  },
  REJECTED: {
    label: 'Hồ sơ cần bổ sung thông tin',
    bg: '#FEF2F2',
    border: '#FECACA',
    text: COLORS.danger,
  },
};

export function ProfileScreen({
  authUser,
  onBack,
  onLogout,
}: ProfileScreenProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState<UserProfileData | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<GenderType>('MALE');
  const [district, setDistrict] = useState('');
  const [showDistrictSuggestions, setShowDistrictSuggestions] = useState(false);
  const [selectedGoals, setSelectedGoals] = useState<string[]>([]);
  const [hasOtherGoal, setHasOtherGoal] = useState(false);
  const [customGoal, setCustomGoal] = useState('');

  // Expert editable fields
  const [yearsOfExperience, setYearsOfExperience] = useState('0');
  const [serviceMode, setServiceMode] = useState<ServiceMode>('BOTH');
  const [bio, setBio] = useState('');

  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const hydrateForm = useCallback((data: UserProfileData) => {
    setProfile(data);
    setFullName(data.fullName ?? '');
    setPhone(data.phone ?? '');
    setGender(data.gender ?? 'MALE');
    setDistrict(data.district ?? '');

    const goals = Array.isArray(data.careGoals) ? data.careGoals : [];
    const preset = goals.filter((g) => CARE_GOALS.includes(g));
    const extra = goals.filter((g) => !CARE_GOALS.includes(g));
    setSelectedGoals(preset);
    if (extra.length > 0) {
      setHasOtherGoal(true);
      setCustomGoal(extra.join(', '));
    } else {
      setHasOtherGoal(false);
      setCustomGoal('');
    }

    if (data.expertProfile) {
      setYearsOfExperience(String(data.expertProfile.yearsOfExperience ?? 0));
      setServiceMode(data.expertProfile.serviceMode);
      setBio(data.expertProfile.bio ?? '');
    }
  }, []);

  const fetchProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getUserProfile(authUser.accessToken);
      hydrateForm(data);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải thông tin hồ sơ từ máy chủ.'
      );
    } finally {
      setLoading(false);
    }
  }, [authUser.accessToken, hydrateForm]);

  useEffect(() => {
    void fetchProfile();
  }, [fetchProfile]);

  const districtSuggestions = (() => {
    const query = normalizeViText(district);
    if (!query) return POPULAR_DISTRICTS.slice(0, 7);
    return POPULAR_DISTRICTS.filter((item) =>
      normalizeViText(item).includes(query)
    ).slice(0, 6);
  })();

  const toggleGoal = (goal: string) => {
    setSelectedGoals((prev) =>
      prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]
    );
  };

  const handleSave = async () => {
    setError(null);
    setSuccessMsg(null);

    if (fullName.trim().length < 2) {
      setError('Vui lòng nhập họ và tên đầy đủ.');
      return;
    }
    const normalizedPhone = phone.replace(/\s+/g, '');
    if (!VN_PHONE_REGEX.test(normalizedPhone)) {
      setError('Vui lòng nhập số điện thoại Việt Nam hợp lệ (VD: 0912345678).');
      return;
    }

    const role = profile?.role ?? authUser.role;
    if (role === 'CLIENT' && district.trim().length < 2) {
      setError('Vui lòng chọn hoặc nhập quận / huyện sinh sống.');
      return;
    }

    if (role === 'EXPERT' && !profile?.expertProfile) {
      setError('Chưa có hồ sơ chuyên gia để cập nhật.');
      return;
    }

    setSaving(true);
    try {
      const mergedGoals = [
        ...selectedGoals,
        ...(hasOtherGoal && customGoal.trim() ? [customGoal.trim()] : []),
      ];

      const updated = await completeUserProfile(
        {
          fullName: fullName.trim(),
          phone: normalizedPhone,
          gender,
          ...(role === 'CLIENT'
            ? {
                district: district.trim(),
                careGoals: mergedGoals,
              }
            : {}),
          ...(role === 'EXPERT' && profile?.expertProfile
            ? {
                expertProfile: {
                  specialtyTier: profile.expertProfile.specialtyTier,
                  yearsOfExperience: Math.max(
                    0,
                    Number.parseInt(yearsOfExperience, 10) || 0
                  ),
                  serviceMode,
                  idCardNumber: profile.expertProfile.idCardNumber,
                  idCardFrontKey: profile.expertProfile.idCardFrontKey,
                  idCardBackKey: profile.expertProfile.idCardBackKey,
                  bio: bio.trim() || undefined,
                  credentials:
                    profile.expertProfile.credentials.length > 0
                      ? profile.expertProfile.credentials.map((c) => ({
                          title: c.title,
                          fileKey: c.fileKey,
                        }))
                      : [{ title: 'Hồ sơ chuyên môn' }],
                },
              }
            : {}),
        },
        authUser.accessToken
      );

      hydrateForm(updated);
      setSuccessMsg('Đã lưu hồ sơ vào hệ thống thành công.');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể lưu hồ sơ lúc này. Vui lòng thử lại.'
      );
    } finally {
      setSaving(false);
    }
  };

  const displayName = fullName.trim() || authUser.email.split('@')[0] || 'User';
  const initials = displayName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const isExpert = (profile?.role ?? authUser.role) === 'EXPERT';
  const badge = profile?.expertProfile
    ? VERIFICATION_BADGE[profile.expertProfile.verificationStatus]
    : null;

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Top Bar */}
      <View style={styles.topBar}>
        {onBack ? (
          <TouchableOpacity
            onPress={onBack}
            style={styles.iconBtn}
            accessibilityLabel="Quay lại"
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.textPrimary} />
          </TouchableOpacity>
        ) : (
          <View style={styles.iconSpacer} />
        )}

        <Text style={styles.topTitle}>Hồ sơ cá nhân</Text>

        <TouchableOpacity
          onPress={onLogout}
          style={styles.logoutPill}
          accessibilityLabel="Đăng xuất"
        >
          <Ionicons name="log-out-outline" size={16} color={COLORS.danger} />
          <Text style={styles.logoutText}>Thoát</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Đang tải hồ sơ...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Identity Card */}
          <View style={styles.profileCard}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>{initials || 'PG'}</Text>
            </View>
            <View style={styles.profileMeta}>
              <Text style={styles.profileName} numberOfLines={1}>
                {displayName}
              </Text>
              <Text style={styles.profileEmail} numberOfLines={1}>
                {authUser.email}
              </Text>
              <View style={styles.roleBadge}>
                <Text style={styles.roleBadgeText}>
                  {isExpert ? 'Chuyên gia phục hồi' : 'Khách hàng'}
                </Text>
              </View>
            </View>
          </View>

          {badge && (
            <View
              style={[
                styles.statusBanner,
                { backgroundColor: badge.bg, borderColor: badge.border },
              ]}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={16}
                color={badge.text}
              />
              <Text style={[styles.statusBannerText, { color: badge.text }]}>
                {badge.label}
              </Text>
            </View>
          )}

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

          {/* Form Fields */}
          <View style={styles.formSection}>
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Họ và tên</Text>
              <TextInput
                style={[
                  styles.input,
                  focusedField === 'NAME' && styles.inputFocused,
                ]}
                placeholder="Nguyễn Văn An"
                placeholderTextColor={COLORS.textPlaceholder}
                value={fullName}
                onFocus={() => setFocusedField('NAME')}
                onBlur={() => setFocusedField(null)}
                onChangeText={setFullName}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Số điện thoại liên hệ</Text>
              <TextInput
                style={[
                  styles.input,
                  focusedField === 'PHONE' && styles.inputFocused,
                ]}
                placeholder="0912 345 678"
                placeholderTextColor={COLORS.textPlaceholder}
                keyboardType="phone-pad"
                value={phone}
                onFocus={() => setFocusedField('PHONE')}
                onBlur={() => setFocusedField(null)}
                onChangeText={setPhone}
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Giới tính</Text>
              <View style={styles.segmentTrack}>
                {(
                  [
                    { key: 'MALE', label: 'Nam' },
                    { key: 'FEMALE', label: 'Nữ' },
                    { key: 'OTHER', label: 'Khác' },
                  ] as const
                ).map((item) => {
                  const active = gender === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => setGender(item.key)}
                      style={[
                        styles.segmentThumb,
                        active && styles.segmentThumbActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          active && styles.segmentTextActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {!isExpert ? (
              <>
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Quận / Huyện sinh sống</Text>
                  <View
                    style={[
                      styles.inputWrap,
                      focusedField === 'DISTRICT' && styles.inputFocused,
                    ]}
                  >
                    <Ionicons
                      name="location-outline"
                      size={17}
                      color={COLORS.textMuted}
                      style={{ marginRight: 8 }}
                    />
                    <TextInput
                      style={styles.innerInput}
                      placeholder="Tìm quận/huyện, thành phố (VD: Hải Châu, Đà Nẵng)"
                      placeholderTextColor={COLORS.textPlaceholder}
                      value={district}
                      onFocus={() => {
                        setFocusedField('DISTRICT');
                        setShowDistrictSuggestions(true);
                      }}
                      onBlur={() => {
                        setFocusedField(null);
                        setTimeout(
                          () => setShowDistrictSuggestions(false),
                          150
                        );
                      }}
                      onChangeText={(text) => {
                        setDistrict(text);
                        setShowDistrictSuggestions(true);
                      }}
                    />
                    {district.length > 0 && (
                      <TouchableOpacity
                        onPress={() => {
                          setDistrict('');
                          setShowDistrictSuggestions(true);
                        }}
                      >
                        <Ionicons
                          name="close-circle"
                          size={17}
                          color={COLORS.textPlaceholder}
                        />
                      </TouchableOpacity>
                    )}
                  </View>

                  {showDistrictSuggestions && districtSuggestions.length > 0 && (
                    <View style={styles.suggestionBox}>
                      {districtSuggestions.map((item, idx) => (
                        <Pressable
                          key={item}
                          onPress={() => {
                            setDistrict(item);
                            setShowDistrictSuggestions(false);
                          }}
                          style={[
                            styles.suggestionItem,
                            idx > 0 && styles.suggestionDivider,
                          ]}
                        >
                          <Ionicons
                            name="navigate-outline"
                            size={14}
                            color={COLORS.primary}
                          />
                          <Text style={styles.suggestionText}>{item}</Text>
                        </Pressable>
                      ))}
                    </View>
                  )}
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Nhu cầu chăm sóc</Text>
                  <View style={styles.goalsWrap}>
                    {CARE_GOALS.map((goal) => {
                      const active = selectedGoals.includes(goal);
                      return (
                        <Pressable
                          key={goal}
                          onPress={() => toggleGoal(goal)}
                          style={[
                            styles.goalChip,
                            active && styles.goalChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.goalChipText,
                              active && styles.goalChipTextActive,
                            ]}
                          >
                            {goal}
                          </Text>
                        </Pressable>
                      );
                    })}
                    <Pressable
                      onPress={() => setHasOtherGoal((prev) => !prev)}
                      style={[
                        styles.goalChip,
                        hasOtherGoal && styles.goalChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.goalChipText,
                          hasOtherGoal && styles.goalChipTextActive,
                        ]}
                      >
                        + Khác
                      </Text>
                    </Pressable>
                  </View>

                  {hasOtherGoal && (
                    <TextInput
                      style={[
                        styles.input,
                        focusedField === 'OTHER_GOAL' && styles.inputFocused,
                        { marginTop: 6 },
                      ]}
                      placeholder="Nhập nhu cầu khác..."
                      placeholderTextColor={COLORS.textPlaceholder}
                      value={customGoal}
                      onFocus={() => setFocusedField('OTHER_GOAL')}
                      onBlur={() => setFocusedField(null)}
                      onChangeText={setCustomGoal}
                    />
                  )}
                </View>
              </>
            ) : (
              profile?.expertProfile && (
                <>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Lĩnh vực chuyên môn</Text>
                    <View style={styles.readOnlyBox}>
                      <Text style={styles.readOnlyText}>
                        {profile.expertProfile.specialtyTier === 'PHYSIOTHERAPY'
                          ? 'Vật lý trị liệu & Nắn chỉnh'
                          : 'Giãn cơ & Phục hồi thể thao'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Hình thức nhận ca</Text>
                    <View style={styles.segmentTrack}>
                      {(
                        [
                          { key: 'HOME', label: 'Tại nhà' },
                          { key: 'CLINIC', label: 'Tại phòng' },
                          { key: 'BOTH', label: 'Cả hai' },
                        ] as const
                      ).map((mode) => {
                        const active = serviceMode === mode.key;
                        return (
                          <Pressable
                            key={mode.key}
                            onPress={() => setServiceMode(mode.key)}
                            style={[
                              styles.segmentThumb,
                              active && styles.segmentThumbActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.segmentText,
                                active && styles.segmentTextActive,
                              ]}
                            >
                              {mode.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Số năm kinh nghiệm</Text>
                    <TextInput
                      style={[
                        styles.input,
                        focusedField === 'EXP' && styles.inputFocused,
                      ]}
                      keyboardType="number-pad"
                      value={yearsOfExperience}
                      onFocus={() => setFocusedField('EXP')}
                      onBlur={() => setFocusedField(null)}
                      onChangeText={setYearsOfExperience}
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Giới thiệu ngắn</Text>
                    <TextInput
                      style={[
                        styles.input,
                        styles.textArea,
                        focusedField === 'BIO' && styles.inputFocused,
                      ]}
                      multiline
                      placeholder="Kinh nghiệm phục hồi chấn thương, chuyên môn..."
                      placeholderTextColor={COLORS.textPlaceholder}
                      value={bio}
                      onFocus={() => setFocusedField('BIO')}
                      onBlur={() => setFocusedField(null)}
                      onChangeText={setBio}
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>
                      Bằng cấp / Chứng chỉ đã nộp ({profile.expertProfile.credentials.length})
                    </Text>
                    {profile.expertProfile.credentials.map((cred) => (
                      <View key={cred.id} style={styles.certRow}>
                        <Ionicons
                          name="document-text-outline"
                          size={16}
                          color={COLORS.primary}
                        />
                        <Text style={styles.certTitle} numberOfLines={1}>
                          {cred.title}
                        </Text>
                      </View>
                    ))}
                  </View>
                </>
              )
            )}
          </View>
        </ScrollView>
      )}

      {!loading && (
        <View style={styles.bottomBar}>
          <Pressable
            onPress={handleSave}
            disabled={saving}
            style={({ pressed }) => [
              styles.primaryBtn,
              saving && styles.primaryBtnDisabled,
              pressed && !saving && styles.primaryBtnPressed,
            ]}
          >
            {saving ? (
              <ActivityIndicator color={COLORS.surface} />
            ) : (
              <>
                <Ionicons
                  name="save-outline"
                  size={18}
                  color={COLORS.surface}
                />
                <Text style={styles.primaryBtnText}>Lưu hồ sơ</Text>
              </>
            )}
          </Pressable>
        </View>
      )}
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
    paddingTop: Platform.OS === 'ios' ? 56 : 40,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceTrack,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSpacer: {
    width: 38,
    height: 38,
  },
  topTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  logoutPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADII.full,
    backgroundColor: '#FEF2F2',
  },
  logoutText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.danger,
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
  scrollContent: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.lg,
    borderRadius: RADII.lg,
    backgroundColor: COLORS.surfaceSubtle,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  avatarCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.surface,
  },
  profileMeta: {
    flex: 1,
    gap: 3,
  },
  profileName: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  profileEmail: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    marginTop: 2,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.full,
    backgroundColor: COLORS.primarySoft,
  },
  roleBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
  statusBannerText: {
    fontSize: 13,
    fontWeight: '600',
    flex: 1,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.md,
    backgroundColor: COLORS.successSoft,
    borderWidth: 1,
    borderColor: COLORS.successBorder,
  },
  successBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.success,
    flex: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
    borderRadius: RADII.md,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.danger,
    flex: 1,
  },
  formSection: {
    gap: SPACING.md + 2,
    marginTop: 4,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    ...TYPOGRAPHY.label,
  },
  input: {
    height: 50,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md + 2,
    fontSize: 15,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  inputWrap: {
    height: 50,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md + 2,
    flexDirection: 'row',
    alignItems: 'center',
  },
  innerInput: {
    flex: 1,
    fontSize: 15,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  inputFocused: {
    borderColor: COLORS.primary,
    borderWidth: 1.5,
  },
  textArea: {
    height: 92,
    paddingTop: SPACING.md,
    textAlignVertical: 'top',
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.md,
    padding: 4,
    gap: 4,
  },
  segmentThumb: {
    flex: 1,
    height: 40,
    borderRadius: RADII.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentThumbActive: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  segmentText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  segmentTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  suggestionBox: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    marginTop: 4,
    overflow: 'hidden',
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: 11,
  },
  suggestionDivider: {
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
  },
  suggestionText: {
    fontSize: 14,
    color: COLORS.textPrimary,
    fontWeight: '500',
  },
  goalsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  goalChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 9,
    borderRadius: RADII.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceSubtle,
  },
  goalChipActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  goalChipText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  goalChipTextActive: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  readOnlyBox: {
    height: 48,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: SPACING.md + 2,
    justifyContent: 'center',
  },
  readOnlyText: {
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  certRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.surfaceMuted,
  },
  certTitle: {
    flex: 1,
    fontSize: 13.5,
    color: COLORS.textSecondary,
    fontWeight: '500',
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
  primaryBtnDisabled: {
    opacity: 0.65,
  },
  primaryBtnPressed: {
    opacity: 0.9,
  },
  primaryBtnText: {
    fontSize: 15.5,
    fontWeight: '700',
    color: COLORS.surface,
  },
});
