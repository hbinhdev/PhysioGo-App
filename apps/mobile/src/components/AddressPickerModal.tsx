import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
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
import {
  DA_NANG_DISTRICTS,
  createPlacesSessionToken,
  getCurrentGpsLocation,
  resolvePlaceCoordinates,
  searchAddressSuggestions,
  type AddressSuggestion,
  type SelectedLocation,
} from '../constants/locations';
import { COLORS, RADII, SPACING } from '../theme/tokens';

interface AddressPickerModalProps {
  visible: boolean;
  title?: string;
  currentLocation?: SelectedLocation | null;
  onSelect: (location: SelectedLocation) => void;
  onClose: () => void;
}

export function AddressPickerModal({
  visible,
  title = 'Chọn địa chỉ phục vụ tại nhà',
  currentLocation,
  onSelect,
  onClose,
}: AddressPickerModalProps) {
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<AddressSuggestion[] | null>(null);
  const [searchFailed, setSearchFailed] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const sessionTokenRef = useRef('');
  const selectionRef = useRef(0);
  const resolveAbortRef = useRef<AbortController | null>(null);
  const locating = resolvingId === 'gps';

  useLayoutEffect(() => {
    if (visible) sessionTokenRef.current = createPlacesSessionToken();
    else setQuery('');
  }, [visible]);

  useLayoutEffect(() => {
    setSuggestions(null);
    setSearchFailed(false);
    setErrorMsg(null);
    setResolvingId(null);
    if (!visible) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const items = await searchAddressSuggestions(
          query,
          sessionTokenRef.current,
          controller.signal
        );
        if (!controller.signal.aborted) setSuggestions(items);
      } catch {
        if (controller.signal.aborted) return;
        setSearchFailed(true);
        setSuggestions([]);
      }
    }, 250);
    return () => {
      selectionRef.current += 1;
      resolveAbortRef.current?.abort();
      resolveAbortRef.current = null;
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, visible]);

  const handleClose = () => {
    selectionRef.current += 1;
    resolveAbortRef.current?.abort();
    resolveAbortRef.current = null;
    onClose();
  };

  const handleSelect = (location: SelectedLocation) => {
    onSelect(location);
    handleClose();
  };

  const handleResolve = async (item?: AddressSuggestion) => {
    const selection = ++selectionRef.current;
    resolveAbortRef.current?.abort();
    const resolveController = new AbortController();
    resolveAbortRef.current = resolveController;
    setErrorMsg(null);
    setResolvingId(item?.id ?? 'gps');
    try {
      const location = item
        ? await resolvePlaceCoordinates(
            item,
            sessionTokenRef.current,
            resolveController.signal
          )
        : await getCurrentGpsLocation();
      if (selection === selectionRef.current) handleSelect(location);
    } catch (err) {
      if (
        selection !== selectionRef.current ||
        (err instanceof Error && err.name === 'AbortError')
      ) {
        return;
      }
      setResolvingId(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Không xác định được tọa độ.'
      );
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView
        style={styles.backdrop}
        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : Platform.OS === 'android'
              ? 'height'
              : undefined
        }
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={handleClose}
          accessibilityLabel="Đóng chọn địa chỉ"
        />
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <TouchableOpacity
              onPress={handleClose}
              style={styles.closeBtn}
              accessibilityLabel="Đóng"
            >
              <Ionicons name="close" size={22} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          <View style={styles.searchWrap}>
            <Ionicons name="search-outline" size={18} color={COLORS.textMuted} />
            <TextInput
              style={styles.searchInput}
              placeholder="Nhập tên đường hoặc quận/huyện tại Đà Nẵng..."
              placeholderTextColor={COLORS.textPlaceholder}
              value={query}
              onChangeText={setQuery}
              maxLength={160}
              autoFocus={false}
            />
            {query.length > 0 && (
              <TouchableOpacity
                onPress={() => setQuery('')}
                hitSlop={12}
                accessibilityRole="button"
                accessibilityLabel="Xóa từ khóa tìm kiếm"
              >
                <Ionicons
                  name="close-circle"
                  size={18}
                  color={COLORS.textPlaceholder}
                />
              </TouchableOpacity>
            )}
          </View>

          <Pressable
            onPress={() => handleResolve()}
            disabled={locating}
            accessibilityRole="button"
            style={({ pressed }) => [styles.gpsBtn, pressed && styles.pressed]}
          >
            {locating ? (
              <ActivityIndicator size="small" color={COLORS.primary} />
            ) : (
              <Ionicons name="locate" size={18} color={COLORS.primary} />
            )}
            <Text style={styles.gpsBtnText}>
              {locating ? 'Đang định vị GPS...' : 'Dùng vị trí GPS hiện tại'}
            </Text>
          </Pressable>

          <View style={styles.modeNote}>
            <Ionicons
              name="information-circle-outline"
              size={15}
              color={COLORS.textMuted}
            />
            <Text style={styles.modeNoteText}>
              Hỗ trợ chọn nhanh quận/huyện Đà Nẵng, GPS hoặc tìm địa chỉ qua máy chủ.
            </Text>
          </View>

          {errorMsg && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={16} color={COLORS.danger} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          <ScrollView
            style={styles.list}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {suggestions === null ? (
              <View style={styles.centerBox}>
                <ActivityIndicator color={COLORS.primary} />
              </View>
            ) : suggestions.length === 0 ? (
              <View style={styles.emptyFallbackWrap}>
                <Text style={styles.emptyText}>
                  {searchFailed
                    ? 'Không thể tải gợi ý địa chỉ. Chọn nhanh quận/huyện Đà Nẵng:'
                    : 'Không tìm thấy địa chỉ chi tiết. Chọn nhanh quận/huyện Đà Nẵng:'}
                </Text>
                {DA_NANG_DISTRICTS.map((loc) => {
                  const isSelected =
                    currentLocation?.source === 'PRESET' &&
                    loc.district === currentLocation.district;
                  return (
                    <Pressable
                      key={loc.district}
                      accessibilityRole="button"
                      accessibilityState={{ selected: isSelected }}
                      onPress={() => handleSelect(loc)}
                      style={({ pressed }) => [
                        styles.itemRow,
                        isSelected && styles.itemRowActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.itemIcon}>
                        <Ionicons
                          name="location-outline"
                          size={18}
                          color={isSelected ? COLORS.primary : COLORS.textMuted}
                        />
                      </View>
                      <View style={styles.itemBody}>
                        <Text
                          style={[
                            styles.itemLabel,
                            isSelected && styles.itemLabelActive,
                          ]}
                        >
                          {loc.label}
                        </Text>
                        <Text style={styles.itemSub}>
                          Khu vực Đà Nẵng (mặc định)
                        </Text>
                      </View>
                      {isSelected ? (
                        <Ionicons
                          name="checkmark-circle"
                          size={20}
                          color={COLORS.primary}
                        />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              suggestions.map((item) => {
                const isSelected =
                  Boolean(currentLocation) &&
                  item.presetLocation?.district === currentLocation?.district &&
                  currentLocation?.source === 'PRESET';
                const isResolving = resolvingId === item.id;
                return (
                  <Pressable
                    key={item.id}
                    disabled={isResolving}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected }}
                    onPress={() => handleResolve(item)}
                    style={({ pressed }) => [
                      styles.itemRow,
                      isSelected && styles.itemRowActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.itemIcon}>
                      <Ionicons
                        name={
                          item.source === 'PLACES'
                            ? 'pin-outline'
                            : 'location-outline'
                        }
                        size={18}
                        color={isSelected ? COLORS.primary : COLORS.textMuted}
                      />
                    </View>
                    <View style={styles.itemBody}>
                      <Text
                        style={[
                          styles.itemLabel,
                          isSelected && styles.itemLabelActive,
                        ]}
                      >
                        {item.label}
                      </Text>
                      <Text style={styles.itemSub}>{item.secondaryText}</Text>
                    </View>
                    {isResolving ? (
                      <ActivityIndicator size="small" color={COLORS.primary} />
                    ) : isSelected ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={COLORS.primary}
                      />
                    ) : null}
                  </Pressable>
                );
              })
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.lg,
    paddingBottom: Platform.OS === 'ios' ? 32 : SPACING.xl,
    maxHeight: '80%',
    gap: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  closeBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceMuted,
  },
  searchWrap: {
    height: 46,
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
  gpsBtn: {
    height: 46,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
    backgroundColor: COLORS.primarySoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  gpsBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  modeNote: {
    flexDirection: 'row',
    gap: 6,
    alignItems: 'flex-start',
    paddingHorizontal: 2,
  },
  modeNoteText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 16,
    color: COLORS.textMuted,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: COLORS.dangerBg,
  },
  errorText: {
    flex: 1,
    fontSize: 12.5,
    color: COLORS.danger,
  },
  list: {
    flexGrow: 0,
  },
  centerBox: {
    paddingVertical: SPACING.xxl,
    alignItems: 'center',
  },
  emptyFallbackWrap: {
    gap: 2,
    paddingTop: SPACING.sm,
  },
  emptyText: {
    fontSize: 13.5,
    color: COLORS.textMuted,
    paddingBottom: SPACING.sm,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.md,
    paddingHorizontal: SPACING.sm,
    borderRadius: RADII.md,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceTrack,
  },
  itemRowActive: {
    backgroundColor: COLORS.primarySoft,
  },
  itemIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBody: {
    flex: 1,
    gap: 2,
  },
  itemLabel: {
    fontSize: 14.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  itemLabelActive: {
    color: COLORS.primaryDark,
    fontWeight: '700',
  },
  itemSub: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  pressed: {
    opacity: 0.85,
  },
});
