import React, { useEffect, useState } from 'react';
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
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  ApiError,
  topUpExpertWallet,
  withdrawExpertWallet,
  type ExpertWalletSummary,
  type WalletTransactionType,
} from '../services/authApi';
import { COLORS, RADII, SPACING, TYPOGRAPHY } from '../theme/tokens';

export type WalletModalTab = 'TOP_UP' | 'WITHDRAW' | 'HISTORY';

interface WalletModalProps {
  visible: boolean;
  initialTab: WalletModalTab;
  wallet: ExpertWalletSummary | null;
  accessToken?: string;
  onClose: () => void;
  onUpdated: (updated: ExpertWalletSummary) => void;
}

function formatMoneyInput(raw: string): string {
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return '';
  return digits
    .replace(/^0+(?=\d)/, '')
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function parseMoney(raw: string): number {
  const digits = raw.replace(/[^0-9]/g, '');
  return digits ? Number.parseInt(digits, 10) : 0;
}

const TX_LABEL: Record<WalletTransactionType, string> = {
  BOOKING_EARNING: 'Thu nhập ca',
  TOP_UP: 'Nạp tiền',
  WITHDRAW: 'Rút tiền',
  PLATFORM_FEE: 'Phí nền tảng',
};

function formatTxDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())} · ${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

export function WalletModal({
  visible,
  initialTab,
  wallet,
  accessToken,
  onClose,
  onUpdated,
}: WalletModalProps) {
  const [tab, setTab] = useState<WalletModalTab>(initialTab);
  const [amountText, setAmountText] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [bankAccountName, setBankAccountName] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setTab(initialTab);
      setAmountText('');
      setNote('');
      setError(null);
      setSuccessMsg(null);
    }
  }, [visible, initialTab]);

  const handleTopUp = async () => {
    setError(null);
    setSuccessMsg(null);
    const amountVnd = parseMoney(amountText);
    if (amountVnd < 10000 || amountVnd > 50000000) {
      setError('Số tiền nạp phải từ 10.000đ đến 50.000.000đ.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await topUpExpertWallet(
        amountVnd,
        note.trim() || undefined,
        accessToken
      );
      onUpdated(updated);
      setAmountText('');
      setNote('');
      setSuccessMsg(`Đã nạp ${amountVnd.toLocaleString('vi-VN')}đ vào ví.`);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không thể nạp tiền lúc này.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async () => {
    setError(null);
    setSuccessMsg(null);
    const amountVnd = parseMoney(amountText);
    if (amountVnd < 50000 || amountVnd > 50000000) {
      setError('Số tiền rút tối thiểu là 50.000đ.');
      return;
    }
    if ((wallet?.balanceVnd ?? 0) < amountVnd) {
      setError('Số dư khả dụng không đủ để rút.');
      return;
    }
    if (
      bankName.trim().length < 2 ||
      bankAccountNumber.trim().length < 6 ||
      bankAccountName.trim().length < 2
    ) {
      setError('Vui lòng nhập đầy đủ Tên ngân hàng, Số tài khoản và Chủ TK.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await withdrawExpertWallet(
        {
          amountVnd,
          bankName: bankName.trim(),
          bankAccountNumber: bankAccountNumber.trim(),
          bankAccountName: bankAccountName.trim().toUpperCase(),
          note: note.trim() || undefined,
        },
        accessToken
      );
      onUpdated(updated);
      setAmountText('');
      setNote('');
      setSuccessMsg(
        `Đã gửi yêu cầu rút ${amountVnd.toLocaleString('vi-VN')}đ về ${bankName.trim()}.`
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : 'Không thể rút tiền lúc này.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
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
            <View>
              <Text style={styles.title}>Ví đối tác PhysioGo</Text>
              <Text style={styles.subBalance}>
                Số dư khả dụng:{' '}
                <Text style={styles.subBalanceBold}>
                  {(wallet?.balanceVnd ?? 0).toLocaleString('vi-VN')}đ
                </Text>
                {(wallet?.pendingWithdrawVnd ?? 0) > 0
                  ? ` · Chờ duyệt: ${wallet!.pendingWithdrawVnd.toLocaleString('vi-VN')}đ`
                  : ''}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={COLORS.textMuted} />
            </Pressable>
          </View>

          <View style={styles.tabRow}>
            {(
              [
                { key: 'TOP_UP', label: 'Nạp tiền' },
                { key: 'WITHDRAW', label: 'Rút tiền' },
                { key: 'HISTORY', label: 'Lịch sử' },
              ] as const
            ).map((t) => {
              const active = tab === t.key;
              return (
                <Pressable
                  key={t.key}
                  onPress={() => {
                    setTab(t.key);
                    setError(null);
                    setSuccessMsg(null);
                  }}
                  style={[styles.tabBtn, active && styles.tabBtnActive]}
                >
                  <Text
                    style={[styles.tabText, active && styles.tabTextActive]}
                  >
                    {t.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.body}
          >
            {successMsg && (
              <View style={styles.successBanner}>
                <Ionicons
                  name="checkmark-circle"
                  size={17}
                  color={COLORS.success}
                />
                <Text style={styles.successText}>{successMsg}</Text>
              </View>
            )}

            {error && (
              <View style={styles.errorBanner}>
                <Ionicons name="alert-circle" size={17} color={COLORS.danger} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {tab === 'HISTORY' ? (
              (wallet?.transactions.length ?? 0) === 0 ? (
                <View style={styles.emptyBox}>
                  <Text style={styles.emptyText}>Chưa có giao dịch nào.</Text>
                </View>
              ) : (
                wallet?.transactions.map((tx) => {
                  const isPositive =
                    tx.type !== 'WITHDRAW' && tx.type !== 'PLATFORM_FEE';
                  return (
                    <View key={tx.id} style={styles.txRow}>
                      <View style={styles.txLeft}>
                        <Text style={styles.txTitle}>{TX_LABEL[tx.type]}</Text>
                        <Text style={styles.txMeta} numberOfLines={2}>
                          {tx.note ||
                            (tx.bankName
                              ? `${tx.bankName} · ${tx.bankAccountNumber}`
                              : '')}
                        </Text>
                        <Text style={styles.txTime}>
                          {formatTxDate(tx.createdAt)} ·{' '}
                          {tx.status === 'PENDING'
                            ? 'Đang xử lý'
                            : tx.status === 'REJECTED'
                              ? 'Từ chối'
                              : 'Hoàn tất'}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.txAmount,
                          isPositive
                            ? styles.txAmountPlus
                            : styles.txAmountMinus,
                        ]}
                      >
                        {isPositive ? '+' : '-'}
                        {tx.amountVnd.toLocaleString('vi-VN')}đ
                      </Text>
                    </View>
                  );
                })
              )
            ) : (
              <>
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Số tiền (VNĐ)</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="number-pad"
                    value={amountText}
                    onChangeText={(v) => setAmountText(formatMoneyInput(v))}
                    placeholder={
                      tab === 'TOP_UP'
                        ? 'VD: 200.000 (tối thiểu 10.000đ)'
                        : 'VD: 500.000 (tối thiểu 50.000đ)'
                    }
                    placeholderTextColor={COLORS.textPlaceholder}
                  />
                </View>

                {tab === 'WITHDRAW' && (
                  <>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Ngân hàng nhận</Text>
                      <TextInput
                        style={styles.input}
                        value={bankName}
                        onChangeText={setBankName}
                        placeholder="VD: Vietcombank, Techcombank, MB..."
                        placeholderTextColor={COLORS.textPlaceholder}
                      />
                    </View>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Số tài khoản</Text>
                      <TextInput
                        style={styles.input}
                        keyboardType="number-pad"
                        value={bankAccountNumber}
                        onChangeText={(v) =>
                          setBankAccountNumber(v.replace(/[^0-9]/g, ''))
                        }
                        placeholder="Nhập số tài khoản ngân hàng"
                        placeholderTextColor={COLORS.textPlaceholder}
                      />
                    </View>
                    <View style={styles.fieldGroup}>
                      <Text style={styles.label}>Tên chủ tài khoản</Text>
                      <TextInput
                        style={styles.input}
                        autoCapitalize="characters"
                        value={bankAccountName}
                        onChangeText={setBankAccountName}
                        placeholder="VD: TRAN HUNG BINH"
                        placeholderTextColor={COLORS.textPlaceholder}
                      />
                    </View>
                  </>
                )}

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Ghi chú (tùy chọn)</Text>
                  <TextInput
                    style={styles.input}
                    value={note}
                    onChangeText={setNote}
                    placeholder="Nội dung giao dịch..."
                    placeholderTextColor={COLORS.textPlaceholder}
                    maxLength={200}
                  />
                </View>
              </>
            )}
          </ScrollView>

          {tab !== 'HISTORY' && (
            <View style={styles.footer}>
              <Pressable
                onPress={tab === 'TOP_UP' ? handleTopUp : handleWithdraw}
                disabled={submitting}
                style={[styles.primaryBtn, submitting && { opacity: 0.65 }]}
              >
                {submitting ? (
                  <ActivityIndicator color={COLORS.white} />
                ) : (
                  <Text style={styles.primaryBtnText}>
                    {tab === 'TOP_UP'
                      ? 'Xác nhận nạp tiền'
                      : 'Gửi yêu cầu rút tiền'}
                  </Text>
                )}
              </Pressable>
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
    maxHeight: '88%',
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
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  subBalance: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  subBalanceBold: {
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.md,
  },
  tabBtn: {
    flex: 1,
    height: 36,
    borderRadius: RADII.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBtnActive: {
    backgroundColor: COLORS.textPrimary,
    borderColor: COLORS.textPrimary,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tabTextActive: {
    color: COLORS.white,
    fontWeight: '700',
  },
  body: {
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: SPACING.md,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primarySoft,
    borderWidth: 1,
    borderColor: COLORS.primaryBorder,
  },
  successText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.success,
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
  emptyBox: {
    paddingVertical: SPACING.xl,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 13.5,
    color: COLORS.textMuted,
  },
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.surfaceTrack,
  },
  txLeft: {
    flex: 1,
    gap: 2,
  },
  txTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  txMeta: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
  },
  txTime: {
    fontSize: 11.5,
    color: COLORS.textMuted,
  },
  txAmount: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  txAmountPlus: {
    color: COLORS.primaryDark,
  },
  txAmountMinus: {
    color: COLORS.danger,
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
  footer: {
    paddingHorizontal: SPACING.xl,
    paddingTop: SPACING.sm,
    paddingBottom: Platform.OS === 'ios' ? 28 : SPACING.lg,
    borderTopWidth: 1,
    borderTopColor: COLORS.surfaceTrack,
  },
  primaryBtn: {
    height: 48,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.white,
  },
});

