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

  const handleSelectRole = (role: UserRole, mode: 'LOGIN' | 'REGISTER') => {
    setSelectedRole(role);
    setScreen(mode);
  };

  const handleAuthSuccess = async (user: AuthUser) => {
    setAuthUser(user);
    if (user.role === 'EXPERT' || user.role === 'CLIENT') {
      setSelectedRole(user.role);
    }

    if (user.isNewUser) {
      setScreen('REGISTER');
      return;
    }

    try {
      const profile = await getUserProfile(user.accessToken);
      const isMarketplaceRole =
        user.role === 'CLIENT' || user.role === 'EXPERT';
      if (isMarketplaceRole && !profile.profileCompleted) {
        setScreen('REGISTER');
        return;
      }
    } catch {
      // Fall back to main shell if profile check temporarily fails
    }

    setScreen('MAIN');
  };

  const handleNavigateRegister = () => {
    setAuthUser(null);
    setScreen('REGISTER');
  };

  const handleLogout = () => {
    setAuthUser(null);
    setScreen('WELCOME');
  };

  return (
    <View style={styles.container}>
      {screen === 'WELCOME' && (
        <WelcomeRoleScreen
          onSelectRole={handleSelectRole}
          onBrowseGuests={() => {
            setAuthUser(null);
            setScreen('MAIN');
          }}
        />
      )}

      {screen === 'LOGIN' && (
        <LoginScreen
          selectedRole={selectedRole}
          onBack={() => setScreen('WELCOME')}
          onAuthSuccess={handleAuthSuccess}
          onNavigateRegister={handleNavigateRegister}
          onBrowseGuests={() => {
            setAuthUser(null);
            setScreen('MAIN');
          }}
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
            setScreen('MAIN');
          }}
        />
      )}

      {screen === 'MAIN' && (
        <MainAppShell
          authUser={authUser}
          initialTab="HOME"
          onLogout={handleLogout}
          onRequireAuth={() => setScreen('LOGIN')}
        />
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
});
