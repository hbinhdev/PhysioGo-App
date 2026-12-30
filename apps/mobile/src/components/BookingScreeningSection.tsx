import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { BookingHealthScreening } from '../services/authApi';
import { COLORS, RADII, SPACING } from '../theme/tokens';

interface BookingScreeningSectionProps {
  screening: BookingHealthScreening | null;
}

export function BookingScreeningSection({
  screening,
}: BookingScreeningSectionProps) {
  return (
    <View style={styles.sectionCard}>
      <View style={styles.screeningHead}>
        <Text style={styles.sectionTitle}>Phiếu sàng lọc an toàn</Text>
        {screening && (
          <View style={styles.painBadge}>
            <Text style={styles.painBadgeText}>
              Mức đau/căng: {screening.painLevel}/10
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
                <Ionicons name="warning" size={16} color={COLORS.danger} />
                <Text style={styles.alertTitle}>Lưu ý an toàn</Text>
              </View>
              {screening.medicalAlerts.map((alert) => (
                <Text key={alert} style={styles.alertItem}>
                  • {alert}
                </Text>
              ))}
            </View>
          )}

          <View style={styles.subGroup}>
            <Text style={styles.subLabel}>Vùng căng cơ / cần phục hồi</Text>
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
  );
}

const styles = StyleSheet.create({
  sectionCard: {
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 10,
  },
  screeningHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  painBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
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
    fontSize: 13.5,
    color: COLORS.textMuted,
  },
  alertBox: {
    borderRadius: RADII.md,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: SPACING.md,
    gap: 4,
  },
  alertHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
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
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  notesText: {
    fontSize: 13.5,
    color: COLORS.textSecondary,
    lineHeight: 20,
  },
});

