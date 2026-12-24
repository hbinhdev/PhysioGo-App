import React, { useMemo, useState } from 'react';
import {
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
import type { AuthUser } from '../services/authApi';
import { COLORS, RADII, SPACING } from '../theme/tokens';

interface HomeScreenProps {
  mode: 'HOME' | 'EXPERTS';
  authUser: AuthUser | null;
  onOpenExpertsTab: () => void;
  onOpenProfileTab?: () => void;
  onRequireAuth?: () => void;
}

interface SpecialistItem {
  id: string;
  name: string;
  initials: string;
  title: string;
  tier: 'PHYSIOTHERAPY' | 'STRETCHING';
  years: number;
  district: string;
  serviceMode: 'Tại nhà & Phòng' | 'Tại nhà' | 'Tại phòng';
  rating: string;
  pricePerSession: string;
}

const SPECIALISTS: SpecialistItem[] = [
  {
    id: 'sp-1',
    name: 'BS. Nguyễn Minh Khoa',
    initials: 'MK',
    title: 'Cử nhân Vật lý trị liệu - Phục hồi cột sống',
    tier: 'PHYSIOTHERAPY',
    years: 6,
    district: 'Quận Hải Châu, Đà Nẵng',
    serviceMode: 'Tại nhà & Phòng',
    rating: '4.9',
    pricePerSession: '350.000đ',
  },
  {
    id: 'sp-2',
    name: 'KTV. Trần Thảo Vy',
    initials: 'TV',
    title: 'Chuyên gia Giãn cơ thể thao & Cổ vai gáy',
    tier: 'STRETCHING',
    years: 4,
    district: 'Quận Sơn Trà, Đà Nẵng',
    serviceMode: 'Tại nhà',
    rating: '4.8',
    pricePerSession: '260.000đ',
  },
  {
    id: 'sp-3',
    name: 'ThS. Lê Hoàng Nam',
    initials: 'HN',
    title: 'Phục hồi chức năng sau chấn thương thể thao',
    tier: 'PHYSIOTHERAPY',
    years: 8,
    district: 'Quận Thanh Khê, Đà Nẵng',
    serviceMode: 'Tại nhà & Phòng',
    rating: '5.0',
    pricePerSession: '420.000đ',
  },
  {
    id: 'sp-4',
    name: 'KTV. Phạm Quốc Bảo',
    initials: 'QB',
    title: 'Giãn cơ chuyên sâu & Nắn chỉnh tư thế',
    tier: 'STRETCHING',
    years: 3,
    district: 'Quận Ngũ Hành Sơn, Đà Nẵng',
    serviceMode: 'Tại nhà',
    rating: '4.8',
    pricePerSession: '240.000đ',
  },
];

export function HomeScreen({
  mode,
  authUser,
  onOpenExpertsTab,
  onOpenProfileTab,
  onRequireAuth,
}: HomeScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<
    'ALL' | 'PHYSIOTHERAPY' | 'STRETCHING'
  >('ALL');
  const [selectedSpecialist, setSelectedSpecialist] = useState<string | null>(
    null
  );

  const filteredSpecialists = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SPECIALISTS.filter((item) => {
      if (tierFilter !== 'ALL' && item.tier !== tierFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.district.toLowerCase().includes(q)
      );
    });
  }, [searchQuery, tierFilter]);

  const greetingName = authUser
    ? authUser.email.split('@')[0]
    : 'Khách ghé thăm';

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.greetingLabel}>
            {mode === 'HOME' ? `Xin chào, ${greetingName}` : 'Đội ngũ chuyên gia'}
          </Text>
          <View style={styles.locationRow}>
            <Ionicons
              name="location-sharp"
              size={14}
              color={COLORS.primary}
            />
            <Text style={styles.locationText}>Đà Nẵng · Chăm sóc tại nhà</Text>
          </View>
        </View>

        {authUser ? (
          <TouchableOpacity
            onPress={onOpenProfileTab}
            style={styles.avatarBtn}
            accessibilityLabel="Mở hồ sơ"
          >
            <Ionicons name="person" size={18} color={COLORS.primary} />
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={onRequireAuth} style={styles.loginPill}>
            <Text style={styles.loginPillText}>Đăng nhập</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Search Bar */}
        <View style={styles.searchWrap}>
          <Ionicons
            name="search-outline"
            size={18}
            color={COLORS.textMuted}
          />
          <TextInput
            style={styles.searchInput}
            placeholder="Tìm chuyên gia, đau cổ vai gáy, quận..."
            placeholderTextColor={COLORS.textPlaceholder}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons
                name="close-circle"
                size={18}
                color={COLORS.textPlaceholder}
              />
            </TouchableOpacity>
          )}
        </View>

        {mode === 'HOME' && (
          <>
            {/* Hero Banner */}
            <View style={styles.heroBanner}>
              <View style={styles.heroContent}>
                <View style={styles.heroBadge}>
                  <Text style={styles.heroBadgeText}>100% XÁC THỰC Y KHOA</Text>
                </View>
                <Text style={styles.heroTitle}>
                  Đặt lịch trị liệu & giãn cơ tại nhà
                </Text>
                <Text style={styles.heroSub}>
                  Chọn chuyên gia phù hợp khu vực Đà Nẵng, theo dõi lộ trình phục
                  hồi an toàn.
                </Text>
                <Pressable
                  onPress={onOpenExpertsTab}
                  style={({ pressed }) => [
                    styles.heroBtn,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.heroBtnText}>Tìm chuyên gia ngay</Text>
                  <Ionicons
                    name="arrow-forward"
                    size={15}
                    color={COLORS.primary}
                  />
                </Pressable>
              </View>
            </View>

            {/* Service Categories */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Dịch vụ phổ biến</Text>
            </View>
            <View style={styles.categoryRow}>
              <Pressable
                onPress={() => {
                  setTierFilter('STRETCHING');
                  onOpenExpertsTab();
                }}
                style={({ pressed }) => [
                  styles.categoryCard,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.categoryIcon}>
                  <Ionicons
                    name="body-outline"
                    size={22}
                    color={COLORS.primary}
                  />
                </View>
                <Text style={styles.categoryTitle}>Giãn cơ thể thao</Text>
                <Text style={styles.categorySub}>
                  Giảm mỏi cổ vai gáy, thư giãn cơ sâu
                </Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  setTierFilter('PHYSIOTHERAPY');
                  onOpenExpertsTab();
                }}
                style={({ pressed }) => [
                  styles.categoryCard,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.categoryIcon}>
                  <Ionicons
                    name="medkit-outline"
                    size={22}
                    color={COLORS.primary}
                  />
                </View>
                <Text style={styles.categoryTitle}>Vật lý trị liệu</Text>
                <Text style={styles.categorySub}>
                  Phục hồi chấn thương, cột sống chuẩn y khoa
                </Text>
              </Pressable>
            </View>
          </>
        )}

        {/* Filter Chips */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>
            {mode === 'HOME'
              ? 'Chuyên gia đề xuất'
              : `Tất cả chuyên gia (${filteredSpecialists.length})`}
          </Text>
          {mode === 'HOME' && (
            <TouchableOpacity onPress={onOpenExpertsTab}>
              <Text style={styles.seeAllText}>Xem tất cả →</Text>
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {(
            [
              { key: 'ALL', label: 'Tất cả' },
              { key: 'PHYSIOTHERAPY', label: 'Vật lý trị liệu' },
              { key: 'STRETCHING', label: 'Giãn cơ' },
            ] as const
          ).map((chip) => {
            const active = tierFilter === chip.key;
            return (
              <Pressable
                key={chip.key}
                onPress={() => setTierFilter(chip.key)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text
                  style={[
                    styles.filterChipText,
                    active && styles.filterChipTextActive,
                  ]}
                >
                  {chip.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Specialist Cards */}
        <View style={styles.listSection}>
          {filteredSpecialists.map((item) => {
            const isSelected = selectedSpecialist === item.id;
            return (
              <View key={item.id} style={styles.expertCard}>
                <View style={styles.expertTop}>
                  <View style={styles.expertAvatar}>
                    <Text style={styles.expertInitials}>{item.initials}</Text>
                  </View>
                  <View style={styles.expertInfo}>
                    <View style={styles.expertNameRow}>
                      <Text style={styles.expertName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <Ionicons
                        name="checkmark-circle"
                        size={15}
                        color={COLORS.primary}
                      />
                    </View>
                    <Text style={styles.expertTitle} numberOfLines={2}>
                      {item.title}
                    </Text>
                    <View style={styles.metaRow}>
                      <Text style={styles.metaChip}>
                        ★ {item.rating} · {item.years} năm KN
                      </Text>
                      <Text style={styles.metaDot}>•</Text>
                      <Text style={styles.metaText}>{item.serviceMode}</Text>
                    </View>
                  </View>
                </View>

                <View style={styles.expertFooter}>
                  <View>
                    <Text style={styles.districtText}>{item.district}</Text>
                    <Text style={styles.priceText}>
                      {item.pricePerSession}{' '}
                      <Text style={styles.priceUnit}>/ buổi</Text>
                    </Text>
                  </View>

                  <Pressable
                    onPress={() => {
                      if (!authUser && onRequireAuth) {
                        onRequireAuth();
                        return;
                      }
                      setSelectedSpecialist(isSelected ? null : item.id);
                    }}
                    style={({ pressed }) => [
                      styles.bookBtn,
                      isSelected && styles.bookBtnDone,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.bookBtnText,
                        isSelected && styles.bookBtnTextDone,
                      ]}
                    >
                      {isSelected ? 'Đã lưu quan tâm' : 'Đặt lịch'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}

          {filteredSpecialists.length === 0 && (
            <View style={styles.emptyBox}>
              <Ionicons
                name="search-outline"
                size={28}
                color={COLORS.textPlaceholder}
              />
              <Text style={styles.emptyTitle}>
                Không tìm thấy chuyên gia phù hợp
              </Text>
              <Text style={styles.emptySub}>
                Thử đổi từ khóa tìm kiếm hoặc chọn bộ lọc Tất cả.
              </Text>
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'ios' ? 56 : 40,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceTrack,
  },
  headerLeft: {
    flex: 1,
    gap: 3,
  },
  greetingLabel: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationText: {
    fontSize: 12.5,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
  avatarBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginPill: {
    paddingHorizontal: SPACING.md,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.primary,
  },
  loginPillText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.white,
  },
  scrollContent: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  searchWrap: {
    height: 48,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 14.5,
    color: COLORS.textPrimary,
  },
  heroBanner: {
    borderRadius: RADII.lg,
    backgroundColor: COLORS.primary,
    padding: SPACING.lg + 2,
  },
  heroContent: {
    gap: SPACING.sm,
  },
  heroBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  heroBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.white,
    letterSpacing: 0.4,
  },
  heroTitle: {
    fontSize: 19,
    lineHeight: 25,
    fontWeight: '800',
    color: COLORS.white,
  },
  heroSub: {
    fontSize: 13,
    lineHeight: 18,
    color: 'rgba(255,255,255,0.88)',
  },
  heroBtn: {
    alignSelf: 'flex-start',
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.white,
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: 9,
    borderRadius: RADII.md,
  },
  heroBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.primary,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  seeAllText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primary,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  categoryCard: {
    flex: 1,
    padding: SPACING.md + 2,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    gap: 6,
  },
  categoryIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  categorySub: {
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.textMuted,
  },
  filterRow: {
    gap: SPACING.sm,
  },
  filterChip: {
    paddingHorizontal: SPACING.md + 2,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
  },
  filterChipActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  filterChipTextActive: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  listSection: {
    gap: SPACING.md,
  },
  expertCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    padding: SPACING.md + 2,
    gap: SPACING.md,
  },
  expertTop: {
    flexDirection: 'row',
    gap: SPACING.md,
  },
  expertAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expertInitials: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  expertInfo: {
    flex: 1,
    gap: 3,
  },
  expertNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  expertName: {
    fontSize: 15.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flexShrink: 1,
  },
  expertTitle: {
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textSecondary,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  metaChip: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  metaDot: {
    fontSize: 12,
    color: COLORS.textPlaceholder,
  },
  metaText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  expertFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
  },
  districtText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  priceText: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  priceUnit: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
  bookBtn: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: 10,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
  },
  bookBtnDone: {
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  bookBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.white,
  },
  bookBtnTextDone: {
    color: COLORS.primaryDark,
  },
  emptyBox: {
    alignItems: 'center',
    paddingVertical: SPACING.xxl,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  emptySub: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
});

