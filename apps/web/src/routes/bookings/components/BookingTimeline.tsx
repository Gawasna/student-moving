import React from 'react';
import { Steps, Alert } from 'antd';
import {
  ClipboardCheck,
  CalendarCheck,
  Truck,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { CustomerBookingTrackingDto } from '@student-moving/shared';
import { Stack, Text } from '@/design-system';
import styles from '../BookingsPage.module.css';

export interface BookingTimelineProps {
  tracking: CustomerBookingTrackingDto;
  createdAt: string;
  cancelledAt?: string | null;
  cancellationReason?: string | null;
}

export const BookingTimeline: React.FC<BookingTimelineProps> = ({
  tracking,
  createdAt,
  cancelledAt,
  cancellationReason,
}) => {
  const formatTime = (iso: string | null | undefined) => {
    if (!iso) return null;
    return new Date(iso).toLocaleString('vi-VN', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  };

  if (tracking.phase === 'CANCELLED') {
    return (
      <Stack gap="sm">
        <Alert
          type="error"
          showIcon
          icon={<XCircle size={18} aria-hidden="true" />}
          message="Đơn chuyển trọ đã được hủy"
          description={
            <Stack gap="xs">
              {cancelledAt && (
                <Text variant="secondary" className={styles.smallText}>
                  Thời gian hủy: {formatTime(cancelledAt)}
                </Text>
              )}
              {cancellationReason && (
                <Text className={styles.smallText}>
                  Lý do: {cancellationReason}
                </Text>
              )}
            </Stack>
          }
        />
      </Stack>
    );
  }

  const phaseIndexMap: Record<string, number> = {
    CREATED: 0,
    CONFIRMED: 1,
    IN_PROGRESS: 2,
    IN_TRANSIT: 2,
    COMPLETED: 3,
  };

  const currentStep = phaseIndexMap[tracking.phase] ?? 0;

  return (
    <Steps
      direction="vertical"
      current={currentStep}
      status={tracking.phase === 'COMPLETED' ? 'finish' : 'process'}
      items={[
        {
          title: 'Đã tiếp nhận (CREATED)',
          description: `Hệ thống đã ghi nhận yêu cầu lúc ${formatTime(createdAt) || ''}`,
          icon: <ClipboardCheck size={18} aria-hidden="true" />,
        },
        {
          title: 'Đã xác nhận (CONFIRMED)',
          description:
            currentStep >= 1
              ? 'Điều phối viên đã xác nhận lịch trình và phương án xe.'
              : 'Đang chờ điều phối viên liên hệ xác nhận.',
          icon: <CalendarCheck size={18} aria-hidden="true" />,
        },
        {
          title: 'Đang thực hiện (IN_PROGRESS / IN_TRANSIT)',
          description:
            currentStep >= 2
              ? tracking.pickupCheckinAt
                ? `Nhân viên đã check-in tại điểm lấy đồ lúc ${formatTime(tracking.pickupCheckinAt)}`
                : 'Đội ngũ vận chuyển đang triển khai nhận và chuyển đồ.'
              : 'Xe và nhân viên sẽ được điều động theo giờ hẹn.',
          icon: <Truck size={18} aria-hidden="true" />,
        },
        {
          title: 'Hoàn tất (COMPLETED)',
          description:
            currentStep >= 3
              ? `Đồ đạc đã được bàn giao an toàn${tracking.deliveryAt ? ` lúc ${formatTime(tracking.deliveryAt)}` : ''}.`
              : 'Xác nhận nghiệm thu khi đồ đạc đến nơi an toàn.',
          icon: <CheckCircle2 size={18} aria-hidden="true" />,
        },
      ]}
    />
  );
};
