import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ApiError,
  createServicePackage,
  deleteServicePackage,
  getMyServiceCatalog,
  updateServicePackage,
  type AuthUser,
  type ExpertServiceCatalogResponse,
  type ExpertServicePackage,
  type SpecialtyTier,
} from '../services/authApi';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface ExpertServicesScreenProps {
  authUser: AuthUser;
  onBack?: () => void;
}

const SPECIALTY_LABELS: Record<SpecialtyTier, string> = {
  STRETCHING: 'Giãn cơ',
  PHYSIOTHERAPY: 'VLTL / Nắn chỉnh',
};

function formatVnd(amount: number): string {
  return `${formatMoneyInput(String(amount))}đ`;
}

function formatMoneyInput(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return '';
  const normalized = digits.replace(/^0+(?=\d)/, '');
  return normalized.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function ExpertServicesScreen({
  authUser,
  onBack,
}: ExpertServicesScreenProps) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<ExpertServiceCatalogResponse | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  const [modalVisible, setModalVisible] = useState(false);
  const [editingPkg, setEditingPkg] = useState<ExpertServicePackage | null>(
    null
  );
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [durationText, setDurationText] = useState('60');
  const [clinicPriceText, setClinicPriceText] = useState('');
  const [homePriceText, setHomePriceText] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);

  const loadCatalog = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const data = await getMyServiceCatalog(authUser.accessToken);
        setCatalog(data);
      } catch (err) {
        setError(
          err instanceof ApiError
            ? err.message
            : 'Không thể tải danh mục gói dịch vụ.'
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authUser.accessToken]
  );

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  const isApproved = catalog?.verificationStatus === 'APPROVED';
  const approvedTier = catalog?.approvedSpecialtyTier ?? null;
  const acceptsHome = catalog?.acceptsHome ?? true;
  const acceptsClinic = catalog?.acceptsClinic ?? true;
  const showClinicInput =
    acceptsClinic || (editingPkg != null && editingPkg.clinicPriceVnd != null);
  const showHomeInput =
    acceptsHome || (editingPkg != null && editingPkg.homePriceVnd != null);

  const openCreateModal = () => {
    setEditingPkg(null);
    setName('');
    setDescription('');
    setDurationText('60');
    setClinicPriceText('');
    setHomePriceText('');
    setModalError(null);
    setModalVisible(true);
  };

  const openEditModal = (pkg: ExpertServicePackage) => {
    setEditingPkg(pkg);
    setName(pkg.name);
    setDescription(pkg.description ?? '');
    setDurationText(String(pkg.durationMinutes));
    setClinicPriceText(
      pkg.clinicPriceVnd != null
        ? formatMoneyInput(String(pkg.clinicPriceVnd))
        : ''
    );
    setHomePriceText(
      pkg.homePriceVnd != null
        ? formatMoneyInput(String(pkg.homePriceVnd))
        : ''
    );
    setModalError(null);
    setModalVisible(true);
  };

  const parsePriceInput = (raw: string): number | null => {
    const digits = raw.replace(/[^0-9]/g, '');
    if (!digits) return null;
    const parsed = Number.parseInt(digits, 10);
    if (Number.isNaN(parsed) || parsed <= 0) return null;
    return parsed;
  };

  const handleSavePackage = async () => {
    setModalError(null);
    const trimmedName = name.trim();
    if (trimmedName.length < 3) {
      setModalError('Tên gói dịch vụ phải có ít nhất 3 ký tự.');
      return;
    }

    const durationMinutes = Number.parseInt(durationText.trim(), 10);
    if (
      Number.isNaN(durationMinutes) ||
      durationMinutes < 15 ||
      durationMinutes > 240
    ) {
      setModalError('Thời lượng buổi tập phải từ 15 đến 240 phút.');
      return;
    }

    const clinicPriceVnd = showClinicInput
      ? parsePriceInput(clinicPriceText)
      : null;
    const homePriceVnd = showHomeInput ? parsePriceInput(homePriceText) : null;

    if (clinicPriceVnd === null && homePriceVnd === null) {
      setModalError(
        showClinicInput && showHomeInput
          ? 'Vui lòng nhập ít nhất một mức giá (Tại phòng hoặc Tại nhà).'
          : showClinicInput
            ? 'Vui lòng nhập giá Tại phòng.'
            : 'Vui lòng nhập giá Tại nhà.'
      );
      return;
    }

    if (
      clinicPriceVnd !== null &&
      (clinicPriceVnd < 10000 || clinicPriceVnd > 10000000)
    ) {
      setModalError('Giá tại phòng phải từ 10.000đ đến 10.000.000đ (hoặc 0 nếu không nhận).');
      return;
    }

    if (
      homePriceVnd !== null &&
      (homePriceVnd < 10000 || homePriceVnd > 10000000)
    ) {
      setModalError('Giá tại nhà phải từ 10.000đ đến 10.000.000đ (hoặc 0 nếu không nhận).');
      return;
    }

    setSaving(true);
    try {
      if (editingPkg) {
        const updated = await updateServicePackage(
          editingPkg.id,
          {
            name: trimmedName,
            description: description.trim(),
            durationMinutes,
            clinicPriceVnd,
            homePriceVnd,
          },
          authUser.accessToken
        );
        setCatalog((prev) =>
          prev
            ? {
                ...prev,
                items: prev.items.map((item) =>
                  item.id === updated.id ? updated : item
                ),
              }
            : prev
        );
      } else {
        const created = await createServicePackage(
          {
            name: trimmedName,
            description: description.trim() || undefined,
            specialtyTier: approvedTier ?? undefined,
            durationMinutes,
            clinicPriceVnd,
            homePriceVnd,
          },
          authUser.accessToken
        );
        setCatalog((prev) =>
          prev ? { ...prev, items: [created, ...prev.items] } : prev
        );
      }
      setModalVisible(false);
    } catch (err) {
      setModalError(
        err instanceof ApiError ? err.message : 'Không thể lưu gói dịch vụ.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (pkg: ExpertServicePackage) => {
    if (togglingId) return;
    setTogglingId(pkg.id);
    try {
      const updated = await updateServicePackage(
        pkg.id,
        { isActive: !pkg.isActive },
        authUser.accessToken
      );
      setCatalog((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.map((item) =>
                item.id === updated.id ? updated : item
              ),
            }
          : prev
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể cập nhật trạng thái gói.'
      );
    } finally {
      setTogglingId(null);
    }
  };

  const executeDelete = async (pkg: ExpertServicePackage) => {
    try {
      await deleteServicePackage(pkg.id, authUser.accessToken);
      setCatalog((prev) =>
        prev
          ? {
              ...prev,
              items: prev.items.filter((i) => i.id !== pkg.id),
            }
          : prev
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không thể xóa gói dịch vụ.'
      );
    }
  };

  const confirmDelete = (pkg: ExpertServicePackage) => {
    if (Platform.OS === 'web') {
      const win = globalThis as { confirm?: (msg: string) => boolean };
      if (
        typeof win.confirm === 'function' &&
        win.confirm(`Bạn chắc chắn muốn xóa gói "${pkg.name}"?`)
      ) {
        void executeDelete(pkg);
      }
      return;
    }
    Alert.alert(
      'Xóa gói dịch vụ',
      `Bạn chắc chắn muốn xóa gói "${pkg.name}"?`,
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa',
          style: 'destructive',
          onPress: () => {
            void executeDelete(pkg);
          },
        },
      ]
    );
  };

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.topBar}>
        {onBack ? (
          <TouchableOpacity onPress={onBack} style={styles.iconBtn}>
            <Ionicons name="arrow-back" size={20} color={COLORS.textPrimary} />
          </TouchableOpacity>
        ) : (
          <View style={styles.iconSpacer} />
        )}
        <Text style={styles.topTitle}>Gói dịch vụ cá nhân</Text>
        <View style={styles.iconSpacer} />
      </View>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Đang tải danh mục...</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void loadCatalog(true)}
              colors={[COLORS.primary]}
              tintColor={COLORS.primary}
            />
          }
        >
          {error && (
            <View style={styles.errorBanner}>
              <Ionicons name="alert-circle" size={17} color={COLORS.danger} />
              <Text style={styles.errorBannerText}>{error}</Text>
            </View>
          )}

          {!isApproved && (
            <View style={styles.warningCard}>
              <Ionicons
                name="lock-closed-outline"
                size={18}
                color="#B45309"
              />
              <Text style={styles.warningText}>
                {catalog?.verificationStatus === 'REJECTED'
                  ? 'Hồ sơ chưa được duyệt. Vui lòng cập nhật chứng chỉ để Admin cấp phép tạo gói dịch vụ.'
                  : 'Hồ sơ đang chờ Admin thẩm định. Sau khi được duyệt, bạn có thể tạo gói dịch vụ thuộc nhóm chuyên môn đã cấp phép.'}
              </Text>
            </View>
          )}

          {approvedTier && (
            <View style={styles.specialtyBanner}>
              <Ionicons
                name="shield-checkmark"
                size={16}
                color={COLORS.primaryDark}
              />
              <Text style={styles.specialtyText}>
                Chuyên môn cấp phép:{' '}
                <Text style={styles.specialtyBold}>
                  {SPECIALTY_LABELS[approvedTier]}
                </Text>
              </Text>
            </View>
          )}

          {catalog?.items.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons
                name="pricetags-outline"
                size={34}
                color={COLORS.textMuted}
              />
              <Text style={styles.emptyTitle}>Chưa có gói dịch vụ nào</Text>
              <Text style={styles.emptySub}>
                Tạo gói 60 phút hoặc 90 phút với mức giá Tại phòng và Tại nhà để
                khách hàng đặt lịch.
              </Text>
              {isApproved && (
                <Pressable onPress={openCreateModal} style={styles.primaryBtn}>
                  <Ionicons name="add-circle-outline" size={18} color={COLORS.white} />
                  <Text style={styles.primaryBtnText}>Tạo gói đầu tiên</Text>
                </Pressable>
              )}
            </View>
          ) : (
            catalog?.items.map((pkg) => (
              <View
                key={pkg.id}
                style={[styles.pkgCard, !pkg.isActive && styles.pkgCardInactive]}
              >
                <View style={styles.pkgHeader}>
                  <View style={styles.pkgTitleWrap}>
                    <Text style={styles.pkgName}>{pkg.name}</Text>
                    <View style={styles.pillRow}>
                      <View style={styles.durationPill}>
                        <Ionicons
                          name="time-outline"
                          size={12}
                          color={COLORS.primaryDark}
                        />
                        <Text style={styles.durationPillText}>
                          {pkg.durationMinutes} phút
                        </Text>
                      </View>
                      <View style={styles.tierPill}>
                        <Text style={styles.tierPillText}>
                          {SPECIALTY_LABELS[pkg.specialtyTier]}
                        </Text>
                      </View>
                    </View>
                  </View>
                  <Switch
                    value={pkg.isActive}
                    disabled={!isApproved || togglingId === pkg.id}
                    onValueChange={() => handleToggleActive(pkg)}
                    trackColor={{ false: COLORS.border, true: COLORS.primary }}
                    thumbColor={COLORS.white}
                  />
                </View>

                {pkg.description ? (
                  <Text style={styles.pkgDesc}>{pkg.description}</Text>
                ) : null}

                <View style={styles.priceGrid}>
                  {(acceptsClinic || pkg.clinicPriceVnd != null) && (
                    <View style={styles.priceBox}>
                      <Text style={styles.priceLabel}>Tại phòng</Text>
                      <Text style={styles.priceValue}>
                        {pkg.clinicPriceVnd != null
                          ? formatVnd(pkg.clinicPriceVnd)
                          : 'Không áp dụng'}
                      </Text>
                    </View>
                  )}
                  {(acceptsHome || pkg.homePriceVnd != null) && (
                    <View style={styles.priceBox}>
                      <Text style={styles.priceLabel}>Tại nhà</Text>
                      <Text style={styles.priceValue}>
                        {pkg.homePriceVnd != null
                          ? formatVnd(pkg.homePriceVnd)
                          : 'Không áp dụng'}
                      </Text>
                    </View>
                  )}
                </View>

                {isApproved && (
                  <View style={styles.pkgActions}>
                    <Pressable
                      onPress={() => openEditModal(pkg)}
                      style={({ pressed }) => [
                        styles.actionBtn,
                        pressed && { opacity: 0.85 },
                      ]}
                    >
                      <Ionicons
                        name="create-outline"
                        size={16}
                        color={COLORS.white}
                      />
                      <Text style={styles.actionBtnText}>Chỉnh sửa</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => confirmDelete(pkg)}
                      style={({ pressed }) => [
                        styles.actionBtn,
                        styles.deleteBtn,
                        pressed && { opacity: 0.85 },
                      ]}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={16}
                        color={COLORS.white}
                      />
                      <Text style={styles.actionBtnText}>Xóa</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            ))
          )}

          {catalog && catalog.items.length > 0 && isApproved && (
            <Pressable
              onPress={openCreateModal}
              style={({ pressed }) => [
                styles.primaryBtn,
                pressed && { opacity: 0.88 },
              ]}
            >
              <Ionicons
                name="add-circle-outline"
                size={18}
                color={COLORS.white}
              />
              <Text style={styles.primaryBtnText}>Thêm gói dịch vụ mới</Text>
            </Pressable>
          )}
        </ScrollView>
      )}

      {/* Create / Edit Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingPkg ? 'Chỉnh sửa gói dịch vụ' : 'Tạo gói dịch vụ mới'}
              </Text>
              <Pressable
                onPress={() => setModalVisible(false)}
                hitSlop={8}
                style={styles.modalCloseBtn}
                accessibilityLabel="Đóng"
              >
                <Ionicons name="close" size={22} color={COLORS.textMuted} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.modalBody}
            >
              {modalError && (
                <View style={styles.errorBanner}>
                  <Ionicons
                    name="alert-circle"
                    size={16}
                    color={COLORS.danger}
                  />
                  <Text style={styles.errorBannerText}>{modalError}</Text>
                </View>
              )}

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Tên gói dịch vụ</Text>
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="VD: Giãn cơ chuyên sâu cổ vai gáy"
                  placeholderTextColor={COLORS.textPlaceholder}
                  maxLength={120}
                />
              </View>

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Thời lượng buổi tập (phút)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  value={durationText}
                  onChangeText={(v) =>
                    setDurationText(v.replace(/[^0-9]/g, ''))
                  }
                  placeholder="VD: 60 hoặc 90 (15 – 240 phút)"
                  placeholderTextColor={COLORS.textPlaceholder}
                  maxLength={3}
                />
              </View>

              {showClinicInput && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Giá Tại phòng (VNĐ)</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="number-pad"
                    value={clinicPriceText}
                    onChangeText={(v) => setClinicPriceText(formatMoneyInput(v))}
                    placeholder={
                      showHomeInput
                        ? 'VD: 350.000 (trống hoặc 0 nếu không nhận)'
                        : 'VD: 350.000'
                    }
                    placeholderTextColor={COLORS.textPlaceholder}
                  />
                </View>
              )}

              {showHomeInput && (
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Giá Tại nhà (VNĐ)</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="number-pad"
                    value={homePriceText}
                    onChangeText={(v) => setHomePriceText(formatMoneyInput(v))}
                    placeholder={
                      showClinicInput
                        ? 'VD: 450.000 (trống hoặc 0 nếu không nhận)'
                        : 'VD: 450.000'
                    }
                    placeholderTextColor={COLORS.textPlaceholder}
                  />
                </View>
              )}

              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Mô tả ngắn (tùy chọn)</Text>
                <TextInput
                  style={[styles.input, styles.textArea]}
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Kỹ thuật áp dụng, đối tượng phù hợp..."
                  placeholderTextColor={COLORS.textPlaceholder}
                  multiline
                  maxLength={500}
                />
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <Pressable
                onPress={handleSavePackage}
                disabled={saving}
                style={[styles.primaryBtn, saving && { opacity: 0.65 }]}
              >
                {saving ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    {editingPkg ? 'Lưu thay đổi' : 'Tạo gói dịch vụ'}
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Platform.OS === 'web' ? 16 : Platform.OS === 'ios' ? 56 : 40,
    paddingHorizontal: SPACING.xl,
    paddingBottom: SPACING.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceTrack,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSpacer: {
    width: 38,
    height: 38,
  },
  topTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  loadingText: {
    fontSize: 14,
    color: COLORS.textMuted,
  },
  scrollContent: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: SPACING.xxl,
    gap: SPACING.md,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.danger,
  },
  warningCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: '#92400E',
    fontWeight: '500',
  },
  specialtyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  specialtyText: {
    fontSize: 13,
    color: COLORS.primaryDark,
  },
  specialtyBold: {
    fontWeight: '700',
  },
  emptyCard: {
    alignItems: 'center',
    padding: SPACING.xl,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
    marginTop: SPACING.sm,
  },
  emptyTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  emptySub: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 4,
  },
  pkgCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  pkgCardInactive: {
    opacity: 0.65,
  },
  pkgHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  pkgTitleWrap: {
    flex: 1,
    gap: 6,
  },
  pkgName: {
    fontSize: 15.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  durationPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.primarySoft,
  },
  durationPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  tierPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  tierPillText: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  pkgDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    lineHeight: 19,
  },
  priceGrid: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  priceBox: {
    flex: 1,
    padding: SPACING.sm,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.surfaceMuted,
    gap: 2,
  },
  priceLabel: {
    fontSize: 11.5,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  priceValue: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  pkgActions: {
    flexDirection: 'row',
    gap: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
    paddingTop: SPACING.sm,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.primary,
  },
  deleteBtn: {
    backgroundColor: COLORS.danger,
  },
  actionBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.white,
  },
  primaryBtn: {
    height: 48,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.white,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceTrack,
  },
  modalTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  modalCloseBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalBody: {
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  fieldGroup: {
    gap: 6,
  },
  label: {
    ...TYPOGRAPHY.label,
  },
  input: {
    height: 46,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  textArea: {
    height: 86,
    paddingTop: SPACING.sm,
    textAlignVertical: 'top',
  },
  modalFooter: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: Platform.OS === 'ios' ? 28 : SPACING.lg,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
  },
});

