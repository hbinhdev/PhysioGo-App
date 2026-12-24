import React, { useEffect, useRef, useState } from 'react';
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
  completeUserProfile,
  registerWithEmail,
  resendOtpCode,
  uploadDocumentFile,
  verifyLoginOtp,
  type AuthUser,
  type PickedUploadFile,
} from '../services/authApi';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

export type UserRole = 'CLIENT' | 'EXPERT';
type GenderType = 'MALE' | 'FEMALE' | 'OTHER';
type SpecialtyTier = 'STRETCHING' | 'PHYSIOTHERAPY';
type ServiceMode = 'AT_HOME' | 'IN_CLINIC' | 'BOTH';

interface RegisterScreenProps {
  initialRole?: UserRole;
  verifiedEmail?: string;
  accessToken?: string;
  onBack: () => void;
  onComplete: (user?: AuthUser) => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterScreen({
  initialRole = 'CLIENT',
  verifiedEmail = '',
  accessToken,
  onBack,
  onComplete,
}: RegisterScreenProps) {
  const role: UserRole = initialRole;

  // Expert uses a clean 2-step flow; Client is a single crisp screen
  const [expertStep, setExpertStep] = useState<1 | 2>(1);

  // Common fields
  const [email, setEmail] = useState(verifiedEmail);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [gender, setGender] = useState<GenderType>('MALE');
  const [focusedField, setFocusedField] = useState<string | null>(null);

  // OTP state for fresh email+password registration
  const [otpPhase, setOtpPhase] = useState(false);
  const [challengeId, setChallengeId] = useState('');
  const [registeredChallengeEmail, setRegisteredChallengeEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [countdown, setCountdown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [registeredUser, setRegisteredUser] = useState<AuthUser | undefined>(
    undefined
  );
  const otpRefs = useRef<Array<React.ComponentRef<typeof TextInput> | null>>([]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  // Client-specific fields
  const [district, setDistrict] = useState('');
  const [showDistrictSuggestions, setShowDistrictSuggestions] = useState(false);
  const [selectedGoals, setSelectedGoals] = useState<string[]>([
    'Đau cổ vai gáy',
  ]);
  const [hasOtherGoal, setHasOtherGoal] = useState(false);
  const [customGoal, setCustomGoal] = useState('');

  const districtSuggestions = (() => {
    const query = normalizeViText(district);
    if (!query) return POPULAR_DISTRICTS.slice(0, 7);
    return POPULAR_DISTRICTS.filter((item) =>
      normalizeViText(item).includes(query)
    ).slice(0, 6);
  })();

  // Expert-specific fields
  const [specialtyTier, setSpecialtyTier] =
    useState<SpecialtyTier>('STRETCHING');
  const [yearsOfExp, setYearsOfExp] = useState('2');
  const [serviceMode, setServiceMode] = useState<ServiceMode>('BOTH');
  const [idCardNumber, setIdCardNumber] = useState('');
  const [bio, setBio] = useState('');
  const [idFrontFile, setIdFrontFile] = useState<PickedUploadFile | null>(null);
  const [idBackFile, setIdBackFile] = useState<PickedUploadFile | null>(null);
  const [credentials, setCredentials] = useState<
    Array<{ title: string; file?: PickedUploadFile }>
  >([]);

  const [error, setError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView> | null>(null);

  const toggleGoal = (goal: string) => {
    setSelectedGoals((prev) =>
      prev.includes(goal) ? prev.filter((g) => g !== goal) : [...prev, goal]
    );
  };

  const handlePickIdImage = async (side: 'front' | 'back') => {
    try {
      const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) {
        setError('Vui lòng cấp quyền truy cập thư viện ảnh để chọn ảnh CCCD.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: false,
        quality: 0.85,
      });
      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      const mimeType: 'image/jpeg' | 'image/png' =
        asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
      const picked: PickedUploadFile = {
        uri: asset.uri,
        name:
          asset.fileName ||
          `cccd_${side}.${mimeType === 'image/png' ? 'png' : 'jpg'}`,
        mimeType,
        size: asset.fileSize ?? 250_000,
      };
      if (side === 'front') setIdFrontFile(picked);
      else setIdBackFile(picked);
      if (error) setError(null);
    } catch {
      setError('Không thể mở thư viện ảnh trên thiết bị.');
    }
  };

  const handlePickCredential = async () => {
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
        name: asset.name || `credential_${credentials.length + 1}.pdf`,
        mimeType,
        size: asset.size ?? 300_000,
      };
      setCredentials((prev) => [
        ...prev,
        { title: picked.name, file: picked },
      ]);
      if (error) setError(null);
    } catch {
      setError('Không thể mở trình chọn tệp bằng cấp.');
    }
  };

  const validateBaseInfo = (): boolean => {
    setEmailError(null);
    if (!verifiedEmail) {
      if (!EMAIL_REGEX.test(email.trim().toLowerCase())) {
        setEmailError('Vui lòng nhập địa chỉ email hợp lệ.');
        scrollRef.current?.scrollTo({ y: 0, animated: true });
        return false;
      }
      if (password.length < 8) {
        setError('Mật khẩu cần ít nhất 8 ký tự.');
        return false;
      }
    }
    if (fullName.trim().length < 2) {
      setError('Vui lòng nhập họ và tên đầy đủ.');
      return false;
    }
    const normalizedPhone = phone.replace(/\s+/g, '');
    if (!VN_PHONE_REGEX.test(normalizedPhone)) {
      setError('Vui lòng nhập số điện thoại Việt Nam hợp lệ (VD: 0912345678).');
      return false;
    }
    return true;
  };

  const handleOtpChange = (index: number, value: string) => {
    const clean = value.replace(/\D/g, '');
    const next = [...otpDigits];
    if (!clean) {
      next[index] = '';
      setOtpDigits(next);
      return;
    }
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      for (let i = 0; i < 6; i++) next[i] = chars[i] ?? '';
      setOtpDigits(next);
      otpRefs.current[Math.min(chars.length - 1, 5)]?.focus();
      return;
    }
    next[index] = clean;
    setOtpDigits(next);
    if (error) setError(null);
    if (index < 5) otpRefs.current[index + 1]?.focus();
  };

  const saveProfileToServer = async (accessToken?: string) => {
    const normalizedPhone = phone.replace(/\s+/g, '');
    if (role === 'CLIENT') {
      const mergedGoals = [
        ...selectedGoals,
        ...(hasOtherGoal && customGoal.trim() ? [customGoal.trim()] : []),
      ];
      await completeUserProfile(
        {
          fullName: fullName.trim(),
          phone: normalizedPhone,
          gender,
          district: district.trim(),
          careGoals: mergedGoals,
        },
        accessToken
      );
      return;
    }

    if (!idFrontFile || !idBackFile) {
      throw new ApiError(400, 'Vui lòng chọn đủ ảnh CCCD mặt trước và mặt sau.');
    }

    const [idCardFrontKey, idCardBackKey, ...credKeys] = await Promise.all([
      uploadDocumentFile('id_card_front', idFrontFile, accessToken),
      uploadDocumentFile('id_card_back', idBackFile, accessToken),
      ...credentials.map((cred) =>
        cred.file
          ? uploadDocumentFile('credential', cred.file, accessToken)
          : Promise.resolve(undefined)
      ),
    ]);

    const mappedMode: 'HOME' | 'CLINIC' | 'BOTH' =
      serviceMode === 'AT_HOME'
        ? 'HOME'
        : serviceMode === 'IN_CLINIC'
          ? 'CLINIC'
          : 'BOTH';

    await completeUserProfile(
      {
        fullName: fullName.trim(),
        phone: normalizedPhone,
        gender,
        expertProfile: {
          specialtyTier,
          yearsOfExperience: Math.max(0, Number.parseInt(yearsOfExp, 10) || 0),
          serviceMode: mappedMode,
          idCardNumber: idCardNumber.trim(),
          idCardFrontKey,
          idCardBackKey,
          bio: bio.trim() || undefined,
          credentials: credentials.map((cred, idx) => ({
            title: cred.title,
            fileKey: credKeys[idx],
          })),
        },
      },
      accessToken
    );
  };

  const handleVerifyRegisterOtp = async () => {
    const code = otpDigits.join('');
    if (!registeredUser && (code.length < 6 || !challengeId)) {
      setError('Vui lòng nhập đủ 6 chữ số OTP.');
      return;
    }
    setError(null);
    setIsLoading(true);
    try {
      let user = registeredUser;
      if (!user) {
        user = await verifyLoginOtp(challengeId, code);
        setRegisteredUser(user);
      }
      await saveProfileToServer(user.accessToken);
      setOtpPhase(false);
      setSubmitted(true);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(
          err.status === 401
            ? 'Mã OTP không đúng hoặc đã hết hạn.'
            : err.message
        );
      } else {
        if (__DEV__) console.error('[OTP_VERIFY_ERR]', err);
        setError(
          err instanceof Error && err.message
            ? err.message
            : 'Không thể xác thực mã OTP.'
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!challengeId || countdown > 0 || isLoading) return;
    setError(null);
    setIsLoading(true);
    try {
      const nextChallenge = await resendOtpCode(challengeId);
      setChallengeId(nextChallenge.challengeId);
      setOtpDigits(['', '', '', '', '', '']);
      setCountdown(nextChallenge.resendAfter || 60);
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể gửi lại mã OTP lúc này.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleNextOrSubmit = async () => {
    if (otpPhase) {
      await handleVerifyRegisterOtp();
      return;
    }

    if (role === 'CLIENT') {
      if (!validateBaseInfo()) return;
      if (district.trim().length < 2) {
        setError('Vui lòng nhập quận/huyện để tìm chuyên gia gần bạn.');
        return;
      }
    } else if (expertStep === 1) {
      if (!validateBaseInfo()) return;
      setError(null);
      setExpertStep(2);
      return;
    } else {
      if (idCardNumber.trim().length < 9) {
        setError('Vui lòng nhập số CCCD hợp lệ để xác thực chuyên gia.');
        return;
      }
      if (!idFrontFile || !idBackFile) {
        setError('Vui lòng tải lên đủ ảnh CCCD mặt trước và mặt sau.');
        return;
      }
      if (credentials.length === 0) {
        setError('Vui lòng thêm ít nhất 1 bằng cấp / chứng chỉ chuyên môn.');
        return;
      }
    }

    setError(null);
    setEmailError(null);
    const normalizedEmail = email.trim().toLowerCase();

    if (registeredUser) {
      setIsLoading(true);
      try {
        await saveProfileToServer(registeredUser.accessToken);
        setSubmitted(true);
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Không thể lưu hồ sơ lúc này.'
        );
      } finally {
        setIsLoading(false);
      }
      return;
    }

    if (!verifiedEmail) {
      if (challengeId && registeredChallengeEmail === normalizedEmail) {
        setOtpPhase(true);
        setTimeout(() => otpRefs.current[0]?.focus(), 100);
        return;
      }

      setIsLoading(true);
      try {
        const challenge = await registerWithEmail(
          normalizedEmail,
          password,
          role
        );
        setRegisteredChallengeEmail(normalizedEmail);
        setChallengeId(challenge.challengeId);
        setOtpDigits(['', '', '', '', '', '']);
        setCountdown(challenge.resendAfter || 60);
        setOtpPhase(true);
        setTimeout(() => otpRefs.current[0]?.focus(), 100);
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.status === 409) {
            setEmailError('Email này đã được đăng ký.');
            if (role === 'EXPERT' && expertStep === 2) {
              setError(
                'Email ở Bước 1 đã được đăng ký. Vui lòng quay lại để đổi email hoặc đăng nhập.'
              );
            } else {
              scrollRef.current?.scrollTo({ y: 0, animated: true });
            }
          } else {
            setError(err.message);
          }
        } else {
          setError('Không thể đăng ký tài khoản lúc này.');
        }
      } finally {
        setIsLoading(false);
      }
      return;
    }

    setIsLoading(true);
    try {
      await saveProfileToServer(accessToken);
      setSubmitted(true);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Không thể lưu hồ sơ lúc này.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleBackPress = () => {
    if (otpPhase) {
      setError(null);
      setOtpPhase(false);
      return;
    }
    if (role === 'EXPERT' && expertStep === 2 && !submitted) {
      setError(null);
      setExpertStep(1);
      return;
    }
    onBack();
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Fixed Clean Header */}
      <View style={[styles.headerBar, submitted && styles.headerBarCompact]}>
        <Pressable
          onPress={handleBackPress}
          hitSlop={8}
          style={({ pressed }) => [
            styles.backIconBtn,
            pressed && styles.pressedMuted,
          ]}
        >
          <Ionicons name="arrow-back" size={20} color={COLORS.textPrimary} />
        </Pressable>

        {role === 'EXPERT' && !submitted ? (
          <>
            <Text style={styles.stepTitle}>Bước {expertStep} / 2</Text>
            <View style={styles.headerSpacer} />
          </>
        ) : null}
      </View>

      {role === 'EXPERT' && !submitted ? (
        <View style={styles.progressBarRow}>
          <View style={[styles.progressSegment, styles.progressSegmentActive]} />
          <View
            style={[
              styles.progressSegment,
              expertStep === 2 && styles.progressSegmentActive,
            ]}
          />
        </View>
      ) : null}

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[
          styles.scrollContent,
          submitted && styles.scrollContentCompact,
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {submitted ? (
          <View style={styles.successContainer}>
            {/* Centered Halo Hero */}
            <View style={styles.successHero}>
              <View style={styles.successHalo}>
                <View style={styles.successIconWrap}>
                  <Ionicons
                    name={
                      role === 'EXPERT'
                        ? 'shield-checkmark'
                        : 'checkmark-done'
                    }
                    size={30}
                    color={COLORS.white}
                  />
                </View>
              </View>

              <View style={styles.successStatusPill}>
                <View style={styles.successDot} />
                <Text style={styles.successStatusText}>
                  {role === 'EXPERT'
                    ? 'Đang chờ thẩm định trong vòng 24 giờ'
                    : 'Tài khoản đã kích hoạt'}
                </Text>
              </View>

              <Text style={styles.successTitle}>
                {role === 'EXPERT'
                  ? 'Đã gửi hồ sơ xét duyệt'
                  : 'Hồ sơ đã hoàn tất'}
              </Text>
              <Text style={styles.successSubtitle}>
                {role === 'EXPERT'
                  ? `Cảm ơn ${fullName.trim()}. Đội ngũ chuyên môn PhysioGo đang kiểm tra CCCD & bằng cấp của bạn.`
                  : `Chào mừng ${fullName.trim()} đến với PhysioGo! Bạn có thể tìm chuyên gia và đặt lịch ngay.`}
              </Text>
            </View>

            {/* Verification / Onboarding Timeline */}
            <View style={styles.timelineCard}>
              <Text style={styles.timelineHeading}>
                {role === 'EXPERT' ? 'Quy trình xét duyệt' : 'Bước tiếp theo'}
              </Text>

              <View style={styles.timelineItem}>
                <View style={[styles.timelineNode, styles.timelineNodeDone]}>
                  <Ionicons name="checkmark" size={12} color={COLORS.white} />
                </View>
                <View style={styles.timelineContent}>
                  <Text style={styles.timelineTitle}>
                    Đã tiếp nhận hồ sơ & xác thực email
                  </Text>
                  <Text style={styles.timelineSub}>Hoàn tất</Text>
                </View>
              </View>

              <View style={styles.timelineItem}>
                <View
                  style={[
                    styles.timelineNode,
                    role === 'EXPERT'
                      ? styles.timelineNodeActive
                      : styles.timelineNodeDone,
                  ]}
                >
                  <Ionicons
                    name={role === 'EXPERT' ? 'time-outline' : 'checkmark'}
                    size={12}
                    color={COLORS.white}
                  />
                </View>
                <View style={styles.timelineContent}>
                  <Text style={styles.timelineTitle}>
                    {role === 'EXPERT'
                      ? 'Thẩm định CCCD & chứng chỉ hành nghề'
                      : 'Gợi ý chuyên gia phù hợp khu vực'}
                  </Text>
                  <Text style={styles.timelineSub}>
                    {role === 'EXPERT'
                      ? 'Dự kiến trong vòng 24 giờ làm việc'
                      : 'Sẵn sàng ngay bây giờ'}
                  </Text>
                </View>
              </View>

              <View style={styles.timelineItem}>
                <View style={[styles.timelineNode, styles.timelineNodePending]}>
                  <Text style={styles.timelineNum}>3</Text>
                </View>
                <View style={styles.timelineContent}>
                  <Text style={styles.timelineTitle}>
                    {role === 'EXPERT'
                      ? 'Cấu hình lịch làm việc & bán kính Tại nhà'
                      : 'Đặt lịch trị liệu tại nhà hoặc phòng khám'}
                  </Text>
                  <Text style={styles.timelineSub}>
                    {role === 'EXPERT'
                      ? 'Thiết lập sẵn trong mục Lịch làm'
                      : 'Hỗ trợ tại Đà Nẵng & toàn quốc'}
                  </Text>
                </View>
              </View>
            </View>

            {/* Summary Card */}
            <View style={styles.summaryCard}>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Vai trò</Text>
                <Text style={styles.summaryValue}>
                  {role === 'EXPERT' ? 'Chuyên gia trị liệu' : 'Khách hàng'}
                </Text>
              </View>
              {(verifiedEmail || email.trim()) ? (
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Email</Text>
                  <Text style={styles.summaryValue} numberOfLines={1}>
                    {verifiedEmail || email.trim().toLowerCase()}
                  </Text>
                </View>
              ) : null}
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Số điện thoại</Text>
                <Text style={styles.summaryValue}>{phone}</Text>
              </View>
              <View style={[styles.summaryRow, styles.summaryRowLast]}>
                <Text style={styles.summaryLabel}>
                  {role === 'EXPERT' ? 'Chứng chỉ' : 'Khu vực'}
                </Text>
                <Text style={styles.summaryValue} numberOfLines={1}>
                  {role === 'EXPERT'
                    ? `${credentials.length} bằng cấp đã tải`
                    : district}
                </Text>
              </View>
            </View>

            {/* Action Buttons */}
            <View style={styles.successActions}>
              <Pressable
                onPress={() => onComplete(registeredUser)}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  pressed && styles.primaryBtnPressed,
                ]}
              >
                <Text style={styles.primaryBtnText}>
                  {role === 'EXPERT'
                    ? 'Vào trang Chuyên gia'
                    : 'Khám phá chuyên gia ngay'}
                </Text>
                <Ionicons name="arrow-forward" size={18} color={COLORS.white} />
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.editBackBtn,
                  pressed && styles.pressedMuted,
                ]}
                onPress={() => setSubmitted(false)}
              >
                <Ionicons
                  name="create-outline"
                  size={16}
                  color={COLORS.textSecondary}
                />
                <Text style={styles.editBackText}>Chỉnh sửa lại thông tin</Text>
              </Pressable>
            </View>
          </View>
        ) : otpPhase ? (
          <View style={styles.content}>
            <View style={styles.heroSection}>
              <Text style={styles.title}>Xác thực email đăng ký</Text>
              <Text style={styles.subtitle}>
                Nhập mã OTP 6 chữ số đã gửi đến {email.trim().toLowerCase()} để
                kích hoạt tài khoản.
              </Text>
            </View>

            <View style={styles.otpGrid}>
              {otpDigits.map((digit, index) => (
                <TextInput
                  key={index}
                  ref={(el) => {
                    otpRefs.current[index] = el;
                  }}
                  style={[
                    styles.otpCell,
                    digit.length === 1 && styles.otpCellFilled,
                  ]}
                  keyboardType="number-pad"
                  maxLength={6}
                  value={digit}
                  onChangeText={(val) => handleOtpChange(index, val)}
                />
              ))}
            </View>

            {countdown > 0 ? (
              <Text style={styles.otpCountdown}>
                Gửi lại mã sau {countdown}s
              </Text>
            ) : (
              <TouchableOpacity
                onPress={handleResendOtp}
                disabled={isLoading}
                style={styles.resendBtn}
              >
                <Text style={styles.resendBtnText}>Gửi lại mã OTP</Text>
              </TouchableOpacity>
            )}

            {error ? <Text style={styles.errorText}>{error}</Text> : null}
          </View>
        ) : (
          <View style={styles.content}>
            {/* Clean Title & Verified Email */}
            <View style={styles.heroSection}>
              <Text style={styles.title}>
                {role === 'CLIENT'
                  ? 'Thông tin cá nhân'
                  : expertStep === 1
                    ? 'Hồ sơ chuyên gia'
                    : 'Xác thực & bằng cấp'}
              </Text>
              <Text style={styles.subtitle}>
                {role === 'CLIENT'
                  ? 'Giúp PhysioGo gợi ý chuyên gia phù hợp gần khu vực của bạn.'
                  : expertStep === 1
                    ? 'Cung cấp thông tin liên hệ và lĩnh vực chuyên môn của bạn.'
                    : 'Thông tin CCCD & chứng chỉ được bảo mật và chỉ dùng để thẩm định.'}
              </Text>

              {verifiedEmail ? (
                <View style={styles.verifiedRow}>
                  <Ionicons
                    name="checkmark-circle"
                    size={15}
                    color={COLORS.success}
                  />
                  <Text style={styles.verifiedText}>{verifiedEmail}</Text>
                </View>
              ) : null}
            </View>

            {/* CLIENT FORM OR EXPERT STEP 1 */}
            {(role === 'CLIENT' || expertStep === 1) && (
              <View style={styles.formSection}>
                {!verifiedEmail && (
                  <>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Email đăng nhập</Text>
                      <TextInput
                        style={[
                          styles.input,
                          focusedField === 'EMAIL' && styles.inputFocused,
                          emailError && styles.inputError,
                        ]}
                        placeholder="name@example.com"
                        placeholderTextColor={COLORS.textPlaceholder}
                        keyboardType="email-address"
                        autoCapitalize="none"
                        autoCorrect={false}
                        value={email}
                        onFocus={() => setFocusedField('EMAIL')}
                        onBlur={() => setFocusedField(null)}
                        onChangeText={(text) => {
                          setEmail(text);
                          if (emailError) setEmailError(null);
                        }}
                      />
                      {emailError ? (
                        <View style={styles.inlineErrorRow}>
                          <Text style={styles.inlineErrorText}>
                            {emailError}
                          </Text>
                          {emailError.includes('đã được đăng ký') && (
                            <TouchableOpacity onPress={onBack}>
                              <Text style={styles.inlineErrorLink}>
                                Đăng nhập ngay →
                              </Text>
                            </TouchableOpacity>
                          )}
                        </View>
                      ) : null}
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Mật khẩu (tối thiểu 8 ký tự)</Text>
                      <View
                        style={[
                          styles.passwordWrap,
                          focusedField === 'PASSWORD' && styles.inputFocused,
                        ]}
                      >
                        <TextInput
                          style={styles.passwordInput}
                          placeholder="Nhập mật khẩu"
                          placeholderTextColor={COLORS.textPlaceholder}
                          secureTextEntry={!showPassword}
                          autoCapitalize="none"
                          value={password}
                          onFocus={() => setFocusedField('PASSWORD')}
                          onBlur={() => setFocusedField(null)}
                          onChangeText={setPassword}
                        />
                        <TouchableOpacity
                          onPress={() => setShowPassword((prev) => !prev)}
                        >
                          <Ionicons
                            name={
                              showPassword ? 'eye-off-outline' : 'eye-outline'
                            }
                            size={20}
                            color={COLORS.textMuted}
                          />
                        </TouchableOpacity>
                      </View>
                    </View>
                  </>
                )}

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

                {role === 'CLIENT' ? (
                  <>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Quận / Huyện sinh sống</Text>
                      <View
                        style={[
                          styles.passwordWrap,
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
                          style={styles.passwordInput}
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
                            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                          >
                            <Ionicons
                              name="close-circle"
                              size={17}
                              color={COLORS.textPlaceholder}
                            />
                          </TouchableOpacity>
                        )}
                      </View>

                      {showDistrictSuggestions &&
                        districtSuggestions.length > 0 && (
                          <View style={styles.suggestionBox}>
                            {districtSuggestions.map((item, idx) => (
                              <Pressable
                                key={item}
                                onPress={() => {
                                  setDistrict(item);
                                  setShowDistrictSuggestions(false);
                                }}
                                style={({ pressed }) => [
                                  styles.suggestionItem,
                                  idx > 0 && styles.suggestionDivider,
                                  pressed && styles.pressedMuted,
                                ]}
                              >
                                <Ionicons
                                  name="navigate-outline"
                                  size={14}
                                  color={COLORS.primary}
                                />
                                <Text style={styles.suggestionText}>
                                  {item}
                                </Text>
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
                          placeholder="Nhập nhu cầu khác (VD: Đau khớp gối, sau phẫu thuật...)"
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
                  <>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Lĩnh vực chuyên môn</Text>
                      <View style={styles.tierStack}>
                        <Pressable
                          onPress={() => setSpecialtyTier('STRETCHING')}
                          style={[
                            styles.tierCard,
                            specialtyTier === 'STRETCHING' &&
                              styles.tierCardActive,
                          ]}
                        >
                          <View style={styles.tierTextWrap}>
                            <Text style={styles.tierTitle}>
                              Giãn cơ & Phục hồi thể thao
                            </Text>
                            <Text style={styles.tierDesc}>
                              Huấn luyện viên / Kỹ thuật viên giãn cơ
                            </Text>
                          </View>
                          <Ionicons
                            name={
                              specialtyTier === 'STRETCHING'
                                ? 'checkmark-circle'
                                : 'ellipse-outline'
                            }
                            size={20}
                            color={
                              specialtyTier === 'STRETCHING'
                                ? COLORS.primary
                                : COLORS.borderStrong
                            }
                          />
                        </Pressable>

                        <Pressable
                          onPress={() => setSpecialtyTier('PHYSIOTHERAPY')}
                          style={[
                            styles.tierCard,
                            specialtyTier === 'PHYSIOTHERAPY' &&
                              styles.tierCardActive,
                          ]}
                        >
                          <View style={styles.tierTextWrap}>
                            <Text style={styles.tierTitle}>
                              Vật lý trị liệu & Nắn chỉnh
                            </Text>
                            <Text style={styles.tierDesc}>
                              Cử nhân VLTL / Y học cổ truyền
                            </Text>
                          </View>
                          <Ionicons
                            name={
                              specialtyTier === 'PHYSIOTHERAPY'
                                ? 'checkmark-circle'
                                : 'ellipse-outline'
                            }
                            size={20}
                            color={
                              specialtyTier === 'PHYSIOTHERAPY'
                                ? COLORS.primary
                                : COLORS.borderStrong
                            }
                          />
                        </Pressable>
                      </View>
                    </View>

                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Hình thức nhận ca</Text>
                      <View style={styles.segmentTrack}>
                        {(
                          [
                            { key: 'AT_HOME', label: 'Tại nhà' },
                            { key: 'IN_CLINIC', label: 'Tại phòng' },
                            { key: 'BOTH', label: 'Cả hai' },
                          ] as const
                        ).map((item) => {
                          const active = serviceMode === item.key;
                          return (
                            <Pressable
                              key={item.key}
                              onPress={() => setServiceMode(item.key)}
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
                  </>
                )}
              </View>
            )}

            {/* EXPERT STEP 2: VERIFICATION & CREDENTIALS */}
            {role === 'EXPERT' && expertStep === 2 && (
              <View style={styles.formSection}>
                <View style={styles.rowTwoCols}>
                  <View style={[styles.fieldGroup, styles.flexTwo]}>
                    <Text style={styles.label}>Số CCCD</Text>
                    <TextInput
                      style={[
                        styles.input,
                        focusedField === 'CCCD' && styles.inputFocused,
                      ]}
                      placeholder="07909xxxxxxx"
                      placeholderTextColor={COLORS.textPlaceholder}
                      keyboardType="number-pad"
                      value={idCardNumber}
                      onFocus={() => setFocusedField('CCCD')}
                      onBlur={() => setFocusedField(null)}
                      onChangeText={setIdCardNumber}
                    />
                  </View>

                  <View style={[styles.fieldGroup, styles.flexOne]}>
                    <Text style={styles.label}>Kinh nghiệm (năm)</Text>
                    <TextInput
                      style={[
                        styles.input,
                        focusedField === 'EXP' && styles.inputFocused,
                      ]}
                      placeholder="2"
                      placeholderTextColor={COLORS.textPlaceholder}
                      keyboardType="number-pad"
                      value={yearsOfExp}
                      onFocus={() => setFocusedField('EXP')}
                      onBlur={() => setFocusedField(null)}
                      onChangeText={setYearsOfExp}
                    />
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Ảnh CCCD</Text>
                  <View style={styles.rowTwoCols}>
                    <Pressable
                      onPress={() => handlePickIdImage('front')}
                      style={[
                        styles.uploadBox,
                        idFrontFile && styles.uploadBoxDone,
                      ]}
                    >
                      <Ionicons
                        name={
                          idFrontFile ? 'checkmark-circle' : 'camera-outline'
                        }
                        size={20}
                        color={idFrontFile ? COLORS.success : COLORS.textMuted}
                      />
                      <Text style={styles.uploadTitle}>Mặt trước</Text>
                      <Text style={styles.uploadSub} numberOfLines={1}>
                        {idFrontFile ? idFrontFile.name : 'Chọn ảnh'}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => handlePickIdImage('back')}
                      style={[
                        styles.uploadBox,
                        idBackFile && styles.uploadBoxDone,
                      ]}
                    >
                      <Ionicons
                        name={
                          idBackFile ? 'checkmark-circle' : 'camera-outline'
                        }
                        size={20}
                        color={idBackFile ? COLORS.success : COLORS.textMuted}
                      />
                      <Text style={styles.uploadTitle}>Mặt sau</Text>
                      <Text style={styles.uploadSub} numberOfLines={1}>
                        {idBackFile ? idBackFile.name : 'Chọn ảnh'}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Bằng cấp / Chứng chỉ</Text>
                  <Pressable
                    onPress={handlePickCredential}
                    style={({ pressed }) => [
                      styles.addCertBtn,
                      pressed && styles.pressedMuted,
                    ]}
                  >
                    <Ionicons
                      name="add-circle-outline"
                      size={18}
                      color={COLORS.primary}
                    />
                    <Text style={styles.addCertText}>
                      Chọn tệp bằng cấp / chứng chỉ (PDF, ảnh)
                    </Text>
                  </Pressable>

                  {credentials.length > 0 && (
                    <View style={styles.certList}>
                      {credentials.map((cert, idx) => (
                        <View key={`${cert.title}-${idx}`} style={styles.certItem}>
                          <Text style={styles.certName} numberOfLines={1}>
                            {cert.title}
                          </Text>
                          <TouchableOpacity
                            onPress={() =>
                              setCredentials((prev) =>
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
                      ))}
                    </View>
                  )}
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Giới thiệu ngắn (tùy chọn)</Text>
                  <TextInput
                    style={[
                      styles.textArea,
                      focusedField === 'BIO' && styles.inputFocused,
                    ]}
                    placeholder="VD: 4 năm kinh nghiệm phục hồi chấn thương thể thao, đau cổ vai gáy..."
                    placeholderTextColor={COLORS.textPlaceholder}
                    multiline
                    numberOfLines={4}
                    value={bio}
                    onFocus={() => setFocusedField('BIO')}
                    onBlur={() => setFocusedField(null)}
                    onChangeText={setBio}
                  />
                </View>
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* Clean Sticky Bottom CTA */}
      {!submitted && (
        <View style={styles.bottomBar}>
          {error && !otpPhase ? (
            <View style={styles.bottomErrorBox}>
              <Ionicons name="alert-circle" size={16} color={COLORS.danger} />
              <Text style={[styles.errorText, { flex: 1 }]}>{error}</Text>
            </View>
          ) : null}
          <Pressable
            onPress={handleNextOrSubmit}
            disabled={isLoading}
            style={({ pressed }) => [
              styles.primaryBtn,
              pressed && styles.primaryBtnPressed,
            ]}
          >
            {isLoading ? (
              <ActivityIndicator color={COLORS.white} size="small" />
            ) : (
              <>
                <Text style={styles.primaryBtnText}>
                  {otpPhase
                    ? 'Xác nhận mã OTP'
                    : role === 'CLIENT'
                      ? 'Hoàn tất hồ sơ'
                      : expertStep === 1
                        ? 'Tiếp tục'
                        : 'Gửi hồ sơ xét duyệt'}
                </Text>
                <Ionicons name="arrow-forward" size={18} color={COLORS.white} />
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
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingTop: Platform.OS === 'ios' ? 56 : 44,
    paddingBottom: SPACING.md,
    backgroundColor: COLORS.surface,
  },
  headerBarCompact: {
    paddingBottom: 4,
  },
  scrollContentCompact: {
    paddingTop: 4,
  },
  backIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressedMuted: {
    backgroundColor: COLORS.surfacePressed,
  },
  stepTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  headerSpacer: {
    width: 40,
  },
  progressBarRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.sm,
    backgroundColor: COLORS.surface,
  },
  progressSegment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.surfaceTrack,
  },
  progressSegmentActive: {
    backgroundColor: COLORS.primary,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: SPACING.xl,
  },
  content: {
    gap: SPACING.lg,
  },
  heroSection: {
    gap: SPACING.xs,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    lineHeight: 30,
    color: COLORS.textPrimary,
    letterSpacing: -0.5,
  },
  subtitle: {
    ...TYPOGRAPHY.subheading,
    color: COLORS.textMuted,
  },
  verifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: SPACING.xs,
  },
  verifiedText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.successText,
  },
  formSection: {
    gap: SPACING.lg,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    ...TYPOGRAPHY.label,
    color: COLORS.textLabel,
  },
  input: {
    height: 50,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: SPACING.lg,
    fontSize: 15,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  textArea: {
    minHeight: 116,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    fontSize: 15,
    color: COLORS.textPrimary,
    textAlignVertical: 'top',
  },
  inputFocused: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surface,
  },
  passwordWrap: {
    height: 50,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  passwordInput: {
    flex: 1,
    fontSize: 15,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  otpGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  otpCell: {
    flex: 1,
    height: 54,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  otpCellFilled: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  otpCountdown: {
    textAlign: 'center',
    fontSize: 12,
    color: COLORS.textMuted,
  },
  resendBtn: {
    alignSelf: 'center',
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  resendBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceTrack,
    borderRadius: RADII.md,
    padding: 4,
    gap: 4,
  },
  segmentThumb: {
    flex: 1,
    height: 38,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentThumbActive: {
    backgroundColor: COLORS.surface,
    shadowColor: COLORS.textPrimary,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 1,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  segmentTextActive: {
    color: COLORS.textPrimary,
    fontWeight: '700',
  },
  goalsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  goalChip: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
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
    color: COLORS.textBody,
  },
  goalChipTextActive: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  tierStack: {
    gap: SPACING.sm,
  },
  tierCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    padding: SPACING.md + 2,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  tierCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  tierTextWrap: {
    flex: 1,
  },
  tierTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  tierDesc: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  rowTwoCols: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  flexOne: {
    flex: 1,
  },
  flexTwo: {
    flex: 1.5,
  },
  uploadBox: {
    flex: 1,
    padding: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    gap: SPACING.xs,
  },
  uploadBoxDone: {
    borderStyle: 'solid',
    borderColor: COLORS.successBorder,
    backgroundColor: COLORS.successBg,
  },
  uploadTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  uploadSub: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  addCertBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    height: 46,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: COLORS.primarySoft,
  },
  addCertText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  certList: {
    gap: SPACING.xs,
    marginTop: SPACING.xs,
  },
  certItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  certName: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: COLORS.danger,
  },
  bottomErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: SPACING.sm,
    borderRadius: RADII.sm,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  inputError: {
    borderColor: COLORS.danger,
    backgroundColor: '#FEF2F2',
  },
  inlineErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    marginTop: 2,
  },
  inlineErrorText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 17,
    fontWeight: '600',
    color: COLORS.danger,
  },
  inlineErrorLink: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.primary,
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
  primaryBtnPressed: {
    backgroundColor: COLORS.primaryPressed,
  },
  primaryBtnText: {
    ...TYPOGRAPHY.button,
    color: COLORS.white,
  },
  successContainer: {
    paddingTop: 0,
    paddingBottom: SPACING.lg,
    gap: SPACING.md + 2,
  },
  successHero: {
    alignItems: 'center',
    gap: SPACING.xs + 2,
    paddingHorizontal: SPACING.sm,
  },
  successHalo: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  successIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  successStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  successDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: COLORS.success,
  },
  successStatusText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  successTitle: {
    fontSize: 23,
    fontWeight: '800',
    color: COLORS.textPrimary,
    textAlign: 'center',
    marginTop: 2,
  },
  successSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  timelineCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  timelineHeading: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  timelineItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: SPACING.md,
  },
  timelineNode: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  timelineNodeDone: {
    backgroundColor: COLORS.success,
  },
  timelineNodeActive: {
    backgroundColor: COLORS.primary,
  },
  timelineNodePending: {
    backgroundColor: COLORS.surfaceTrack,
  },
  timelineNum: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  timelineContent: {
    flex: 1,
    gap: 2,
  },
  timelineTitle: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  timelineSub: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  summaryCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md - 2,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceTrack,
  },
  summaryRowLast: {
    borderBottomWidth: 0,
  },
  summaryLabel: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  summaryValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  successActions: {
    gap: SPACING.sm + 2,
  },
  editBackBtn: {
    height: 48,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  editBackText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
});
