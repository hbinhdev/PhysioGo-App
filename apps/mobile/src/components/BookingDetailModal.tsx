import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import {
  acceptExpertBooking,
  ApiError,
  cancelExpertBooking,
  checkInExpertBooking,
  checkOutExpertBooking,
  departExpertBooking,
  rejectExpertBooking,
  uploadDocumentFile,
  type BookingStatus,
  type ExpertBookingItem,
} from '../services/authApi';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

interface BookingDetailModalProps {
  booking: ExpertBookingItem | null;
  accessToken?: string;
  onClose: () => void;
  onUpdated: (updated: ExpertBookingItem) => void;
}

const STATUS_META: Record<
  BookingStatus,
  { label: string; bg: string; text: string }
> = {
  PENDING_ACCEPTANCE: {
    label: 'Chờ nhận ca',
    bg: '#FEF3C7',
    text: '#B45309',
  },
  CONFIRMED: {
    label: 'Đã xác nhận',
    bg: COLORS.surfaceMuted,
    text: COLORS.textSecondary,
  },
  ON_THE_WAY: {
    label: 'Đang di chuyển',
    bg: COLORS.surfaceMuted,
    text: COLORS.textPrimary,
  },
  CHECKED_IN: {
    label: 'Đang thực hiện',
    bg: COLORS.primarySoft,
    text: COLORS.primaryDark,
  },
  COMPLETED: {
    label: 'Hoàn thành',
    bg: COLORS.surfaceMuted,
    text: COLORS.primaryDark,
  },
  REJECTED: {
    label: 'Đã từ chối',
    bg: '#FEF2F2',
    text: COLORS.danger,
  },
  CANCELLED: {
    label: 'Đã hủy',
    bg: '#FEF2F2',
    text: COLORS.danger,
  },
};

function formatTimeRange(startIso: string, endIso: string): string {
  const s = new Date(startIso);
  const e = new Date(endIso);
  const pad = (n: number) => String(n).padStart(2, '0');
  const dateStr = `${pad(s.getDate())}/${pad(s.getMonth() + 1)}`;
  return `${pad(s.getHours())}:${pad(s.getMinutes())} – ${pad(e.getHours())}:${pad(e.getMinutes())} · ${dateStr}`;
}

export function BookingDetailModal({
  booking,
  accessToken,
  onClose,
  onUpdated,
}: BookingDetailModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [checkInPhotoUrl, setCheckInPhotoUrl] = useState<string | null>(null);
  const [postSessionNotes, setPostSessionNotes] = useState('');
  const [reasonMode, setReasonMode] = useState<'REJECT' | 'CANCEL' | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setCheckInPhotoUrl(booking?.checkInPhotoUrl ?? null);
    setPostSessionNotes(booking?.postSessionNotes ?? '');
    setReasonMode(null);
    setReasonText('');
  }, [booking?.id, booking?.checkInPhotoUrl, booking?.postSessionNotes]);

  if (!booking) return null;

  const statusMeta = STATUS_META[booking.status];
  const isPendingAcceptance = booking.status === 'PENDING_ACCEPTANCE';
  const canDepart =
    booking.status === 'CONFIRMED' && booking.serviceMode === 'HOME';
  const canCheckIn =
    booking.status === 'ON_THE_WAY' ||
    (booking.serviceMode === 'CLINIC' && booking.status === 'CONFIRMED');
  const canCheckOut = booking.status === 'CHECKED_IN';
  const canCancel = booking.status === 'CONFIRMED';

  const handleAccept = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const updated = await acceptExpertBooking(booking.id, accessToken);
      onUpdated(updated);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không thể nhận ca lúc này.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitReason = async () => {
    setError(null);
    const trimmed = reasonText.trim();
    if (trimmed.length < 3) {
      setError('Vui lòng nhập lý do (ít nhất 3 ký tự).');
      return;
    }

    setSubmitting(true);
    try {
      const updated =
        reasonMode === 'REJECT'
          ? await rejectExpertBooking(booking.id, trimmed, accessToken)
          : await cancelExpertBooking(booking.id, trimmed, accessToken);
      setReasonMode(null);
      setReasonText('');
      onUpdated(updated);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể cập nhật trạng thái ca.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDepart = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const updated = await departExpertBooking(booking.id, accessToken);
      onUpdated(updated);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể cập nhật trạng thái Đang đi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePickCheckInPhoto = async (useCamera: boolean) => {
    setError(null);
    try {
      if (useCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setError('Vui lòng cấp quyền Camera để chụp ảnh check-in.');
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          setError('Vui lòng cấp quyền Thư viện ảnh để chọn ảnh check-in.');
          return;
        }
      }

      const result = useCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.75,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.75,
          });

      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];

      setUploadingPhoto(true);
      const mimeType =
        asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
      const uploadedUrl = await uploadDocumentFile(
        'check_in',
        {
          uri: asset.uri,
          name: asset.fileName ?? `checkin-${Date.now()}.jpg`,
          mimeType,
          size: asset.fileSize ?? 512_000,
        },
        accessToken
      );
      setCheckInPhotoUrl(uploadedUrl);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể tải ảnh check-in lên lúc này.'
      );
    } finally {
      setUploadingPhoto(false);
    }
  };

  const handleConfirmArrived = async () => {
    setError(null);
    if (!checkInPhotoUrl) {
      setError(
        'Vui lòng chụp hoặc chọn ảnh check-in trước khi xác nhận đã đến.'
      );
      return;
    }
    setSubmitting(true);
    try {
      const updated = await checkInExpertBooking(
        booking.id,
        checkInPhotoUrl,
        accessToken
      );
      onUpdated(updated);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể xác nhận đã đến lúc này. Vui lòng thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckOut = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const updated = await checkOutExpertBooking(
        booking.id,
        postSessionNotes.trim() || undefined,
        accessToken
      );
      onUpdated(updated);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể hoàn thành ca (Check-out).'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const screening = booking.screening;
  const displayPhotoUrl = checkInPhotoUrl || booking.checkInPhotoUrl;

  return (
    <Modal
      visible={!!booking}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.headerLeft}>
              <Text style={styles.title}>Chi tiết ca & Phiếu sàng lọc</Text>
              <View
                style={[styles.statusBadge, { backgroundColor: statusMeta.bg }]}
              >
                <Text style={[styles.statusText, { color: statusMeta.text }]}>
                  {statusMeta.label}
                </Text>
              </View>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={COLORS.textMuted} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.body}
          >
            {error && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={17} color={COLORS.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* Service & Client Info + Fee Breakdown */}
            <View style={styles.sectionCard}>
              <Text style={styles.serviceName}>{booking.serviceName}</Text>
              <Text style={styles.metaLine}>
                {formatTimeRange(booking.scheduledStart, booking.scheduledEnd)}{' '}
                · {booking.durationMinutes} phút ·{' '}
                {booking.serviceMode === 'HOME' ? 'Tại nhà' : 'Tại phòng'}
              </Text>
              <View style={styles.divider} />
              <View style={styles.infoRow}>
                <Ionicons
                  name="person-outline"
                  size={15}
                  color={COLORS.textMuted}
                />
                <Text style={styles.infoText}>
                  Khách: <Text style={styles.bold}>{booking.clientName}</Text>
                  {booking.clientPhone ? ` · ${booking.clientPhone}` : ''}
                </Text>
              </View>
              <View style={styles.infoRow}>
                <Ionicons
                  name="location-outline"
                  size={15}
                  color={COLORS.textMuted}
                />
                <Text style={styles.infoText}>{booking.addressText}</Text>
              </View>
              <View style={styles.infoRow}>
                <Ionicons
                  name="card-outline"
                  size={15}
                  color={COLORS.textMuted}
                />
                <Text style={styles.infoText}>
                  {booking.paymentMethod === 'CASH'
                    ? 'Thu tiền mặt (COD)'
                    : 'Đã thanh toán Online'}{' '}
                  · Giá ca:{' '}
                  <Text style={styles.bold}>
                    {booking.totalPriceVnd.toLocaleString('vi-VN')}đ
                  </Text>
                </Text>
              </View>
              <View style={styles.feeBreakdownBox}>
                <Text style={styles.feeLine}>
                  Phí nền tảng (15%):{' '}
                  <Text style={styles.bold}>
                    -{booking.platformFeeVnd.toLocaleString('vi-VN')}đ
                  </Text>
                </Text>
                <Text style={styles.feeLine}>
                  Thực nhận chuyên gia:{' '}
                  <Text style={styles.earningBold}>
                    {booking.expertEarningVnd.toLocaleString('vi-VN')}đ
                  </Text>
                </Text>
              </View>
            </View>

            {/* Rejection / Cancellation Reason if present */}
            {booking.rejectionReason ? (
              <View style={styles.alertBox}>
                <Text style={styles.alertTitle}>
                  Lý do {booking.status === 'REJECTED' ? 'từ chối' : 'hủy ca'}
                </Text>
                <Text style={styles.alertItem}>{booking.rejectionReason}</Text>
              </View>
            ) : null}

            {/* Inline Reject / Cancel Reason Box */}
            {reasonMode && (
              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>
                  {reasonMode === 'REJECT' ? 'Lý do từ chối ca' : 'Lý do hủy ca'}
                </Text>
                <TextInput
                  style={styles.textArea}
                  value={reasonText}
                  onChangeText={setReasonText}
                  placeholder={
                    reasonMode === 'REJECT'
                      ? 'VD: Cảnh báo y tế vượt phạm vi an toàn...'
                      : 'VD: Có sự cố đột xuất không thể di chuyển...'
                  }
                  placeholderTextColor={COLORS.textPlaceholder}
                  multiline
                  maxLength={500}
                />
                <View style={styles.reasonBtnRow}>
                  <Pressable
                    onPress={() => {
                      setReasonMode(null);
                      setReasonText('');
                    }}
                    style={styles.secondaryBtn}
                  >
                    <Text style={styles.secondaryBtnText}>Đóng</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleSubmitReason}
                    disabled={submitting}
                    style={[styles.dangerBtn, submitting && { opacity: 0.65 }]}
                  >
                    <Text style={styles.dangerBtnText}>
                      {reasonMode === 'REJECT'
                        ? 'Xác nhận từ chối'
                        : 'Xác nhận hủy ca'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {/* Check-in Photo Section */}
            {(canCheckIn || displayPhotoUrl) && (
              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>Hình ảnh check-in</Text>

                {displayPhotoUrl ? (
                  <Image
                    source={{ uri: displayPhotoUrl }}
                    style={styles.checkInPreview}
                    resizeMode="cover"
                  />
                ) : (
                  <Text style={styles.emptyText}>
                    Chụp hoặc chọn ảnh tại điểm hẹn để xác nhận đã đến.
                  </Text>
                )}

                {canCheckIn && (
                  <View style={styles.photoBtnRow}>
                    <Pressable
                      onPress={() => handlePickCheckInPhoto(true)}
                      disabled={uploadingPhoto || submitting}
                      style={[
                        styles.photoPickBtn,
                        uploadingPhoto && { opacity: 0.65 },
                      ]}
                    >
                      <Ionicons
                        name="camera-outline"
                        size={16}
                        color={COLORS.textPrimary}
                      />
                      <Text style={styles.photoPickText}>
                        {uploadingPhoto ? 'Đang tải...' : 'Chụp ảnh'}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handlePickCheckInPhoto(false)}
                      disabled={uploadingPhoto || submitting}
                      style={[
                        styles.photoPickBtn,
                        uploadingPhoto && { opacity: 0.65 },
                      ]}
                    >
                      <Ionicons
                        name="image-outline"
                        size={16}
                        color={COLORS.textPrimary}
                      />
                      <Text style={styles.photoPickText}>Chọn ảnh</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            )}

            {/* Post-session Notes input (when CHECKED_IN) or display (when COMPLETED) */}
            {(canCheckOut || booking.postSessionNotes) && (
              <View style={styles.sectionCard}>
                <Text style={styles.sectionTitle}>
                  Ghi chú chuyên môn sau buổi tập
                </Text>
                {canCheckOut ? (
                  <TextInput
                    style={styles.textArea}
                    value={postSessionNotes}
                    onChangeText={setPostSessionNotes}
                    placeholder="Tình trạng cơ/khớp sau buổi tập, bài tập về nhà khuyến nghị..."
                    placeholderTextColor={COLORS.textPlaceholder}
                    multiline
                    maxLength={1000}
                  />
                ) : (
                  <Text style={styles.notesText}>
                    {booking.postSessionNotes}
                  </Text>
                )}
              </View>
            )}

            {/* Health Screening */}
            <View style={styles.sectionCard}>
              <View style={styles.screeningHead}>
                <Text style={styles.sectionTitle}>Phiếu sàng lọc y tế</Text>
                {screening && (
                  <View style={styles.painBadge}>
                    <Text style={styles.painBadgeText}>
                      Mức đau: {screening.painLevel}/10
                    </Text>
                  </View>
                )}
              </View>

              {!screening ? (
                <Text style={styles.emptyText}>
                  Khách chưa điền phiếu sàng lọc cho ca này.
                </Text>
              ) : (
                <>
                  {screening.medicalAlerts.length > 0 && (
                    <View style={styles.alertBox}>
                      <View style={styles.alertHeader}>
                        <Ionicons
                          name="warning"
                          size={16}
                          color={COLORS.danger}
                        />
                        <Text style={styles.alertTitle}>
                          Cảnh báo y tế / Lưu ý an toàn
                        </Text>
                      </View>
                      {screening.medicalAlerts.map((alert) => (
                        <Text key={alert} style={styles.alertItem}>
                          • {alert}
                        </Text>
                      ))}
                    </View>
                  )}

                  <View style={styles.subGroup}>
                    <Text style={styles.subLabel}>Vùng đau / cần trị liệu</Text>
                    <View style={styles.chipRow}>
                      {screening.painAreas.map((area) => (
                        <View key={area} style={styles.chip}>
                          <Text style={styles.chipText}>{area}</Text>
                        </View>
                      ))}
                    </View>
                  </View>

                  {screening.notes ? (
                    <View style={styles.subGroup}>
                      <Text style={styles.subLabel}>Ghi chú của khách</Text>
                      <Text style={styles.notesText}>{screening.notes}</Text>
                    </View>
                  ) : null}
                </>
              )}
            </View>
          </ScrollView>

          {/* Action Footer */}
          {(isPendingAcceptance ||
            canDepart ||
            canCheckIn ||
            canCheckOut ||
            canCancel) && (
            <View style={styles.footer}>
              {isPendingAcceptance && (
                <View style={styles.footerRow}>
                  <Pressable
                    onPress={() => setReasonMode('REJECT')}
                    disabled={submitting}
                    style={styles.rejectOutlineBtn}
                  >
                    <Text style={styles.rejectOutlineText}>Từ chối</Text>
                  </Pressable>
                  <Pressable
                    onPress={handleAccept}
                    disabled={submitting}
                    style={[
                      styles.actionBtn,
                      { flex: 1.6 },
                      submitting && { opacity: 0.65 },
                    ]}
                  >
                    {submitting ? (
                      <ActivityIndicator color={COLORS.white} />
                    ) : (
                      <Text style={styles.actionText}>Nhận ca này</Text>
                    )}
                  </Pressable>
                </View>
              )}

              {canDepart && (
                <View style={styles.footerRow}>
                  {canCancel && (
                    <Pressable
                      onPress={() => setReasonMode('CANCEL')}
                      disabled={submitting}
                      style={styles.rejectOutlineBtn}
                    >
                      <Text style={styles.rejectOutlineText}>Hủy ca</Text>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={handleDepart}
                    disabled={submitting}
                    style={[
                      styles.actionBtn,
                      { flex: 1.8 },
                      submitting && { opacity: 0.65 },
                    ]}
                  >
                    {submitting ? (
                      <ActivityIndicator color={COLORS.white} />
                    ) : (
                      <>
                        <Ionicons
                          name="bicycle-outline"
                          size={18}
                          color={COLORS.white}
                        />
                        <Text style={styles.actionText}>Bắt đầu đi</Text>
                      </>
                    )}
                  </Pressable>
                </View>
              )}

              {canCheckIn && (
                <View style={styles.footerRow}>
                  {canCancel && (
                    <Pressable
                      onPress={() => setReasonMode('CANCEL')}
                      disabled={submitting}
                      style={styles.rejectOutlineBtn}
                    >
                      <Text style={styles.rejectOutlineText}>Hủy ca</Text>
                    </Pressable>
                  )}
                  <Pressable
                    onPress={handleConfirmArrived}
                    disabled={submitting || uploadingPhoto}
                    style={[
                      styles.actionBtn,
                      { flex: 1.8 },
                      (submitting || uploadingPhoto) && { opacity: 0.65 },
                    ]}
                  >
                    {submitting ? (
                      <ActivityIndicator color={COLORS.white} />
                    ) : (
                      <>
                        <Ionicons
                          name="checkmark-circle-outline"
                          size={18}
                          color={COLORS.white}
                        />
                        <Text style={styles.actionText}>Xác nhận đã đến</Text>
                      </>
                    )}
                  </Pressable>
                </View>
              )}

              {canCheckOut && (
                <Pressable
                  onPress={handleCheckOut}
                  disabled={submitting}
                  style={[styles.actionBtn, submitting && { opacity: 0.65 }]}
                >
                  {submitting ? (
                    <ActivityIndicator color={COLORS.white} />
                  ) : (
                    <>
                      <Ionicons
                        name="checkmark-done-circle-outline"
                        size={18}
                        color={COLORS.white}
                      />
                      <Text style={styles.actionText}>
                        Hoàn thành (Check-out)
                      </Text>
                    </>
                  )}
                </Pressable>
              )}
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    maxHeight: '90%',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.xl,
    paddingVertical: SPACING.lg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceTrack,
  },
  headerLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    paddingRight: SPACING.sm,
  },
  title: {
    fontSize: 16.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  statusBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADII.pill,
  },
  statusText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  body: {
    padding: SPACING.lg,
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
  errorText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.danger,
  },
  sectionCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 10,
  },
  serviceName: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  metaLine: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.primaryDark,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.surfaceTrack,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  infoText: {
    flex: 1,
    fontSize: 13.5,
    color: COLORS.textSecondary,
    lineHeight: 19,
  },
  bold: {
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  feeBreakdownBox: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.sm,
    padding: SPACING.sm,
    gap: 3,
  },
  feeLine: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
  },
  earningBold: {
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  textArea: {
    ...TYPOGRAPHY.label,
    height: 82,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm,
    fontSize: 13.5,
    fontWeight: '500',
    color: COLORS.textPrimary,
    textAlignVertical: 'top',
  },
  reasonBtnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  secondaryBtn: {
    flex: 1,
    height: 40,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  dangerBtn: {
    flex: 1.5,
    height: 40,
    borderRadius: RADII.md,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.white,
  },
  checkInPreview: {
    width: '100%',
    height: 150,
    borderRadius: RADII.md,
    backgroundColor: COLORS.surfaceMuted,
  },
  photoBtnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  photoPickBtn: {
    flex: 1,
    height: 40,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  photoPickText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  screeningHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  painBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADII.pill,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  painBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  alertBox: {
    padding: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 4,
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  alertTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.danger,
  },
  alertItem: {
    fontSize: 13,
    color: '#991B1B',
    lineHeight: 19,
    fontWeight: '500',
  },
  subGroup: {
    gap: 6,
  },
  subLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.sm,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  notesText: {
    fontSize: 13.5,
    color: COLORS.textPrimary,
    lineHeight: 20,
  },
  footer: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: Platform.OS === 'ios' ? 28 : SPACING.lg,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
  },
  footerRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  rejectOutlineBtn: {
    flex: 1,
    height: 48,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectOutlineText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.danger,
  },
  actionBtn: {
    height: 48,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.white,
  },
});
