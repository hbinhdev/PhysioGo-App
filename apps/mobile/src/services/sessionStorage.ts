import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { AuthUser } from './authApi';

const SESSION_KEY = 'physiogo_auth_session';

export async function saveAuthSession(user: AuthUser): Promise<void> {
  if (!user.accessToken) return;
  const serialized = JSON.stringify(user);
  try {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.setItem(SESSION_KEY, serialized);
      return;
    }
    await SecureStore.setItemAsync(SESSION_KEY, serialized);
  } catch {
    // Ignore storage write errors
  }
}

export async function loadAuthSession(): Promise<AuthUser | null> {
  try {
    const raw =
      Platform.OS === 'web'
        ? (globalThis.localStorage?.getItem(SESSION_KEY) ?? null)
        : await SecureStore.getItemAsync(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthUser>;
    if (!parsed?.id || !parsed?.email || !parsed?.accessToken) {
      return null;
    }
    return parsed as AuthUser;
  } catch {
    return null;
  }
}

export async function clearAuthSession(): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      globalThis.localStorage?.removeItem(SESSION_KEY);
      return;
    }
    await SecureStore.deleteItemAsync(SESSION_KEY);
  } catch {
    // Ignore storage delete errors
  }
}

