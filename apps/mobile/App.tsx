import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LoginScreen } from './src/screens/LoginScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { RegisterScreen } from './src/screens/RegisterScreen';
import {
  WelcomeRoleScreen,
  type UserRole,
} from './src/screens/WelcomeRoleScreen';
import type { AuthUser } from './src/services/authApi';
import { COLORS, RADII, SPACING } from './src/theme/tokens';

type ScreenMode = 'WELCOME' | 'LOGIN' | 'REGISTER' | 'PROFILE' | 'GUEST_HOME';

export default function App() {
  const [screen, setScreen] = useState<ScreenMode>('WELCOME');
  const [selectedRole, setSelectedRole] = useState<UserRole>('CLIENT');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);

  const handleSelectRole = (role: UserRole, mode: 'LOGIN' | 'REGISTER') => {
    setSelectedRole(role);
    setScreen(mode);
  };

  const handleAuthSuccess = (user: AuthUser) => {
    setAuthUser(user);
    setScreen(user.isNewUser ? 'REGISTER' : 'PROFILE');
  };

  const handleLogout = () => {
    setAuthUser(null);
    setScreen('WELCOME');
  };

  const handleNavigateRegister = () => {
    setAuthUser(null);
    setScreen('REGISTER');
  };

  return (
    <View style={styles.container}>
      {screen === 'WELCOME' && (
        <WelcomeRoleScreen
          onSelectRole={handleSelectRole}
          onBrowseGuests={() => setScreen('GUEST_HOME')}
        />
      )}

      {screen === 'LOGIN' && (
        <LoginScreen
          selectedRole={selectedRole}
          onBack={() => setScreen('WELCOME')}
          onAuthSuccess={handleAuthSuccess}
          onNavigateRegister={handleNavigateRegister}
          onBrowseGuests={() => setScreen('GUEST_HOME')}
        />
      )}

      {screen === 'REGISTER' && (
        <RegisterScreen
          initialRole={selectedRole}
          verifiedEmail={authUser?.email ?? ''}
          accessToken={authUser?.accessToken}
          onBack={() => setScreen('LOGIN')}
          onComplete={(user) => {
            if (user) setAuthUser(user);
            setScreen('PROFILE');
          }}
        />
      )}

      {screen === 'PROFILE' && authUser && (
        <ProfileScreen
          authUser={authUser}
          onBack={() => setScreen('GUEST_HOME')}
          onLogout={handleLogout}
        />
      )}

      {screen === 'GUEST_HOME' && (
        <View style={styles.guestBox}>
          <Text style={styles.guestTitle}>
            {selectedRole === 'EXPERT'
              ? 'Cổng đối tác Chuyên gia PhysioGo'
              : 'Khám phá Chuyên gia PhysioGo'}
          </Text>
          <Text style={styles.guestSub}>
            {authUser
              ? `Đã đăng nhập: ${authUser.email} (${authUser.role})`
              : 'Chế độ xem trước chưa đăng nhập.'}
          </Text>
          {authUser && (
            <TouchableOpacity
              style={styles.backBtn}
              onPress={() => setScreen('PROFILE')}
            >
              <Text style={styles.backBtnText}>Xem & Lưu hồ sơ cá nhân</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={authUser ? styles.secondaryBtn : styles.backBtn}
            onPress={() => setScreen('WELCOME')}
          >
            <Text
              style={authUser ? styles.secondaryBtnText : styles.backBtnText}
            >
              ← Quay lại màn hình chính
            </Text>
          </TouchableOpacity>
        </View>
      )}

      <StatusBar style="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  guestBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.xxl,
    gap: SPACING.sm,
  },
  guestTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  guestSub: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  backBtn: {
    marginTop: SPACING.md,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
  },
  backBtnText: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '600',
  },
  secondaryBtn: {
    marginTop: SPACING.xs,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  secondaryBtnText: {
    color: COLORS.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
});
