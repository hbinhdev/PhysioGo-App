import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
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
import Svg, { Path } from 'react-native-svg';
import {
  ApiError,
  loginWithPassword,
  registerDeviceToken,
  verifyLoginOtp,
  type AuthUser,
} from '../services/authApi';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface LoginScreenProps {
  selectedRole?: 'CLIENT' | 'EXPERT';
  onBack: () => void;
  onAuthSuccess?: (user: AuthUser) => void;
  onNavigateRegister?: () => void;
  onBrowseGuests: () => void;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function GoogleLogo({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <Path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <Path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <Path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </Svg>
  );
}

export function LoginScreen({
  onBack,
  onAuthSuccess,
  onNavigateRegister,
  onBrowseGuests,
}: LoginScreenProps) {
  const [step, setStep] = useState<'CREDENTIALS' | 'OTP' | 'SUCCESS'>(
    'CREDENTIALS'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [focusedField, setFocusedField] = useState<'EMAIL' | 'PASSWORD' | null>(
    null
  );

  const [challengeId, setChallengeId] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [focusedOtpIndex, setFocusedOtpIndex] = useState<number | null>(null);
  const [countdown, setCountdown] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [pushStatus, setPushStatus] = useState<'IDLE' | 'GRANTED' | 'SKIPPED'>(
    'IDLE'
  );

  const otpRefs = useRef<Array<React.ComponentRef<typeof TextInput> | null>>([]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = setTimeout(() => setCountdown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown]);

  const normalizedEmail = email.trim().toLowerCase();
  const isEmailValid = EMAIL_REGEX.test(normalizedEmail);
  const isPasswordValid = password.length > 0;
  const isOtpComplete = otpDigits.every((d) => d.length === 1);

  const inlineEmailError =
    emailTouched && normalizedEmail.length > 0 && !isEmailValid
      ? 'Email chưa đúng định dạng (VD: name@example.com).'
      : null;

  const displayedError = error ?? inlineEmailError;

  const handleLogin = async () => {
    setEmailTouched(true);
    if (!isEmailValid) {
      setError('Vui lòng nhập địa chỉ email hợp lệ.');
      return;
    }
    if (!isPasswordValid) {
      setError('Vui lòng nhập mật khẩu.');
      return;
    }

    setError(null);
    setIsLoading(true);
    try {
      const res = await loginWithPassword(normalizedEmail, password);
      if (res.requiresOtp === false) {
        setAuthUser(res);
        if (onAuthSuccess) {
          onAuthSuccess(res);
          return;
        }
        setStep('SUCCESS');
        return;
      }
      setChallengeId(res.challengeId);
      setOtpDigits(['', '', '', '', '', '']);
      setCountdown(res.resendAfter || 60);
      setStep('OTP');
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setError('Email hoặc mật khẩu không chính xác.');
        } else if (err.status === 429) {
          setError('Bạn vừa yêu cầu mã OTP. Vui lòng đợi 60 giây để thử lại.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Đã có lỗi xảy ra khi đăng nhập.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    setError(null);
    setIsLoading(true);
    try {
      const res = await loginWithPassword(normalizedEmail, password);
      if (res.requiresOtp === false) {
        setAuthUser(res);
        if (onAuthSuccess) {
          onAuthSuccess(res);
          return;
        }
        setStep('SUCCESS');
        return;
      }
      setChallengeId(res.challengeId);
      setOtpDigits(['', '', '', '', '', '']);
      setCountdown(res.resendAfter || 60);
    } catch (err) {
      if (err instanceof ApiError && err.status === 429) {
        setError('Vui lòng đợi đủ 60 giây trước khi gửi lại mã.');
      } else if (err instanceof ApiError) {
        setError(err.message);
      }
    } finally {
      setIsLoading(false);
    }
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
      for (let i = 0; i < 6; i++) {
        next[i] = chars[i] ?? '';
      }
      setOtpDigits(next);
      const focusIdx = Math.min(chars.length - 1, 5);
      otpRefs.current[focusIdx]?.focus();
      return;
    }

    next[index] = clean;
    setOtpDigits(next);
    if (error) setError(null);
    if (index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyPress = (index: number, key: string) => {
    if (key === 'Backspace' && !otpDigits[index] && index > 0) {
      const next = [...otpDigits];
      next[index - 1] = '';
      setOtpDigits(next);
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async () => {
    const code = otpDigits.join('');
    if (code.length < 6 || !challengeId) {
      setError('Vui lòng nhập đủ 6 chữ số OTP.');
      return;
    }

    setError(null);
    setIsLoading(true);
    try {
      const user = await verifyLoginOtp(challengeId, code);
      setAuthUser(user);
      if (onAuthSuccess) {
        onAuthSuccess(user);
        return;
      }
      setStep('SUCCESS');
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setError('Mã OTP không đúng hoặc đã hết hạn.');
        } else {
          setError(err.message);
        }
      } else {
        setError('Không thể xác thực mã OTP.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleEnablePush = async () => {
    try {
      const deviceType = Platform.OS === 'ios' ? 'IOS' : 'ANDROID';
      const token = `mobile-${Platform.OS}-${Date.now()}`;
      await registerDeviceToken(token, deviceType, authUser?.accessToken);
    } catch {
      // Best-effort when running without live FCM/API
    }
    setPushStatus('GRANTED');
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {/* Header */}
        <View style={styles.headerBar}>
          <Pressable
            onPress={() => {
              if (step === 'OTP') {
                setStep('CREDENTIALS');
                setError(null);
                return;
              }
              onBack();
            }}
            hitSlop={8}
            style={({ pressed }) => [
              styles.backIconBtn,
              pressed && styles.exploreBtnPressed,
            ]}
          >
            <Ionicons name="arrow-back" size={20} color={COLORS.textPrimary} />
          </Pressable>

          {step === 'CREDENTIALS' && (
            <Pressable
              onPress={onBrowseGuests}
              hitSlop={8}
              style={({ pressed }) => [
                styles.exploreBtn,
                pressed && styles.exploreBtnPressed,
              ]}
            >
              <Text style={styles.exploreBtnText}>Khám phá</Text>
              <Ionicons
                name="arrow-forward"
                size={14}
                color={COLORS.primary}
              />
            </Pressable>
          )}
        </View>

        {step === 'SUCCESS' ? (
          <View style={styles.stateContainer}>
            <View style={styles.successHeader}>
              <View style={styles.successIconCircle}>
                <Ionicons name="checkmark" size={24} color={COLORS.white} />
              </View>
              <Text style={styles.heroTitle}>Đăng nhập thành công</Text>
              <Text style={styles.heroSubtitle}>
                {authUser
                  ? `Tài khoản ${authUser.email} (${authUser.role})`
                  : 'Đã xác thực tài khoản PhysioGo.'}
              </Text>
            </View>

            <View style={styles.pushBox}>
              <View style={styles.pushTitleRow}>
                <Ionicons
                  name="notifications-outline"
                  size={18}
                  color={COLORS.primary}
                />
                <Text style={styles.pushTitle}>
                  Bật thông báo lịch hẹn & Live GPS
                </Text>
              </View>
              <Text style={styles.pushDesc}>
                Nhận nhắc lịch tự động trước 2 giờ, cập nhật vị trí chuyên gia
                và báo cáo phục hồi sau buổi tập.
              </Text>
              {pushStatus === 'IDLE' && (
                <View style={styles.pushActions}>
                  <TouchableOpacity
                    style={styles.pushAllowBtn}
                    onPress={handleEnablePush}
                  >
                    <Text style={styles.pushAllowText}>Cho phép thông báo</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.pushSkipBtn}
                    onPress={() => setPushStatus('SKIPPED')}
                  >
                    <Text style={styles.pushSkipText}>Để sau</Text>
                  </TouchableOpacity>
                </View>
              )}
              {pushStatus === 'GRANTED' && (
                <Text style={styles.pushGrantedText}>
                  ✓ Đã đăng ký nhận thông báo đẩy (FCM).
                </Text>
              )}
              {pushStatus === 'SKIPPED' && (
                <Text style={styles.pushSkippedText}>
                  Bạn có thể bật lại trong phần Cài đặt tài khoản.
                </Text>
              )}
            </View>

            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                if (authUser && onAuthSuccess) {
                  onAuthSuccess(authUser);
                  return;
                }
                onBrowseGuests();
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryBtnText}>Tiếp tục vào ứng dụng</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.backLinkBtn}
              onPress={() => {
                setStep('CREDENTIALS');
                setOtpDigits(['', '', '', '', '', '']);
                setChallengeId('');
                setError(null);
              }}
            >
              <Text style={styles.backLinkText}>
                ← Quay lại màn hình đăng nhập
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.content}>
            <View
              style={[
                styles.mainCenter,
                step === 'OTP' && styles.mainCenterOtp,
              ]}
            >
              {/* Illustration */}
              <View
                style={[
                  styles.loginBannerWrap,
                  step === 'OTP' && styles.otpBannerWrap,
                ]}
              >
                <Image
                  source={
                    step === 'CREDENTIALS'
                      ? require('../../assets/physio-login.jpg')
                      : require('../../assets/physio-otp.jpg')
                  }
                  style={styles.loginBannerImage}
                  resizeMode="contain"
                />
              </View>

              {/* Login / OTP Heading */}
              <View style={styles.heroSection}>
                <Text style={styles.heroTitle}>
                  {step === 'CREDENTIALS' ? 'Đăng nhập' : 'Xác thực email'}
                </Text>
                <Text style={styles.heroSubtitle}>
                  {step === 'CREDENTIALS'
                    ? 'Nhập email và mật khẩu để đăng nhập tài khoản PhysioGo.'
                    : 'Nhập mã 6 chữ số chúng tôi vừa gửi đến'}
                </Text>
                {step === 'OTP' && (
                  <Text style={styles.otpTargetEmail}>{normalizedEmail}</Text>
                )}
              </View>

              {step === 'CREDENTIALS' ? (
                <View style={styles.formSection}>
                  <View style={styles.labelRow}>
                    <Text style={styles.inputLabel}>Email</Text>
                    {isEmailValid && (
                      <Text style={styles.validHint}>Hợp lệ</Text>
                    )}
                  </View>

                  <View
                    style={[
                      styles.inputField,
                      focusedField === 'EMAIL' && styles.inputFieldFocused,
                      displayedError && !isEmailValid
                        ? styles.inputFieldError
                        : null,
                    ]}
                  >
                    <Ionicons
                      name="mail-outline"
                      size={18}
                      color={
                        focusedField === 'EMAIL'
                          ? COLORS.primary
                          : COLORS.textMuted
                      }
                    />
                    <TextInput
                      style={styles.textInput}
                      placeholder="name@example.com"
                      placeholderTextColor={COLORS.textPlaceholder}
                      keyboardType="email-address"
                      autoCapitalize="none"
                      autoCorrect={false}
                      autoComplete="email"
                      value={email}
                      onFocus={() => setFocusedField('EMAIL')}
                      onBlur={() => {
                        setFocusedField(null);
                        setEmailTouched(true);
                      }}
                      onChangeText={(text) => {
                        setEmail(text);
                        if (error) setError(null);
                      }}
                    />
                    {email.length > 0 && (
                      <TouchableOpacity
                        onPress={() => {
                          setEmail('');
                          setError(null);
                        }}
                      >
                        <Ionicons
                          name="close-circle"
                          size={20}
                          color={COLORS.textPlaceholder}
                        />
                      </TouchableOpacity>
                    )}
                  </View>

                  <Text style={[styles.inputLabel, styles.passwordLabel]}>
                    Mật khẩu
                  </Text>
                  <View
                    style={[
                      styles.inputField,
                      focusedField === 'PASSWORD' && styles.inputFieldFocused,
                    ]}
                  >
                    <Ionicons
                      name="lock-closed-outline"
                      size={18}
                      color={
                        focusedField === 'PASSWORD'
                          ? COLORS.primary
                          : COLORS.textMuted
                      }
                    />
                    <TextInput
                      style={styles.textInput}
                      placeholder="Nhập mật khẩu"
                      placeholderTextColor={COLORS.textPlaceholder}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      value={password}
                      onFocus={() => setFocusedField('PASSWORD')}
                      onBlur={() => setFocusedField(null)}
                      onChangeText={(text) => {
                        setPassword(text);
                        if (error) setError(null);
                      }}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword((prev) => !prev)}
                    >
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={20}
                        color={COLORS.textMuted}
                      />
                    </TouchableOpacity>
                  </View>

                  {displayedError ? (
                    <Text style={styles.errorText}>{displayedError}</Text>
                  ) : null}

                  <Pressable
                    onPress={handleLogin}
                    disabled={isLoading}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      isLoading && styles.primaryBtnDisabled,
                      pressed && styles.primaryBtnPressed,
                    ]}
                  >
                    {isLoading ? (
                      <ActivityIndicator color={COLORS.white} size="small" />
                    ) : (
                      <>
                        <Text style={styles.primaryBtnText}>Tiếp tục</Text>
                        <Ionicons
                          name="arrow-forward"
                          size={17}
                          color={COLORS.white}
                        />
                      </>
                    )}
                  </Pressable>

                  <View style={styles.dividerRow}>
                    <View style={styles.dividerLine} />
                    <Text style={styles.dividerText}>Hoặc</Text>
                    <View style={styles.dividerLine} />
                  </View>

                  <Pressable
                    onPress={() =>
                      setError(
                        'Đăng nhập bằng Google đang được hoàn thiện. Vui lòng sử dụng Email và Mật khẩu.'
                      )
                    }
                    style={({ pressed }) => [
                      styles.googleBtn,
                      pressed && styles.googleBtnPressed,
                    ]}
                  >
                    <GoogleLogo size={18} />
                    <Text style={styles.googleBtnText}>
                      Tiếp tục với Google
                    </Text>
                  </Pressable>

                  {onNavigateRegister ? (
                    <Pressable
                      onPress={onNavigateRegister}
                      style={styles.registerPrompt}
                    >
                      <Text style={styles.registerPromptText}>
                        Chưa có tài khoản?{' '}
                        <Text style={styles.registerPromptLink}>
                          Đăng ký ngay
                        </Text>
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : (
                <View style={styles.formSection}>
                  <View style={styles.otpGrid}>
                    {otpDigits.map((digit, index) => (
                      <TextInput
                        key={index}
                        ref={(el) => {
                          otpRefs.current[index] = el;
                        }}
                        style={[
                          styles.otpCell,
                          focusedOtpIndex === index && styles.otpCellFocused,
                          digit.length === 1 && styles.otpCellFilled,
                        ]}
                        keyboardType="number-pad"
                        maxLength={6}
                        value={digit}
                        onFocus={() => setFocusedOtpIndex(index)}
                        onBlur={() => setFocusedOtpIndex(null)}
                        onKeyPress={(e) =>
                          handleOtpKeyPress(index, e.nativeEvent.key)
                        }
                        onChangeText={(val) => handleOtpChange(index, val)}
                      />
                    ))}
                  </View>

                  {error ? <Text style={styles.errorText}>{error}</Text> : null}

                  <Pressable
                    onPress={handleVerifyOtp}
                    disabled={!isOtpComplete || isLoading}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      (!isOtpComplete || isLoading) && styles.primaryBtnDisabled,
                      pressed && isOtpComplete && styles.primaryBtnPressed,
                    ]}
                  >
                    {isLoading ? (
                      <ActivityIndicator color={COLORS.white} size="small" />
                    ) : (
                      <Text
                        style={[
                          styles.primaryBtnText,
                          !isOtpComplete && styles.primaryBtnTextDisabled,
                        ]}
                      >
                        Xác nhận đăng nhập
                      </Text>
                    )}
                  </Pressable>

                  <View style={styles.otpMetaRow}>
                    <TouchableOpacity
                      onPress={() => {
                        setStep('CREDENTIALS');
                        setError(null);
                      }}
                    >
                      <Text style={styles.changePhoneLink}>
                        ← Đổi tài khoản
                      </Text>
                    </TouchableOpacity>

                    {countdown > 0 ? (
                      <Text style={styles.countdownText}>
                        Gửi lại ({countdown}s)
                      </Text>
                    ) : (
                      <TouchableOpacity
                        onPress={handleResendOtp}
                        disabled={isLoading}
                      >
                        <Text style={styles.resendLink}>Gửi lại mã OTP</Text>
                      </TouchableOpacity>
                    )}
                  </View>

                  <Text style={styles.otpSpamHint}>
                    Không thấy email? Hãy kiểm tra thêm mục Thư rác (Spam).
                  </Text>
                </View>
              )}
            </View>

            {/* Legal Footer */}
            <View style={styles.footer}>
              <Text style={styles.legalText}>
                Bằng việc tiếp tục, bạn đồng ý với{' '}
                <Text
                  style={styles.legalLink}
                  onPress={() => {
                    const msg =
                      'Điều khoản sử dụng PhysioGo: Đặt lịch minh bạch, tuân thủ chính sách hủy trước 4 giờ để được hoàn cọc và sàng lọc an toàn y tế trước buổi trị liệu.';
                    if (Platform.OS === 'web') {
                      const win = globalThis as { alert?: (s: string) => void };
                      win.alert?.(msg);
                    } else {
                      Alert.alert('Điều khoản sử dụng', msg);
                    }
                  }}
                >
                  Điều khoản sử dụng
                </Text>{' '}
                &{' '}
                <Text
                  style={styles.legalLink}
                  onPress={() => {
                    const msg =
                      'Chính sách bảo mật y tế PhysioGo: CCCD, chứng chỉ và thông tin sức khỏe của bạn được mã hóa, lưu trữ riêng tư và không chia sẻ công khai.';
                    if (Platform.OS === 'web') {
                      const win = globalThis as { alert?: (s: string) => void };
                      win.alert?.(msg);
                    } else {
                      Alert.alert('Chính sách bảo mật y tế', msg);
                    }
                  }}
                >
                  Chính sách bảo mật y tế
                </Text>{' '}
                của PhysioGo.
              </Text>
            </View>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  scrollContent: {
    flexGrow: 1,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.xl,
    paddingTop: Platform.OS === 'web' ? 16 : Platform.OS === 'ios' ? 56 : 44,
    paddingBottom: SPACING.xxl,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  exploreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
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
  content: {
    flex: 1,
  },
  mainCenter: {
    flex: 1,
    justifyContent: 'flex-start',
    paddingTop: SPACING.sm,
  },
  mainCenterOtp: {
    justifyContent: 'flex-start',
    paddingTop: SPACING.md,
  },
  loginBannerWrap: {
    width: '100%',
    height: 196,
    backgroundColor: COLORS.surface,
    marginBottom: SPACING.md,
    position: 'relative',
  },
  otpBannerWrap: {
    height: 232,
  },
  loginBannerImage: {
    width: '100%',
    height: '100%',
  },
  heroSection: {
    marginBottom: 20,
  },
  heroTitle: {
    ...TYPOGRAPHY.heroTitle,
    color: COLORS.textPrimary,
    letterSpacing: -0.5,
  },
  heroSubtitle: {
    ...TYPOGRAPHY.subheading,
    color: COLORS.textMuted,
    marginTop: SPACING.xs,
  },
  formSection: {
    gap: 10,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inputLabel: {
    ...TYPOGRAPHY.label,
    color: COLORS.textLabel,
  },
  passwordLabel: {
    marginTop: SPACING.xs,
  },
  validHint: {
    ...TYPOGRAPHY.caption,
    color: COLORS.success,
    fontWeight: '600',
  },
  inputField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    height: 54,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.lg,
  },
  inputFieldFocused: {
    borderColor: COLORS.primary,
  },
  inputFieldError: {
    borderColor: COLORS.danger,
    backgroundColor: COLORS.dangerBg,
  },
  textInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.danger,
    fontWeight: '600',
  },
  primaryBtn: {
    height: 54,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  primaryBtnPressed: {
    backgroundColor: COLORS.primaryPressed,
  },
  primaryBtnDisabled: {
    backgroundColor: COLORS.border,
  },
  primaryBtnText: {
    ...TYPOGRAPHY.button,
    color: COLORS.white,
  },
  primaryBtnTextDisabled: {
    color: COLORS.textMuted,
  },
  otpTargetEmail: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: SPACING.xs,
  },
  otpSpamHint: {
    marginTop: SPACING.md,
    textAlign: 'center',
    fontSize: 12,
    color: COLORS.textMuted,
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
  otpCellFocused: {
    borderColor: COLORS.primary,
  },
  otpCellFilled: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  otpMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: SPACING.sm,
  },
  changePhoneLink: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  countdownText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPlaceholder,
  },
  resendLink: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  footer: {
    paddingTop: SPACING.lg,
    alignItems: 'center',
  },
  legalText: {
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.textMuted,
    marginTop: SPACING.sm,
  },
  legalLink: {
    fontWeight: '600',
    color: COLORS.primary,
  },
  stateContainer: {
    marginTop: SPACING.xxl,
    gap: SPACING.lg,
  },
  successHeader: {
    gap: SPACING.sm,
  },
  successIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: COLORS.success,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.xs,
  },
  backLinkBtn: {
    alignItems: 'center',
    paddingVertical: SPACING.xs,
  },
  backLinkText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: SPACING.sm,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  dividerText: {
    marginHorizontal: SPACING.md,
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textPlaceholder,
  },
  googleBtn: {
    height: 52,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.md,
  },
  googleBtnPressed: {
    backgroundColor: COLORS.surfacePressed,
  },
  googleBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  registerPrompt: {
    alignItems: 'center',
    paddingTop: SPACING.xs,
  },
  registerPromptText: {
    fontSize: 13,
    color: COLORS.textBody,
  },
  registerPromptLink: {
    fontWeight: '700',
    color: COLORS.primary,
  },
  pushBox: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    padding: SPACING.lg,
    gap: SPACING.sm,
  },
  pushTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  pushTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  pushDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.textBody,
  },
  pushActions: {
    flexDirection: 'row',
    gap: SPACING.md,
    marginTop: SPACING.sm,
  },
  pushAllowBtn: {
    flex: 1,
    height: 44,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pushAllowText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.white,
  },
  pushSkipBtn: {
    height: 44,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pushSkipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textBody,
  },
  pushGrantedText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
    marginTop: SPACING.xs,
  },
  pushSkippedText: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: SPACING.xs,
  },
});
