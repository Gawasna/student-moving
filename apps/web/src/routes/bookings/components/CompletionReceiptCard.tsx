import React from 'react';
import { CheckCircle2, FileCheck2, PhoneCall, UserCheck } from 'lucide-react';
import { CustomerBookingTrackingReceiptDto } from '@student-moving/shared';
import { Heading, Inline, Stack, Text } from '@/design-system';
import styles from '../BookingsPage.module.css';

export interface CompletionReceiptCardProps {
  receipt: CustomerBookingTrackingReceiptDto;
}

export const CompletionReceiptCard: React.FC<CompletionReceiptCardProps> = ({ receipt }) => {
  const formatTime = (iso: string | null) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('vi-VN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  };

  return (
    <div className={styles.receiptCard}>
      <Stack gap="sm">
        <Inline gap="xs" align="center">
          <CheckCircle2 size={20} className={styles.receiptIcon} aria-hidden="true" />
          <Heading level={3} className={styles.receiptHeading}>
            Biên bản nghiệm thu bàn giao
          </Heading>
        </Inline>

        <Text variant="secondary" className={styles.smallText}>
          Đơn chuyển trọ đã hoàn tất và được xác nhận bàn giao tại điểm đến.
        </Text>

        <div className={styles.infoRow}>
          <Text variant="secondary" className={styles.smallText}>
            Thời gian nghiệm thu
          </Text>
          <Text weight="semibold" className={styles.smallText}>
            {formatTime(receipt.confirmedAt)}
          </Text>
        </div>

        <div className={styles.infoRow}>
          <Text variant="secondary" className={styles.smallText}>
            Nhân viên bàn giao
          </Text>
          <Inline gap="xs" align="center">
            <UserCheck size={14} className={styles.receiptIcon} aria-hidden="true" />
            <Text weight="semibold" className={styles.smallText}>
              {receipt.confirmedByName}
            </Text>
          </Inline>
        </div>

        {receipt.signerName && (
          <div className={styles.infoRow}>
            <Text variant="secondary" className={styles.smallText}>
              Người xác nhận ký nhận
            </Text>
            <Inline gap="xs" align="center">
              <FileCheck2 size={14} className={styles.receiptIcon} aria-hidden="true" />
              <Text weight="semibold" className={styles.smallText}>
                {receipt.signerName}
                {receipt.signedAt ? ` (${formatTime(receipt.signedAt)})` : ''}
              </Text>
            </Inline>
          </div>
        )}

        {receipt.note && (
          <div className={styles.infoRow}>
            <Text variant="secondary" className={styles.smallText}>
              Ghi chú bàn giao
            </Text>
            <Text className={styles.smallText}>{receipt.note}</Text>
          </div>
        )}

        <Inline gap="xs" align="center" className={styles.receiptFooter}>
          <PhoneCall size={14} className={styles.metaIcon} aria-hidden="true" />
          <Text variant="secondary" className={styles.captionText}>
            Cần hỗ trợ sau bàn giao? Liên hệ tổng đài CSKH: <a href="tel:19001234">1900 1234</a>
          </Text>
        </Inline>
      </Stack>
    </div>
  );
};
