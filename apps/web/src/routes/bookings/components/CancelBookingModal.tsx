import React, { useState } from 'react';
import { Modal, Alert } from 'antd';
import { AlertTriangle } from 'lucide-react';
import { Button, FormField, Input, Stack, Text } from '@/design-system';
import { bookingService } from '../../../services/booking.service';

export interface CancelBookingModalProps {
  open: boolean;
  bookingId: string;
  onClose: () => void;
  onSuccess: () => void;
  onUnauthorized?: () => void;
}

export const CancelBookingModal: React.FC<CancelBookingModalProps> = ({
  open,
  bookingId,
  onClose,
  onSuccess,
  onUnauthorized,
}) => {
  const [reason, setReason] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const validateReason = (value: string): string | null => {
    const trimmed = value.trim();
    if (!trimmed) {
      return 'Vui lòng nhập lý do hủy lịch chuyển trọ.';
    }
    if (trimmed.length < 5) {
      return 'Lý do hủy lịch phải có tối thiểu 5 ký tự.';
    }
    return null;
  };

  const handleConfirm = async () => {
    const validationErr = validateReason(reason);
    if (validationErr) {
      setFieldError(validationErr);
      return;
    }

    setFieldError(null);
    setSubmitError(null);
    setIsSubmitting(true);

    const res = await bookingService.cancelBooking(bookingId, reason);
    setIsSubmitting(false);

    if (res.success) {
      setReason('');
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
    setFieldError(null);
    setSubmitError(null);
    onClose();
  };

  return (
    <Modal
      open={open}
      onCancel={handleCancelModal}
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <AlertTriangle size={18} color="var(--color-danger)" />
          <span>Xác nhận hủy lịch chuyển trọ</span>
        </div>
      }
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button
            variant="default"
            onClick={handleCancelModal}
            disabled={isSubmitting}
            style={{ minHeight: 44 }}
          >
            Giữ lại lịch
          </Button>
          <Button
            variant="danger"
            onClick={handleConfirm}
            loading={isSubmitting}
            style={{ minHeight: 44 }}
          >
            Xác nhận hủy lịch
          </Button>
        </div>
      }
      destroyOnClose
    >
      <Stack gap="md" style={{ marginTop: 12 }}>
        <Text variant="secondary" style={{ fontSize: 13 }}>
          Thao tác hủy lịch sẽ cập nhật trạng thái đơn sang <strong>CANCELLED</strong> và thông báo cho bộ phận điều phối.
        </Text>

        {submitError && (
          <Alert type="error" showIcon message={submitError} role="alert" />
        )}

        <FormField
          label="Lý do hủy lịch"
          required
          error={fieldError || undefined}
          helperText="Tối thiểu 5 ký tự để bộ phận điều phối ghi nhận."
        >
          <Input
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (fieldError) setFieldError(null);
            }}
            onBlur={() => setFieldError(validateReason(reason))}
            placeholder="Ví dụ: Em đổi ngày chuyển phòng sang cuối tuần sau"
            disabled={isSubmitting}
            maxLength={250}
          />
        </FormField>
      </Stack>
    </Modal>
  );
};
