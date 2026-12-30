import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ExpertBookingItem } from '../services/authApi';
import { ApiError, upsertExpertSessionNote } from '../services/authApi';
import { COLORS, RADII, SPACING } from '../theme/tokens';

interface SoapNoteSectionProps {
  booking: ExpertBookingItem;
  accessToken?: string;
  onUpdated: (updated: ExpertBookingItem) => void;
}

const QUICK_ASSESSMENTS = [
  'Cơ giảm căng cứng rõ rệt',
  'Độ linh hoạt khớp cải thiện',
  'Cơ còn căng nhẹ cuối tầm giãn',
  'Biên độ vận động thoải mái',
];

const QUICK_TECHNIQUES = [
  'Giãn cơ thụ động',
  'Giải phóng điểm căng cơ',
  'Thư giãn mô mềm',
  'Giãn cơ PNF (Co - Duỗi)',
];

const QUICK_EXERCISES = [
  'Kéo giãn nhẹ 3 hiệp x 30s/ngày',
  'Lăn foam roller 5-10 phút',
  'Chườm ấm thư giãn 15 phút',
  'Vận động nhẹ & uống đủ nước',
];

function appendChipText(current: string, chip: string): string {
  const trimmed = current.trim();
  if (!trimmed) return chip;
  if (trimmed.toLowerCase().includes(chip.toLowerCase())) return current;
  return `${trimmed}; ${chip}`;
}

export function SoapNoteSection({
  booking,
  accessToken,
  onUpdated,
}: SoapNoteSectionProps) {
  const existing = booking.sessionNote;
  const [editing, setEditing] = useState(!existing);
  const [muscleJointAssessment, setMuscleJointAssessment] = useState(
    existing?.muscleJointAssessment ?? ''
  );
  const [techniquesPerformed, setTechniquesPerformed] = useState(
    existing?.techniquesPerformed ?? ''
  );
  const [homeExercises, setHomeExercises] = useState(
    existing?.homeExercises ?? ''
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const next = booking.sessionNote;
    setEditing(!next);
    setMuscleJointAssessment(next?.muscleJointAssessment ?? '');
    setTechniquesPerformed(next?.techniquesPerformed ?? '');
    setHomeExercises(next?.homeExercises ?? '');
    setError(null);
    setSavedNotice(false);
  }, [booking.id, booking.sessionNote]);

  const handleSave = async () => {
    setError(null);
    setSavedNotice(false);
    if (
      muscleJointAssessment.trim().length < 2 ||
      techniquesPerformed.trim().length < 2 ||
      homeExercises.trim().length < 2
    ) {
      setError('Vui lòng nhập đầy đủ cả 3 mục ghi chú.');
      return;
    }

    setSaving(true);
    try {
      const updated = await upsertExpertSessionNote(
        booking.id,
        {
          muscleJointAssessment: muscleJointAssessment.trim(),
          techniquesPerformed: techniquesPerformed.trim(),
          homeExercises: homeExercises.trim(),
        },
        accessToken
      );
      onUpdated(updated);
      setEditing(false);
      setSavedNotice(true);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Không thể lưu ghi chú phục hồi lúc này.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleRow}>
          <Ionicons
            name="document-text-outline"
            size={17}
            color={COLORS.primaryDark}
          />
          <Text style={styles.title}>Ghi chú sau buổi phục hồi</Text>
        </View>
        {existing && !editing && (
          <Pressable
            onPress={() => {
              setEditing(true);
              setSavedNotice(false);
            }}
            hitSlop={6}
            style={styles.editLinkBtn}
          >
            <Text style={styles.editLinkText}>Chỉnh sửa</Text>
          </Pressable>
        )}
      </View>

      {savedNotice && (
        <View style={styles.successBanner}>
          <Ionicons name="checkmark-circle" size={16} color={COLORS.primaryDark} />
          <Text style={styles.successText}>
            Đã lưu ghi chú phục hồi vào hồ sơ ca.
          </Text>
        </View>
      )}

      {error && (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle" size={16} color={COLORS.danger} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {editing ? (
        <View style={styles.form}>
          <SoapField
            label="1. Đánh giá tình trạng cơ / khớp"
            value={muscleJointAssessment}
            onChangeText={setMuscleJointAssessment}
            placeholder="VD: Cơ lưng dưới giảm căng cứng, độ linh hoạt cải thiện..."
            chips={QUICK_ASSESSMENTS}
          />
          <SoapField
            label="2. Kỹ thuật đã làm"
            value={techniquesPerformed}
            onChangeText={setTechniquesPerformed}
            placeholder="VD: Giãn cơ thụ động, giải phóng điểm căng cơ..."
            chips={QUICK_TECHNIQUES}
          />
          <SoapField
            label="3. Bài tập khuyến nghị tại nhà"
            value={homeExercises}
            onChangeText={setHomeExercises}
            placeholder="VD: Kéo giãn cơ gân kheo 3x30s, lăn foam roller..."
            chips={QUICK_EXERCISES}
          />

          <View style={styles.btnRow}>
            {existing && (
              <Pressable
                onPress={() => {
                  setEditing(false);
                  setError(null);
                }}
                disabled={saving}
                style={styles.cancelBtn}
              >
                <Text style={styles.cancelBtnText}>Hủy</Text>
              </Pressable>
            )}
            <Pressable
              onPress={handleSave}
              disabled={saving}
              style={[styles.saveBtn, saving && { opacity: 0.65 }]}
            >
              {saving ? (
                <ActivityIndicator color={COLORS.white} size="small" />
              ) : (
                <Text style={styles.saveBtnText}>Lưu ghi chú phục hồi</Text>
              )}
            </Pressable>
          </View>
        </View>
      ) : existing ? (
        <View style={styles.summaryList}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Đánh giá tình trạng cơ / khớp</Text>
            <Text style={styles.summaryValue}>
              {existing.muscleJointAssessment}
            </Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Kỹ thuật đã làm</Text>
            <Text style={styles.summaryValue}>
              {existing.techniquesPerformed}
            </Text>
          </View>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryLabel}>Bài tập khuyến nghị tại nhà</Text>
            <Text style={styles.summaryValue}>{existing.homeExercises}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function SoapField({
  label,
  value,
  onChangeText,
  placeholder,
  chips,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
  chips: string[];
}) {
  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.chipRow}>
        {chips.map((chip) => (
          <Pressable
            key={chip}
            onPress={() => onChangeText(appendChipText(value, chip))}
            style={styles.chip}
          >
            <Text style={styles.chipText}>+ {chip}</Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        style={styles.textArea}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.textPlaceholder}
        multiline
        maxLength={1000}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    padding: SPACING.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: SPACING.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  editLinkBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primarySoft,
  },
  editLinkText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 8,
    borderRadius: RADII.md,
  },
  successText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primaryDark,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: SPACING.sm,
    paddingVertical: 8,
    borderRadius: RADII.md,
  },
  errorText: {
    fontSize: 12,
    color: COLORS.danger,
    flex: 1,
  },
  form: {
    gap: SPACING.md,
  },
  fieldGroup: {
    gap: 6,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.pill,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  chipText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  textArea: {
    minHeight: 68,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADII.md,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 8,
    fontSize: 13,
    color: COLORS.textPrimary,
    backgroundColor: COLORS.surfaceMuted,
    textAlignVertical: 'top',
  },
  btnRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  cancelBtn: {
    flex: 1,
    height: 42,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  saveBtn: {
    flex: 2,
    height: 42,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.white,
  },
  summaryList: {
    gap: SPACING.sm,
  },
  summaryItem: {
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADII.md,
    padding: SPACING.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 3,
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
  },
  summaryValue: {
    fontSize: 13,
    color: COLORS.textPrimary,
    lineHeight: 19,
  },
});

