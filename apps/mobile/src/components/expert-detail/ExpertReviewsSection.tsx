import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { PublicReviewItem } from '../../services/expertsApi';
import { COLORS, RADII, SPACING } from '../../theme/tokens';

interface ExpertReviewsSectionProps {
  ratingCount: number;
  reviews: PublicReviewItem[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}

export function ExpertReviewsSection({
  ratingCount,
  reviews,
  loading,
  error,
  onRetry,
}: ExpertReviewsSectionProps) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>
        Đánh giá từ khách hàng ({ratingCount})
      </Text>
      {loading ? (
        <View style={styles.emptyBox}>
          <ActivityIndicator color={COLORS.primary} />
          <Text style={styles.emptyText}>Đang tải đánh giá...</Text>
        </View>
      ) : error ? (
        <View style={styles.emptyBox}>
          <Ionicons
            name="alert-circle-outline"
            size={24}
            color={COLORS.danger}
          />
          <Text style={styles.emptyText}>Không tải được đánh giá.</Text>
          <Pressable onPress={onRetry} style={styles.retryInlineBtn}>
            <Text style={styles.retryInlineBtnText}>Thử lại</Text>
          </Pressable>
        </View>
      ) : reviews.length === 0 ? (
        <View style={styles.emptyBox}>
          <Ionicons
            name="chatbubble-ellipses-outline"
            size={24}
            color={COLORS.textPlaceholder}
          />
          <Text style={styles.emptyText}>
            {ratingCount > 0
              ? `Chuyên gia đã có ${ratingCount} lượt đánh giá điểm sao. Nhận xét văn bản chi tiết sẽ sớm được hiển thị.`
              : 'Chưa có nhận xét chi tiết nào. Đánh giá thực tế sẽ hiển thị sau khi hoàn thành buổi hẹn.'}
          </Text>
        </View>
      ) : (
        reviews.map((rev) => (
          <View key={rev.id} style={styles.reviewCard}>
            <View style={styles.reviewTop}>
              <Text style={styles.reviewAuthor}>{rev.authorName}</Text>
              <Text style={styles.reviewStars}>★ {rev.rating.toFixed(1)}</Text>
            </View>
            {rev.comment && (
              <Text style={styles.reviewComment}>{rev.comment}</Text>
            )}
          </View>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
    alignItems: 'center',
    gap: 6,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 18,
  },
  retryInlineBtn: {
    marginTop: 4,
    minHeight: 44,
    paddingHorizontal: SPACING.lg,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryInlineBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.white,
  },
  reviewCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 4,
  },
  reviewTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewAuthor: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  reviewStars: {
    fontSize: 13,
    fontWeight: '700',
    color: '#D97706',
  },
  reviewComment: {
    fontSize: 13,
    lineHeight: 18,
    color: COLORS.textBody,
  },
});
