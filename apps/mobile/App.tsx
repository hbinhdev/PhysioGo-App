import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { LoginScreen } from './src/screens/LoginScreen';
import { MainAppShell } from './src/screens/MainAppShell';
import { RegisterScreen } from './src/screens/RegisterScreen';
import {
  WelcomeRoleScreen,
  type UserRole,
} from './src/screens/WelcomeRoleScreen';
import {
  ApiError,
  getUserProfile,
  logoutSession,
  setSessionRefreshedHandler,
  type AuthUser,
} from './src/services/authApi';
import {
  clearAuthSession,
  loadAuthSession,
  saveAuthSession,
} from './src/services/sessionStorage';
import { COLORS } from './src/theme/tokens';

type ScreenMode = 'WELCOME' | 'LOGIN' | 'REGISTER' | 'MAIN';

export default function App() {
  const [screen, setScreen] = useState<ScreenMode>('WELCOME');
  const [restoringSession, setRestoringSession] = useState(true);
  const [selectedRole, setSelectedRole] = useState<UserRole>('CLIENT');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [pendingAuthUser, setPendingAuthUser] = useState<AuthUser | null>(null);
  const [keepMainMounted, setKeepMainMounted] = useState(false);

  useEffect(() => {
    setSessionRefreshedHandler((next) => {
      if (next) {
        setAuthUser(next);
      } else {
        setAuthUser(null);
        setPendingAuthUser(null);
        setKeepMainMounted(false);
        setScreen('WELCOME');
      }
    });
    return () => setSessionRefreshedHandler(null);
  }, []);

  useEffect(() => {
    let active = true;

    async function restoreSession() {
      const stored = await loadAuthSession();
      if (!active) return;

      if (!stored?.accessToken) {
        setRestoringSession(false);
        return;
      }

      if (stored.role === 'EXPERT' || stored.role === 'CLIENT') {
        setSelectedRole(stored.role);
      }

      try {
        const profile = await getUserProfile(stored.accessToken);
        if (!active) return;
        const isMarketplaceRole =
          stored.role === 'CLIENT' || stored.role === 'EXPERT';
        if (isMarketplaceRole && !profile.profileCompleted) {
          setPendingAuthUser(stored);
          setScreen('REGISTER');
        } else {
          setAuthUser(stored);
          setScreen('MAIN');
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          await clearAuthSession();
        } else {
          setAuthUser(stored);
          setScreen('MAIN');
        }
      } finally {
        if (active) setRestoringSession(false);
      }
    }

    void restoreSession();
    return () => {
      active = false;
    };
  }, []);

  const handleSelectRole = (role: UserRole, mode: 'LOGIN' | 'REGISTER') => {
    setSelectedRole(role);
    setPendingAuthUser(null);
    setKeepMainMounted(false);
    setScreen(mode);
  };

  const handleAuthSuccess = async (user: AuthUser) => {
    if (user.role === 'EXPERT' || user.role === 'CLIENT') {
      setSelectedRole(user.role);
    }

    await saveAuthSession(user);

    if (user.isNewUser) {
      setPendingAuthUser(user);
      setScreen('REGISTER');
      return;
    }

    try {
      const profile = await getUserProfile(user.accessToken);
      const isMarketplaceRole =
        user.role === 'CLIENT' || user.role === 'EXPERT';
      if (isMarketplaceRole && !profile.profileCompleted) {
        setPendingAuthUser(user);
        setScreen('REGISTER');
        return;
      }
    } catch {
      // Fall back to main shell if profile check temporarily fails
    }

    setPendingAuthUser(null);
    setAuthUser(user);
    setScreen('MAIN');
  };

  const handleNavigateRegister = () => {
    setAuthUser(null);
    setPendingAuthUser(null);
    void clearAuthSession();
    setScreen('REGISTER');
  };

  const handleLogout = () => {
    const current = authUser ?? pendingAuthUser;
    setAuthUser(null);
    setPendingAuthUser(null);
    setSelectedRole('CLIENT');
    setKeepMainMounted(false);
    void logoutSession(current?.accessToken, current?.refreshToken);
    setScreen('WELCOME');
  };

  if (restoringSession) {
    return (
      <View style={styles.loadingWrap}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <StatusBar style="dark" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {screen === 'WELCOME' && (
        <WelcomeRoleScreen
          onSelectRole={handleSelectRole}
          onBrowseGuests={() => {
            setAuthUser(null);
            setPendingAuthUser(null);
            setSelectedRole('CLIENT');
            setKeepMainMounted(true);
            setScreen('MAIN');
          }}
        />
      )}

      {screen === 'LOGIN' && (
        <LoginScreen
          selectedRole={selectedRole}
          onBack={() => setScreen(keepMainMounted ? 'MAIN' : 'WELCOME')}
          onAuthSuccess={handleAuthSuccess}
          onNavigateRegister={handleNavigateRegister}
          onBrowseGuests={() => {
            setAuthUser(null);
            setPendingAuthUser(null);
            setSelectedRole('CLIENT');
            setKeepMainMounted(true);
            setScreen('MAIN');
          }}
        />
      )}

      {screen === 'REGISTER' && (
        <RegisterScreen
          initialRole={selectedRole}
          verifiedEmail={pendingAuthUser?.email ?? ''}
          accessToken={pendingAuthUser?.accessToken}
          onBack={() => {
            setPendingAuthUser(null);
            setScreen('LOGIN');
          }}
          onComplete={(user) => {
            const finalUser = user ?? pendingAuthUser;
            if (finalUser) {
              setAuthUser(finalUser);
              void saveAuthSession(finalUser);
            }
            setPendingAuthUser(null);
            setKeepMainMounted(true);
            setScreen('MAIN');
          }}
        />
      )}

      {(screen === 'MAIN' || keepMainMounted) && (
        <View
          style={[
            styles.mainWrap,
            screen !== 'MAIN' ? styles.hidden : null,
          ]}
        >
          <MainAppShell
            authUser={authUser}
            initialTab="HOME"
            isVisible={screen === 'MAIN'}
            onLogout={handleLogout}
            onRequireAuth={() => {
              setKeepMainMounted(true);
              setScreen('LOGIN');
            }}
          />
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
  loadingWrap: {
    flex: 1,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainWrap: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
});
