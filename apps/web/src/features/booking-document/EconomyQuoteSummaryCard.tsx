import React from 'react';
import type { EconomyQuoteBreakdown } from '@student-moving/shared';
import { Box, Inline, Stack, StatusBadge, Text } from '@/design-system';
import { Receipt } from 'lucide-react';
import styles from './BookingDocumentSheet.module.css';

export interface EconomyQuoteSummaryCardProps {
  breakdown?: EconomyQuoteBreakdown | null;
  estimatedPrice?: number | null;
  finalPrice?: number | null;
  isPreliminary?: boolean;
}

const formatVnd = (amount: number): string => `${amount.toLocaleString('vi-VN')}đ`;

export const EconomyQuoteSummaryCard: React.FC<EconomyQuoteSummaryCardProps> = ({
  breakdown,
  estimatedPrice,
  finalPrice,
  isPreliminary,
}) => {
  const displayTotal = finalPrice ?? breakdown?.baseTotalVnd ?? estimatedPrice ?? null;
  const preliminaryFlag = isPreliminary ?? breakdown?.isPreliminary ?? true;

  return (
    <Box surface="subtle" border radius="md" className={styles.quoteCard}>
      <Stack gap="sm">
        <Inline justify="space-between" align="center" wrap>
          <Inline gap="xs" align="center">
            <Receipt size={16} aria-hidden="true" />
            <Text weight="semibold" variant="body-sm">
              {finalPrice != null ? 'Chi phí đã chốt' : 'Dự toán chi phí'}
            </Text>
          </Inline>
          {finalPrice != null ? (
            <StatusBadge status="CONFIRMED" label="Giá chốt" />
          ) : preliminaryFlag ? (
            <StatusBadge status="PENDING_SYNC" label="Tạm tính sơ bộ" />
          ) : (
            <StatusBadge status="ACTIVE" label="Đủ thông số" />
          )}
        </Inline>

        {displayTotal != null ? (
          <div className={styles.quoteTotalRow}>
            <span className={styles.quoteTotalAmount}>{formatVnd(displayTotal)}</span>
            {breakdown && (
              <Text variant="caption" color="secondary">
                Quãng đường: {breakdown.distance.transitRoadKm} km
              </Text>
            )}
          </div>
        ) : (
          <Text variant="caption" color="secondary">
            Chưa có tọa độ bản đồ. Có thể lưu tờ đơn cơ bản và nhờ điều phối viên ghim tọa độ trong chat.
          </Text>
        )}

        {breakdown && (
          <div className={styles.quoteBreakdownList}>
            <div className={styles.quoteBreakdownRow}>
              <span>Vận chuyển ({breakdown.vehicleTier})</span>
              <span>{formatVnd(breakdown.subtotals.transportVnd)}</span>
            </div>
            {breakdown.subtotals.laborVnd > 0 && (
              <div className={styles.quoteBreakdownRow}>
                <span>Nhân công bốc xếp</span>
                <span>{formatVnd(breakdown.subtotals.laborVnd)}</span>
              </div>
            )}
            {breakdown.subtotals.bulkyItemsVnd > 0 && (
              <div className={styles.quoteBreakdownRow}>
                <span>Đồ cồng kềnh</span>
                <span>{formatVnd(breakdown.subtotals.bulkyItemsVnd)}</span>
              </div>
            )}
            {breakdown.subtotals.frictionVnd > 0 && (
              <div className={styles.quoteBreakdownRow}>
                <span>Địa hình (tầng / hẻm)</span>
                <span>{formatVnd(breakdown.subtotals.frictionVnd)}</span>
              </div>
            )}
          </div>
        )}
      </Stack>
    </Box>
  );
};
