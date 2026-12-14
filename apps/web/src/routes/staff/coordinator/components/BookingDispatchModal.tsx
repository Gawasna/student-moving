import React, { useEffect, useState } from 'react';
import { Alert, Modal } from 'antd';
import {
  BookingModel,
  StaffCandidateDto,
  StaffDutyStatus,
} from '@student-moving/shared';
import {
  Button,
  FormField,
  Inline,
  Input,
  LoadingState,
  Stack,
  StatusBadge,
  Text,
} from '@/design-system';
import { CheckCircle2, Clock, Truck, User, Users } from 'lucide-react';
import { bookingService } from '../../../../services/booking.service';
import { toDatetimeLocalValue } from '../../../../features/booking-document/bookingDocumentHelpers';

export interface BookingDispatchModalProps {
  booking: BookingModel | null;
  open: boolean;
  onClose: () => void;
  onDispatched: () => void;
}

export const BookingDispatchModal: React.FC<BookingDispatchModalProps> = ({
  booking,
  open,
  onClose,
  onDispatched,
}) => {
  const [candidates, setCandidates] = useState<StaffCandidateDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [scheduledAt, setScheduledAt] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const requiredStaffCount = 1 + Math.max(0, booking?.laborHelperCount ?? 0);

  useEffect(() => {
    if (!open || !booking) return;
    setSelectedIds([]);
    setScheduledAt(toDatetimeLocalValue(booking.preferredTime));
    setErrorMsg(null);
    setLoading(true);

    bookingService
      .listStaffCandidates()
      .then((res) => {
        if (res.success && res.data) {
          setCandidates(res.data);
        } else {
          setErrorMsg(res.error?.message || 'Không thể tải danh sách nhân sự.');
        }
      })
      .finally(() => setLoading(false));
  }, [open, booking?.id]);

  if (!booking) return null;

  const toggleStaff = (staffId: string) => {
    setErrorMsg(null);
    setSelectedIds((prev) => {
      if (prev.includes(staffId)) {
        return prev.filter((id) => id !== staffId);
      }
      if (requiredStaffCount === 1) {
        return [staffId];
      }
      if (prev.length >= requiredStaffCount) {
        return [...prev.slice(1), staffId];
      }
      return [...prev, staffId];
    });
  };

  const handleConfirmDispatch = async () => {
    if (selectedIds.length !== requiredStaffCount) {
      setErrorMsg(`Đơn này yêu cầu chọn đúng ${requiredStaffCount} nhân sự thực địa.`);
      return;
    }

    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await bookingService.dispatchBooking(booking.id, {
        staffIds: selectedIds,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : undefined,
      });
      if (res.success) {
        onDispatched();
        onClose();
      } else {
        setErrorMsg(res.error?.message || 'Điều phối đơn hàng thất bại.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={580}
      title={
        <Inline gap="xs" align="center">
          <Truck size={18} aria-hidden="true" />
          <span>Điều phối nhân sự — Đơn #{booking.id.slice(0, 8)}</span>
        </Inline>
      }
      footer={
        <Inline gap="sm" justify="end">
          <Button variant="secondary" htmlType="button" onClick={onClose}>
            Hủy
          </Button>
          <Button
            variant="accent"
            htmlType="button"
            loading={submitting}
            disabled={loading || selectedIds.length !== requiredStaffCount}
            onClick={() => void handleConfirmDispatch()}
            icon={<CheckCircle2 size={15} aria-hidden="true" />}
          >
            Xác nhận giao việc ({selectedIds.length}/{requiredStaffCount})
          </Button>
        </Inline>
      }
    >
      <Stack gap="md">
        <div
          style={{
            padding: '10px 12px',
            borderRadius: 8,
            border: '1px solid var(--ds-color-border-subtle)',
            background: 'var(--ds-color-bg-subtle)',
          }}
        >
          <Stack gap="xs">
            <Inline justify="space-between" align="center" wrap>
              <Text weight="semibold" variant="body-sm">
                Khách: {booking.customer?.displayName || 'Khách hàng'}
              </Text>
              <StatusBadge
                status="ACTIVE"
                label={`Cần ${requiredStaffCount} nhân sự (1 chính + ${booking.laborHelperCount ?? 0} hỗ trợ)`}
              />
            </Inline>
            <Text variant="caption" color="secondary">
              {booking.pickupAddress} → {booking.dropoffAddress}
            </Text>
          </Stack>
        </div>

        <FormField label="Thời gian triển khai dự kiến">
          <Input
            type="datetime-local"
            value={scheduledAt}
            onChange={(e) => setScheduledAt(e.target.value)}
          />
        </FormField>

        {errorMsg && <Alert type="error" showIcon message={errorMsg} />}

        <Stack gap="xs">
          <Inline justify="space-between" align="center">
            <Inline gap="xs" align="center">
              <Users size={15} aria-hidden="true" />
              <Text weight="semibold" variant="body-sm">
                Chọn nhân sự thực địa (Mỗi nhân sự = 1 nhân công bình đẳng)
              </Text>
            </Inline>
            <Text variant="caption" color="secondary">
              Đã chọn {selectedIds.length}/{requiredStaffCount}
            </Text>
          </Inline>

          {loading ? (
            <LoadingState type="skeleton" rows={3} />
          ) : candidates.length === 0 ? (
            <Alert
              type="warning"
              showIcon
              message="Không có nhân sự ACTIVE nào khả dụng trong hệ thống."
            />
          ) : (
            <Stack gap="xs">
              {candidates.map((staff) => {
                const isSelected = selectedIds.includes(staff.id);
                const dutyUi =
                  staff.dutyStatus === StaffDutyStatus.AVAILABLE
                    ? { status: 'ACTIVE', label: 'Sẵn sàng' }
                    : staff.dutyStatus === StaffDutyStatus.ON_DUTY
                      ? { status: 'ACTIVE', label: 'Đang trực ca' }
                      : staff.dutyStatus === StaffDutyStatus.BUSY
                        ? { status: 'IN_PROGRESS', label: 'Bận việc' }
                        : staff.dutyStatus === StaffDutyStatus.ON_LEAVE
                          ? { status: 'CANCELLED', label: 'Nghỉ phép' }
                          : { status: 'CREATED', label: 'Ngoài ca' };
                return (
                  <Button
                    key={staff.id}
                    variant="ghost"
                    htmlType="button"
                    onClick={() => toggleStaff(staff.id)}
                    style={{
                      width: '100%',
                      height: 'auto',
                      padding: '10px 12px',
                      justifyContent: 'space-between',
                      border: isSelected
                        ? '1.5px solid var(--ds-color-accent)'
                        : '1px solid var(--ds-color-border-subtle)',
                      background: isSelected
                        ? 'var(--ds-color-accent-subtle)'
                        : 'var(--ds-color-bg-surface)',
                    }}
                  >
                    <Inline gap="sm" align="center">
                      <User size={16} aria-hidden="true" />
                      <div style={{ textAlign: 'left' }}>
                        <Text weight="semibold" variant="body-sm">
                          {staff.displayName}
                        </Text>
                        <Text variant="caption" color="secondary">
                          {staff.phone}
                        </Text>
                      </div>
                    </Inline>
                    <Inline gap="xs" align="center">
                      <StatusBadge
                        status={dutyUi.status}
                        label={dutyUi.label}
                      />
                      <Inline gap="xs" align="center">
                        <Clock size={12} aria-hidden="true" />
                        <Text variant="caption" color="secondary">
                          {staff.activeJobCount} việc
                        </Text>
                      </Inline>
                    </Inline>
                  </Button>
                );
              })}
            </Stack>
          )}
        </Stack>
      </Stack>
    </Modal>
  );
};
