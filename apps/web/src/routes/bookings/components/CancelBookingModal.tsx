import React, { useEffect, useState } from 'react';
import { Alert } from 'antd';
import { ConfirmDialog, OfflineBanner, Stack, Text } from '@/design-system';
import { bookingService } from '../../../services/booking.service';
import styles from '../BookingsPage.module.css';

export interface CancelBookingModalProps {
  open: boolean;
  bookingId: string;
  isOffline?: boolean;
  onClose: () => void;
  onSuccess: () => void;
  onUnauthorized?: () => void;
}

export const CancelBookingModal: React.FC<CancelBookingModalProps> = ({
  open,
  bookingId,
  isOffline = false,
  onClose,
  onSuccess,
  onUnauthorized,
}) => {
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setSubmitError(null);
    }
  }, [open]);

  const handleConfirm = async (reason?: string) => {
    if (isOffline) {
      setSubmitError('Bạn đang ngoại tuyến. Vui lòng kết nối Internet để hủy lịch đặt.');
      return;
    }

    const trimmedReason = (reason ?? '').trim();
    if (trimmedReason.length < 5) {
      return;
    }

    setSubmitError(null);
    setIsSubmitting(true);

    const res = await bookingService.cancelBooking(bookingId, trimmedReason);
    setIsSubmitting(false);

    if (res.success) {
      onSuccess();
      return;
    }

    if (res.error?.unauthorized && onUnauthorized) {
      onUnauthorized();
      return;
    }

    setSubmitError(res.error?.message || 'Không thể hủy lịch đặt. Vui lòng thử lại.');
  };

  const handleCancelModal = () => {
    if (isSubmitting) return;
    setSubmitError(null);
    onClose();
  };

  return (
    <ConfirmDialog
      open={open}
      severity="danger"
      title="Xác nhận hủy lịch chuyển trọ"
      confirmText="Xác nhận hủy lịch"
      cancelText="Giữ lại lịch"
      requireReason
      minReasonLength={5}
      reasonLabel="Lý do hủy lịch"
      reasonPlaceholder="Ví dụ: Em đổi ngày chuyển phòng sang cuối tuần sau"
      loading={isSubmitting}
      onConfirm={handleConfirm}
      onCancel={handleCancelModal}
      description={
        <Stack gap="sm">
          <Text variant="secondary" className={styles.modalDesc}>
            Thao tác hủy lịch sẽ cập nhật trạng thái đơn sang <strong>CANCELLED</strong> và thông báo cho bộ phận điều phối.
          </Text>
          <OfflineBanner
            isOffline={isOffline}
            message="Bạn đang ngoại tuyến. Không thể hủy lịch đặt khi mất kết nối mạng."
          />
          {submitError && (
            <Alert type="error" showIcon message={submitError} role="alert" />
          )}
        </Stack>
      }
    />
  );
};
