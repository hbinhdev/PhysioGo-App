import React, { useEffect, useState } from 'react';
import {
  BackHandler,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AuthUser } from '../services/authApi';
import { COLORS, SPACING } from '../theme/tokens';
import { AvailabilityScreen } from './AvailabilityScreen';
import { ExpertDetailScreen } from './ExpertDetailScreen';
import { ExpertDashboardScreen } from './ExpertDashboardScreen';
import { ExpertServicesScreen } from './ExpertServicesScreen';
import { HomeScreen } from './HomeScreen';
import { ProfileScreen } from './ProfileScreen';
import {
  DEFAULT_LOCATION,
  type SelectedLocation,
} from '../constants/locations';
import type { BookingServiceMode } from '../services/expertsApi';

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
  isVisible?: boolean;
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
  isVisible = true,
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
  const [lastBrowseTab, setLastBrowseTab] = useState<'HOME' | 'EXPERTS'>(
    defaultTab === 'EXPERTS' ? 'EXPERTS' : 'HOME'
  );
  const [location, setLocation] = useState<SelectedLocation>(DEFAULT_LOCATION);
  const [selectedExpert, setSelectedExpert] = useState<{
    id: string;
    serviceMode: BookingServiceMode;
  } | null>(null);
  const visibleTabs = isExpert ? EXPERT_TABS : CLIENT_TABS;

  useEffect(() => {
    if (isExpert) {
      setSelectedExpert(null);
      setActiveTab((prev) =>
        prev === 'SERVICES' || prev === 'AVAILABILITY' || prev === 'PROFILE'
          ? prev
          : 'EXPERT_HOME'
      );
    }
  }, [isExpert]);

  useEffect(() => {
    if (Platform.OS === 'web' || !isVisible || isExpert || !selectedExpert) {
      return;
    }
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setSelectedExpert(null);
      return true;
    });
    return () => sub.remove();
  }, [isVisible, isExpert, selectedExpert]);

  return (
    <View style={styles.root}>
      <View
        style={[
          styles.body,
          !isExpert && selectedExpert ? styles.hidden : null,
        ]}
      >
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
        ) : (
          <>
            <View
              style={[
                styles.body,
                activeTab === 'PROFILE' && authUser ? styles.hidden : null,
              ]}
            >
              <HomeScreen
                mode={
                  activeTab === 'HOME' || activeTab === 'EXPERTS'
                    ? activeTab
                    : lastBrowseTab
                }
                authUser={authUser}
                location={location}
                onChangeLocation={setLocation}
                onOpenExpertsTab={() => {
                  setLastBrowseTab('EXPERTS');
                  setActiveTab('EXPERTS');
                }}
                onOpenProfileTab={() => setActiveTab('PROFILE')}
                onRequireAuth={onRequireAuth}
                onSelectExpert={(expertId, context) =>
                  setSelectedExpert({
                    id: expertId,
                    serviceMode: context.serviceMode,
                  })
                }
              />
            </View>
            {activeTab === 'PROFILE' && authUser && (
              <ProfileScreen authUser={authUser} onLogout={onLogout} />
            )}
          </>
        )}
      </View>

      {!isExpert && selectedExpert && (
        <View style={styles.detailOverlay}>
          <ExpertDetailScreen
            expertId={selectedExpert.id}
            initialServiceMode={selectedExpert.serviceMode}
            location={location}
            onChangeLocation={setLocation}
            isAuthenticated={Boolean(authUser)}
            onRequireAuth={onRequireAuth}
            onBack={() => setSelectedExpert(null)}
          />
        </View>
      )}

      {(!selectedExpert || isExpert) && (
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
                if (tab.key === 'HOME' || tab.key === 'EXPERTS') {
                  setLastBrowseTab(tab.key);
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
      )}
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
  hidden: {
    display: 'none',
  },
  detailOverlay: {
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
