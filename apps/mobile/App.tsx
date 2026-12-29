import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { LoginScreen } from './src/screens/LoginScreen';
import { MainAppShell } from './src/screens/MainAppShell';
import { RegisterScreen } from './src/screens/RegisterScreen';
import {
  WelcomeRoleScreen,
  type UserRole,
} from './src/screens/WelcomeRoleScreen';
import { getUserProfile, type AuthUser } from './src/services/authApi';
import { COLORS } from './src/theme/tokens';

type ScreenMode = 'WELCOME' | 'LOGIN' | 'REGISTER' | 'MAIN';

export default function App() {
  const [screen, setScreen] = useState<ScreenMode>('WELCOME');
  const [selectedRole, setSelectedRole] = useState<UserRole>('CLIENT');
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [pendingAuthUser, setPendingAuthUser] = useState<AuthUser | null>(null);
  const [keepMainMounted, setKeepMainMounted] = useState(false);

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
    setScreen('REGISTER');
  };

  const handleLogout = () => {
    setAuthUser(null);
    setPendingAuthUser(null);
    setSelectedRole('CLIENT');
    setKeepMainMounted(false);
    setScreen('WELCOME');
  };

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
            if (finalUser) setAuthUser(finalUser);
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
  mainWrap: {
    flex: 1,
  },
  hidden: {
    display: 'none',
  },
});
