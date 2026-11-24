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
          <CheckCircle2 size={20} color="var(--color-success)" />
          <Heading level={3} style={{ margin: 0, color: 'var(--color-success)' }}>
            Biên bản nghiệm thu bàn giao
          </Heading>
        </Inline>

        <Text variant="secondary" style={{ fontSize: 13 }}>
          Đơn chuyển trọ đã hoàn tất và được xác nhận bàn giao tại điểm đến.
        </Text>

        <div className={styles.infoRow}>
          <Text variant="secondary" style={{ fontSize: 13 }}>
            Thời gian nghiệm thu
          </Text>
          <Text weight="semibold" style={{ fontSize: 13 }}>
            {formatTime(receipt.confirmedAt)}
          </Text>
        </div>

        <div className={styles.infoRow}>
          <Text variant="secondary" style={{ fontSize: 13 }}>
            Nhân viên bàn giao
          </Text>
          <Inline gap="xs" align="center">
            <UserCheck size={14} color="var(--color-success)" />
            <Text weight="semibold" style={{ fontSize: 13 }}>
              {receipt.confirmedByName}
            </Text>
          </Inline>
        </div>

        {receipt.signerName && (
          <div className={styles.infoRow}>
            <Text variant="secondary" style={{ fontSize: 13 }}>
              Người xác nhận ký nhận
            </Text>
            <Inline gap="xs" align="center">
              <FileCheck2 size={14} color="var(--color-success)" />
              <Text weight="semibold" style={{ fontSize: 13 }}>
                {receipt.signerName}
                {receipt.signedAt ? ` (${formatTime(receipt.signedAt)})` : ''}
              </Text>
            </Inline>
          </div>
        )}

        {receipt.note && (
          <div className={styles.infoRow}>
            <Text variant="secondary" style={{ fontSize: 13 }}>
              Ghi chú bàn giao
            </Text>
            <Text style={{ fontSize: 13 }}>{receipt.note}</Text>
          </div>
        )}

        <Inline gap="xs" align="center" style={{ paddingTop: 4 }}>
          <PhoneCall size={14} color="var(--color-text-secondary)" />
          <Text variant="secondary" style={{ fontSize: 12 }}>
            Cần hỗ trợ sau bàn giao? Liên hệ tổng đài CSKH: <a href="tel:19001234">1900 1234</a>
          </Text>
        </Inline>
      </Stack>
    </div>
  );
};
