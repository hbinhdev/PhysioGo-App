import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import {
  CARE_GOALS,
  POPULAR_DISTRICTS,
  VN_PHONE_REGEX,
  normalizeViText,
} from '../constants/profileOptions';
import {
  ApiError,
  changePassword,
  completeUserProfile,
  getUserProfile,
  uploadDocumentFile,
  type AuthUser,
  type PickedUploadFile,
  type UserProfileData,
} from '../services/authApi';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

type GenderType = 'MALE' | 'FEMALE' | 'OTHER';
type ServiceMode = 'HOME' | 'CLINIC' | 'BOTH';

interface ProfileScreenProps {
  authUser: AuthUser;
  onBack?: () => void;
  onOpenAvailability?: () => void;
  onOpenServices?: () => void;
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
    bg: COLORS.primarySoft,
    border: COLORS.primaryBorder,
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
  onOpenAvailability,
  onOpenServices,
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

  // Avatar
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<PickedUploadFile | null>(null);

  // Expert editable fields
  const [yearsOfExperience, setYearsOfExperience] = useState('0');
  const [serviceMode, setServiceMode] = useState<ServiceMode>('BOTH');
  const [bio, setBio] = useState('');
  const [idFrontFile, setIdFrontFile] = useState<PickedUploadFile | null>(null);
  const [idBackFile, setIdBackFile] = useState<PickedUploadFile | null>(null);
  const [editableCreds, setEditableCreds] = useState<
    Array<{
      id?: string;
      title: string;
      fileKey?: string;
      fileUrl?: string | null;
      file?: PickedUploadFile;
    }>
  >([]);

  // Change password section
  const [showPasswordCard, setShowPasswordCard] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const hydrateForm = useCallback((data: UserProfileData) => {
    setProfile(data);
    setFullName(data.fullName ?? '');
    setPhone(data.phone ?? '');
    setGender(data.gender ?? 'MALE');
    setAvatarUrl(data.avatarUrl ?? null);
    setAvatarFile(null);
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
      setIdFrontFile(null);
      setIdBackFile(null);
      setEditableCreds(
        data.expertProfile.credentials.map((c) => ({
          id: c.id,
          title: c.title,
          fileKey: c.fileKey,
          fileUrl: c.fileUrl,
        }))
      );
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

  const pickImageFile = async (
    fallbackPrefix: string
  ): Promise<PickedUploadFile | null> => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('Vui lòng cấp quyền truy cập thư viện ảnh.');
      return null;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: fallbackPrefix === 'avatar',
      aspect: fallbackPrefix === 'avatar' ? [1, 1] : undefined,
      quality: 0.85,
    });
    if (result.canceled || !result.assets?.[0]) return null;
    const asset = result.assets[0];
    const mimeType: 'image/jpeg' | 'image/png' =
      asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
    return {
      uri: asset.uri,
      name:
        asset.fileName ||
        `${fallbackPrefix}.${mimeType === 'image/png' ? 'png' : 'jpg'}`,
      mimeType,
      size: asset.fileSize ?? 250_000,
    };
  };

  const handlePickAvatar = async () => {
    const picked = await pickImageFile('avatar');
    if (picked) {
      setAvatarFile(picked);
      setAvatarUrl(picked.uri);
    }
  };

  const handlePickCccd = async (side: 'front' | 'back') => {
    const picked = await pickImageFile(`cccd_${side}`);
    if (!picked) return;
    if (side === 'front') setIdFrontFile(picked);
    else setIdBackFile(picked);
  };

  const handleAddCredential = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['application/pdf', 'image/jpeg', 'image/png'],
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const mimeType: 'image/jpeg' | 'image/png' | 'application/pdf' =
        asset.mimeType === 'application/pdf'
          ? 'application/pdf'
          : asset.mimeType === 'image/png'
            ? 'image/png'
            : 'image/jpeg';
      const picked: PickedUploadFile = {
        uri: asset.uri,
        name: asset.name || `credential_${editableCreds.length + 1}.pdf`,
        mimeType,
        size: asset.size ?? 300_000,
      };
      setEditableCreds((prev) => [
        ...prev,
        { title: picked.name, file: picked },
      ]);
    } catch {
      setError('Không thể mở trình chọn tệp bằng cấp.');
    }
  };

  const handleChangePassword = async () => {
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError('Vui lòng nhập mật khẩu hiện tại.');
      return;
    }
    if (newPassword.length < 12) {
      setPasswordError('Mật khẩu mới cần ít nhất 12 ký tự.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('Xác nhận mật khẩu mới chưa khớp.');
      return;
    }

    setChangingPassword(true);
    try {
      await changePassword(currentPassword, newPassword, authUser.accessToken);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess('Đã đổi mật khẩu thành công.');
    } catch (err) {
      setPasswordError(
        err instanceof ApiError
          ? err.status === 401
            ? 'Mật khẩu hiện tại không đúng.'
            : err.message
          : 'Không thể đổi mật khẩu lúc này.'
      );
    } finally {
      setChangingPassword(false);
    }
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

    if (role === 'EXPERT') {
      if (!profile?.expertProfile) {
        setError('Chưa có hồ sơ chuyên gia để cập nhật.');
        return;
      }
      if (editableCreds.length === 0) {
        setError('Cần giữ ít nhất 1 bằng cấp / chứng chỉ chuyên môn.');
        return;
      }
    }

    setSaving(true);
    try {
      const mergedGoals = [
        ...selectedGoals,
        ...(hasOtherGoal && customGoal.trim() ? [customGoal.trim()] : []),
      ];

      let nextAvatarUrl = avatarUrl ?? undefined;
      if (avatarFile) {
        nextAvatarUrl = await uploadDocumentFile(
          'avatar',
          avatarFile,
          authUser.accessToken
        );
      }

      let expertPayload:
        | {
            specialtyTier: 'STRETCHING' | 'PHYSIOTHERAPY';
            yearsOfExperience: number;
            serviceMode: ServiceMode;
            idCardNumber: string;
            idCardFrontKey: string;
            idCardBackKey: string;
            bio?: string;
            credentials: Array<{ title: string; fileKey?: string }>;
          }
        | undefined;

      if (role === 'EXPERT' && profile?.expertProfile) {
        const [idCardFrontKey, idCardBackKey, ...credKeys] = await Promise.all([
          idFrontFile
            ? uploadDocumentFile(
                'id_card_front',
                idFrontFile,
                authUser.accessToken
              )
            : Promise.resolve(profile.expertProfile.idCardFrontKey),
          idBackFile
            ? uploadDocumentFile(
                'id_card_back',
                idBackFile,
                authUser.accessToken
              )
            : Promise.resolve(profile.expertProfile.idCardBackKey),
          ...editableCreds.map((c) =>
            c.file
              ? uploadDocumentFile('credential', c.file, authUser.accessToken)
              : Promise.resolve(c.fileKey)
          ),
        ]);

        expertPayload = {
          specialtyTier: profile.expertProfile.specialtyTier,
          yearsOfExperience: Math.max(
            0,
            Number.parseInt(yearsOfExperience, 10) || 0
          ),
          serviceMode,
          idCardNumber: profile.expertProfile.idCardNumber,
          idCardFrontKey,
          idCardBackKey,
          bio: bio.trim() || undefined,
          credentials: editableCreds.map((c, idx) => ({
            title: c.title,
            fileKey: credKeys[idx],
          })),
        };
      }

      const updated = await completeUserProfile(
        {
          fullName: fullName.trim(),
          phone: normalizedPhone,
          gender,
          ...(nextAvatarUrl ? { avatarUrl: nextAvatarUrl } : {}),
          ...(role === 'CLIENT'
            ? {
                district: district.trim(),
                careGoals: mergedGoals,
              }
            : {}),
          ...(expertPayload ? { expertProfile: expertPayload } : {}),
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
  const hasKycChanges = (() => {
    const ep = profile?.expertProfile;
    if (!ep || ep.verificationStatus !== 'APPROVED') return false;
    if (idFrontFile || idBackFile) return true;
    const origCreds = ep.credentials
      .map((c) => `${c.title.trim()}\0${(c.fileKey ?? '').trim()}`)
      .sort()
      .join('\n');
    const nextCreds = editableCreds
      .map(
        (c) =>
          `${c.title.trim()}\0${c.file ? '__NEW_FILE__' : (c.fileKey ?? '').trim()}`
      )
      .sort()
      .join('\n');
    return origCreds !== nextCreds;
  })();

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

        <View style={styles.iconSpacer} />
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
          {/* Clean Identity Block */}
          <View style={styles.profileCard}>
            <View style={styles.profileTopRow}>
              <TouchableOpacity
                onPress={handlePickAvatar}
                style={styles.avatarWrap}
                accessibilityLabel="Đổi ảnh đại diện"
              >
                {avatarUrl ? (
                  <Image source={{ uri: avatarUrl }} style={styles.avatarImg} />
                ) : (
                  <View style={styles.avatarCircle}>
                    <Text style={styles.avatarText}>{initials || 'PG'}</Text>
                  </View>
                )}
                <View style={styles.avatarCamBadge}>
                  <Ionicons name="camera" size={11} color={COLORS.surface} />
                </View>
              </TouchableOpacity>

              <View style={styles.profileMeta}>
                <Text style={styles.profileName} numberOfLines={1}>
                  {displayName}
                </Text>
                <Text style={styles.profileEmail} numberOfLines={1}>
                  {authUser.email}
                </Text>
                <Text style={styles.profileSubMeta}>
                  {isExpert ? 'Chuyên gia phục hồi' : 'Khách hàng'}
                  {badge ? ` · ${badge.label}` : ''}
                </Text>
              </View>
            </View>

            <View style={styles.statsStrip}>
              {isExpert ? (
                <>
                  <View style={styles.statItem}>
                    <Text style={styles.statValue}>
                      {yearsOfExperience || '0'} năm
                    </Text>
                    <Text style={styles.statLabel}>Kinh nghiệm</Text>
                  </View>
                  <View style={styles.statDivider} />
                  <View style={styles.statItem}>
                    <Text style={styles.statValue}>{editableCreds.length}</Text>
                    <Text style={styles.statLabel}>Bằng cấp</Text>
                  </View>
                  <View style={styles.statDivider} />
                  <View style={styles.statItem}>
                    <Text style={styles.statValue}>
                      {profile?.expertProfile?.verificationStatus === 'APPROVED'
                        ? 'Đã duyệt'
                        : profile?.expertProfile?.verificationStatus ===
                            'REJECTED'
                          ? 'Cần sửa'
                          : 'Chờ duyệt'}
                    </Text>
                    <Text style={styles.statLabel}>Trạng thái</Text>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.statItem}>
                    <Text style={styles.statValue} numberOfLines={1}>
                      {district.trim() ? district.split(',')[0] : 'Chưa chọn'}
                    </Text>
                    <Text style={styles.statLabel}>Khu vực</Text>
                  </View>
                  <View style={styles.statDivider} />
                  <View style={styles.statItem}>
                    <Text style={styles.statValue}>
                      {selectedGoals.length +
                        (hasOtherGoal && customGoal.trim() ? 1 : 0)}{' '}
                      mục
                    </Text>
                    <Text style={styles.statLabel}>Nhu cầu</Text>
                  </View>
                </>
              )}
            </View>
          </View>

          {isExpert && onOpenAvailability && (
            <Pressable
              onPress={onOpenAvailability}
              style={({ pressed }) => [
                styles.availabilityShortcut,
                pressed && { opacity: 0.7 },
              ]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.availabilityTitle}>
                  Lịch làm việc & Bán kính Tại nhà
                </Text>
                <Text style={styles.availabilitySub}>
                  Khung giờ theo thứ, bán kính km, phí vượt km & thời gian đệm
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={COLORS.textMuted}
              />
            </Pressable>
          )}

          {isExpert && onOpenServices && (
            <Pressable
              onPress={onOpenServices}
              style={({ pressed }) => [
                styles.availabilityShortcut,
                pressed && { opacity: 0.7 },
              ]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.availabilityTitle}>
                  Gói dịch vụ cá nhân
                </Text>
                <Text style={styles.availabilitySub}>
                  Tạo & sửa gói 60p/90p, giá tại phòng và giá tại nhà
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={COLORS.textMuted}
              />
            </Pressable>
          )}

          {successMsg && (
            <View style={styles.successBanner}>
              <Text style={styles.successBannerText}>{successMsg}</Text>
            </View>
          )}

          {error && (
            <View style={styles.errorBanner}>
              <View style={{ flex: 1, gap: 8 }}>
                <Text style={styles.errorBannerText}>{error}</Text>
                {!profile && (
                  <Pressable
                    onPress={() => void fetchProfile()}
                    style={styles.inlineRetryBtn}
                  >
                    <Text style={styles.inlineRetryText}>Thử lại</Text>
                  </Pressable>
                )}
              </View>
            </View>
          )}

          {/* Card 1: Personal Info */}
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Thông tin cá nhân</Text>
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
              <View style={styles.sectionCardInner}>
                <View style={styles.sectionDivider} />
                <Text style={styles.sectionTitle}>
                  Khu vực & Nhu cầu chăm sóc
                </Text>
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
              </View>
            ) : (
              profile?.expertProfile && (
                <View style={styles.sectionCardInner}>
                  <View style={styles.sectionDivider} />
                  <Text style={styles.sectionTitle}>
                    Chuyên môn & Hồ sơ xác thực
                  </Text>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>Lĩnh vực chuyên môn</Text>
                    <View style={styles.readOnlyBox}>
                      <Text style={styles.readOnlyText}>
                        {profile.expertProfile.specialtyTier === 'PHYSIOTHERAPY'
                          ? 'VLTL / Nắn chỉnh'
                          : 'Giãn cơ'}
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
                    <Text style={styles.label}>Ảnh CCCD</Text>
                    <View style={styles.cccdRow}>
                      {(
                        [
                          {
                            side: 'front' as const,
                            title: 'Mặt trước',
                            uri:
                              idFrontFile?.uri ??
                              profile.expertProfile.idCardFrontUrl ??
                              null,
                            picked: idFrontFile,
                          },
                          {
                            side: 'back' as const,
                            title: 'Mặt sau',
                            uri:
                              idBackFile?.uri ??
                              profile.expertProfile.idCardBackUrl ??
                              null,
                            picked: idBackFile,
                          },
                        ] as const
                      ).map((item) => (
                        <Pressable
                          key={item.side}
                          onPress={() => handlePickCccd(item.side)}
                          style={[
                            styles.cccdCard,
                            item.picked && styles.cccdBtnPending,
                          ]}
                        >
                          {item.uri ? (
                            <Image
                              source={{ uri: item.uri }}
                              style={styles.cccdPreview}
                              resizeMode="cover"
                            />
                          ) : (
                            <View style={styles.cccdPlaceholder}>
                              <Ionicons
                                name="camera-outline"
                                size={22}
                                color={COLORS.textMuted}
                              />
                            </View>
                          )}
                          <View style={styles.cccdFooter}>
                            <Text style={styles.cccdBtnText} numberOfLines={1}>
                              {item.picked
                                ? item.picked.name
                                : item.uri
                                  ? `${item.title} · Đổi ảnh`
                                  : `Chọn ${item.title.toLowerCase()}`}
                            </Text>
                          </View>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.label}>
                      Bằng cấp / Chứng chỉ ({editableCreds.length})
                    </Text>
                    <Pressable
                      onPress={handleAddCredential}
                      style={styles.addCertBtn}
                    >
                      <Ionicons
                        name="add-circle-outline"
                        size={17}
                        color={COLORS.primary}
                      />
                      <Text style={styles.addCertText}>
                        Bổ sung bằng cấp / chứng chỉ (PDF, ảnh)
                      </Text>
                    </Pressable>
                    {editableCreds.map((cred, idx) => {
                      const previewUri = cred.file?.uri ?? cred.fileUrl ?? null;
                      const isPdf =
                        cred.file?.mimeType === 'application/pdf' ||
                        cred.title.toLowerCase().endsWith('.pdf');
                      return (
                        <View
                          key={`${cred.id ?? cred.title}-${idx}`}
                          style={styles.certRow}
                        >
                          {previewUri && !isPdf ? (
                            <Image
                              source={{ uri: previewUri }}
                              style={styles.certThumb}
                              resizeMode="cover"
                            />
                          ) : (
                            <View style={styles.certIconBox}>
                              <Ionicons
                                name="document-text-outline"
                                size={18}
                                color={COLORS.primary}
                              />
                            </View>
                          )}
                          <Text style={styles.certTitle} numberOfLines={1}>
                            {cred.title}
                          </Text>
                          <TouchableOpacity
                            onPress={() =>
                              setEditableCreds((prev) =>
                                prev.filter((_, i) => i !== idx)
                              )
                            }
                          >
                            <Ionicons
                              name="close-circle"
                              size={18}
                              color={COLORS.textPlaceholder}
                            />
                          </TouchableOpacity>
                        </View>
                      );
                    })}
                  </View>
                </View>
              )
            )}
          </View>

          {/* Security & Account Actions */}
          <View style={styles.securityCard}>
            <Pressable
              onPress={() => {
                setShowPasswordCard((prev) => !prev);
                setPasswordError(null);
                setPasswordSuccess(null);
              }}
              style={styles.securityHeader}
            >
              <Text style={styles.securityTitle}>Đổi mật khẩu</Text>
              <Ionicons
                name={showPasswordCard ? 'chevron-up' : 'chevron-down'}
                size={18}
                color={COLORS.textMuted}
              />
            </Pressable>

            {showPasswordCard && (
              <View style={styles.securityBody}>
                {passwordSuccess && (
                  <View style={styles.successBanner}>
                    <Ionicons
                      name="checkmark-circle"
                      size={16}
                      color={COLORS.success}
                    />
                    <Text style={styles.successBannerText}>
                      {passwordSuccess}
                    </Text>
                  </View>
                )}
                {passwordError && (
                  <View style={styles.errorBanner}>
                    <Ionicons
                      name="alert-circle"
                      size={16}
                      color={COLORS.danger}
                    />
                    <Text style={styles.errorBannerText}>{passwordError}</Text>
                  </View>
                )}
                <Text style={styles.pwdPolicyHint}>
                  Mật khẩu mới cần tối thiểu 12 ký tự để tăng cường bảo mật tài khoản.
                </Text>
                <View style={styles.inputWrap}>
                  <TextInput
                    style={styles.innerInput}
                    placeholder="Mật khẩu hiện tại"
                    placeholderTextColor={COLORS.textPlaceholder}
                    secureTextEntry={!showCurrentPwd}
                    value={currentPassword}
                    onChangeText={setCurrentPassword}
                  />
                  <TouchableOpacity
                    onPress={() => setShowCurrentPwd((p) => !p)}
                    hitSlop={8}
                    accessibilityLabel="Ẩn hoặc hiện mật khẩu hiện tại"
                  >
                    <Ionicons
                      name={showCurrentPwd ? 'eye-off-outline' : 'eye-outline'}
                      size={19}
                      color={COLORS.textMuted}
                    />
                  </TouchableOpacity>
                </View>
                <View style={styles.inputWrap}>
                  <TextInput
                    style={styles.innerInput}
                    placeholder="Mật khẩu mới (tối thiểu 12 ký tự)"
                    placeholderTextColor={COLORS.textPlaceholder}
                    secureTextEntry={!showNewPwd}
                    value={newPassword}
                    onChangeText={setNewPassword}
                  />
                  <TouchableOpacity
                    onPress={() => setShowNewPwd((p) => !p)}
                    hitSlop={8}
                    accessibilityLabel="Ẩn hoặc hiện mật khẩu mới"
                  >
                    <Ionicons
                      name={showNewPwd ? 'eye-off-outline' : 'eye-outline'}
                      size={19}
                      color={COLORS.textMuted}
                    />
                  </TouchableOpacity>
                </View>
                <View style={styles.inputWrap}>
                  <TextInput
                    style={styles.innerInput}
                    placeholder="Xác nhận mật khẩu mới"
                    placeholderTextColor={COLORS.textPlaceholder}
                    secureTextEntry={!showConfirmPwd}
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                  />
                  <TouchableOpacity
                    onPress={() => setShowConfirmPwd((p) => !p)}
                    hitSlop={8}
                    accessibilityLabel="Ẩn hoặc hiện xác nhận mật khẩu"
                  >
                    <Ionicons
                      name={showConfirmPwd ? 'eye-off-outline' : 'eye-outline'}
                      size={19}
                      color={COLORS.textMuted}
                    />
                  </TouchableOpacity>
                </View>
                <Pressable
                  onPress={handleChangePassword}
                  disabled={changingPassword}
                  style={[
                    styles.changePwdBtn,
                    changingPassword && styles.primaryBtnDisabled,
                  ]}
                >
                  {changingPassword ? (
                    <ActivityIndicator color={COLORS.primary} size="small" />
                  ) : (
                    <Text style={styles.changePwdBtnText}>
                      Cập nhật mật khẩu
                    </Text>
                  )}
                </Pressable>
              </View>
            )}
          </View>

          <Pressable
            onPress={onLogout}
            style={({ pressed }) => [
              styles.logoutBtn,
              pressed && { opacity: 0.8 },
            ]}
          >
            <Text style={styles.logoutBtnText}>Đăng xuất</Text>
          </Pressable>
        </ScrollView>
      )}

      {!loading && (
        <View style={styles.bottomBar}>
          {hasKycChanges && (
            <View style={styles.kycWarnBanner}>
              <Ionicons
                name="warning-outline"
                size={16}
                color={COLORS.warningText}
              />
              <Text style={styles.kycWarnText}>
                Bạn đã thay đổi CCCD hoặc bằng cấp — sau khi lưu, hồ sơ sẽ tạm chuyển về &quot;Chờ duyệt&quot; để Admin xác minh lại.
              </Text>
            </View>
          )}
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
    backgroundColor: '#F8FAFC',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'web' ? 16 : Platform.OS === 'ios' ? 56 : 40,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.md,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceTrack,
  },
  inlineRetryBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.danger,
  },
  inlineRetryText: {
    color: COLORS.white,
    fontSize: 12.5,
    fontWeight: '700',
  },
  pwdPolicyHint: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textMuted,
  },
  kycWarnBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: SPACING.sm + 2,
    marginBottom: SPACING.sm,
    borderRadius: RADII.md,
    backgroundColor: COLORS.warningBg,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  kycWarnText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.warningText,
    fontWeight: '600',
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
  scrollContent: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  profileCard: {
    padding: SPACING.md + 2,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.md,
  },
  profileTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  avatarCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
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
    gap: 2,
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
  profileSubMeta: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.primaryDark,
    marginTop: 2,
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  statLabel: {
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  statDivider: {
    width: 1,
    height: 24,
    backgroundColor: COLORS.surfaceTrack,
  },
  sectionCard: {
    borderRadius: RADII.lg,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  sectionCardInner: {
    gap: SPACING.md,
    marginTop: 4,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  sectionIconWrap: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  sectionDivider: {
    height: 1,
    backgroundColor: COLORS.surfaceTrack,
    marginVertical: 4,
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
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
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
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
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
  certThumb: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceTrack,
  },
  certIconBox: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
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
  availabilityShortcut: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md + 2,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  availabilityTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  availabilitySub: {
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  avatarWrap: {
    position: 'relative',
    width: 58,
    height: 58,
  },
  avatarImg: {
    width: 58,
    height: 58,
    borderRadius: 29,
  },
  avatarCamBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.primaryDark,
    borderWidth: 2,
    borderColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cccdRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  cccdCard: {
    flex: 1,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    overflow: 'hidden',
  },
  cccdPreview: {
    width: '100%',
    height: 96,
    backgroundColor: COLORS.surfaceTrack,
  },
  cccdPlaceholder: {
    width: '100%',
    height: 96,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceMuted,
  },
  cccdFooter: {
    paddingVertical: 8,
    paddingHorizontal: SPACING.sm,
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
  },
  cccdBtnPending: {
    borderColor: COLORS.primaryBorder,
  },
  cccdBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  addCertBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: COLORS.primarySoft,
  },
  addCertText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  securityCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    padding: SPACING.md + 2,
  },
  securityHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  securityLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  securityTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  securityBody: {
    marginTop: SPACING.md,
    gap: SPACING.sm + 2,
  },
  changePwdBtn: {
    height: 46,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  changePwdBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  logoutBtn: {
    height: 48,
    borderRadius: RADII.md,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoutBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.surface,
  },
});
