import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AuthUser } from '../services/authApi';
import { COLORS, SPACING } from '../theme/tokens';
import { AvailabilityScreen } from './AvailabilityScreen';
import { ExpertDashboardScreen } from './ExpertDashboardScreen';
import { ExpertServicesScreen } from './ExpertServicesScreen';
import { HomeScreen } from './HomeScreen';
import { ProfileScreen } from './ProfileScreen';

export type MainTab =
  | 'HOME'
  | 'EXPERTS'
  | 'EXPERT_HOME'
  | 'SERVICES'
  | 'AVAILABILITY'
  | 'PROFILE';

interface MainAppShellProps {
  authUser: AuthUser | null;
  initialTab?: MainTab;
  onLogout: () => void;
  onRequireAuth: () => void;
}

const CLIENT_TABS: Array<{
  key: MainTab;
  label: string;
  activeIcon: React.ComponentProps<typeof Ionicons>['name'];
  inactiveIcon: React.ComponentProps<typeof Ionicons>['name'];
}> = [
  {
    key: 'HOME',
    label: 'Trang chủ',
    activeIcon: 'home',
    inactiveIcon: 'home-outline',
  },
  {
    key: 'EXPERTS',
    label: 'Chuyên gia',
    activeIcon: 'medkit',
    inactiveIcon: 'medkit-outline',
  },
  {
    key: 'PROFILE',
    label: 'Hồ sơ',
    activeIcon: 'person',
    inactiveIcon: 'person-outline',
  },
];

const EXPERT_TABS: Array<{
  key: MainTab;
  label: string;
  activeIcon: React.ComponentProps<typeof Ionicons>['name'];
  inactiveIcon: React.ComponentProps<typeof Ionicons>['name'];
}> = [
  {
    key: 'EXPERT_HOME',
    label: 'Tổng quan',
    activeIcon: 'grid',
    inactiveIcon: 'grid-outline',
  },
  {
    key: 'SERVICES',
    label: 'Dịch vụ',
    activeIcon: 'pricetags',
    inactiveIcon: 'pricetags-outline',
  },
  {
    key: 'AVAILABILITY',
    label: 'Lịch làm',
    activeIcon: 'calendar',
    inactiveIcon: 'calendar-outline',
  },
  {
    key: 'PROFILE',
    label: 'Hồ sơ',
    activeIcon: 'person',
    inactiveIcon: 'person-outline',
  },
];

export function MainAppShell({
  authUser,
  initialTab,
  onLogout,
  onRequireAuth,
}: MainAppShellProps) {
  const isExpert =
    authUser?.role === 'EXPERT' || authUser?.role === 'PROVIDER';
  const defaultTab: MainTab = isExpert
    ? initialTab === 'SERVICES' ||
      initialTab === 'AVAILABILITY' ||
      initialTab === 'PROFILE'
      ? initialTab
      : 'EXPERT_HOME'
    : initialTab === 'EXPERTS' || initialTab === 'PROFILE'
      ? initialTab
      : 'HOME';

  const [activeTab, setActiveTab] = useState<MainTab>(defaultTab);
  const visibleTabs = isExpert ? EXPERT_TABS : CLIENT_TABS;

  return (
    <View style={styles.root}>
      <View style={styles.body}>
        {isExpert && authUser ? (
          activeTab === 'SERVICES' ? (
            <ExpertServicesScreen authUser={authUser} />
          ) : activeTab === 'AVAILABILITY' ? (
            <AvailabilityScreen authUser={authUser} />
          ) : activeTab === 'PROFILE' ? (
            <ProfileScreen
              authUser={authUser}
              onOpenAvailability={() => setActiveTab('AVAILABILITY')}
              onOpenServices={() => setActiveTab('SERVICES')}
              onLogout={onLogout}
            />
          ) : (
            <ExpertDashboardScreen
              authUser={authUser}
              onOpenAvailability={() => setActiveTab('AVAILABILITY')}
              onOpenServices={() => setActiveTab('SERVICES')}
              onOpenProfile={() => setActiveTab('PROFILE')}
            />
          )
        ) : activeTab === 'PROFILE' && authUser ? (
          <ProfileScreen authUser={authUser} onLogout={onLogout} />
        ) : (
          <HomeScreen
            mode={activeTab === 'EXPERTS' ? 'EXPERTS' : 'HOME'}
            authUser={authUser}
            onOpenExpertsTab={() => setActiveTab('EXPERTS')}
            onOpenProfileTab={() => setActiveTab('PROFILE')}
            onRequireAuth={onRequireAuth}
          />
        )}
      </View>

      <View style={styles.tabBar}>
        {visibleTabs.map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => {
                if (tab.key === 'PROFILE' && !authUser) {
                  onRequireAuth();
                  return;
                }
                setActiveTab(tab.key);
              }}
              style={styles.tabItem}
              accessibilityRole="tab"
              accessibilityState={{ selected: isActive }}
            >
              <Ionicons
                name={isActive ? tab.activeIcon : tab.inactiveIcon}
                size={21}
                color={isActive ? COLORS.primary : COLORS.textMuted}
              />
              <Text
                style={[styles.tabLabel, isActive && styles.tabLabelActive]}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  body: {
    flex: 1,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
    paddingTop: SPACING.sm,
    paddingBottom: Platform.OS === 'ios' ? 26 : SPACING.md,
    paddingHorizontal: SPACING.md,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 4,
  },
  tabLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  tabLabelActive: {
    color: COLORS.primary,
    fontWeight: '700',
  },
});
