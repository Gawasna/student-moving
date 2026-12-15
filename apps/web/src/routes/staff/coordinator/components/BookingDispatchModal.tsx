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
import { CheckCircle2, Clock, Search, Truck, User, Users } from 'lucide-react';
import { bookingService } from '../../../../services/booking.service';
import { toDatetimeLocalValue } from '../../../../features/booking-document/bookingDocumentHelpers';

const CANDIDATES_PAGE_SIZE = 6;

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
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const requiredStaffCount = 1 + Math.max(0, booking?.laborHelperCount ?? 0);

  useEffect(() => {
    if (!open || !booking) return;
    setSelectedIds([]);
    setSearchQuery('');
    setPage(1);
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
      centered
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

          <div style={{ marginBottom: 8 }}>
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm nhân viên theo tên hoặc SĐT..."
              prefix={<Search size={14} aria-hidden="true" />}
            />
          </div>
          {loading ? (
            <LoadingState type="skeleton" rows={3} />
          ) : candidates.length === 0 ? (
            <Alert
              type="warning"
              showIcon
              message="Không có nhân sự ACTIVE nào khả dụng trong hệ thống."
            />
          ) : (() => {
            const q = searchQuery.trim().toLowerCase();
            const filtered = q
              ? candidates.filter(
                  (s) =>
                    s.displayName.toLowerCase().includes(q) ||
                    s.phone.toLowerCase().includes(q)
                )
              : candidates;
            const totalPages = Math.max(1, Math.ceil(filtered.length / CANDIDATES_PAGE_SIZE));
            const safePage = Math.min(page, totalPages);
            const paged = filtered.slice(
              (safePage - 1) * CANDIDATES_PAGE_SIZE,
              safePage * CANDIDATES_PAGE_SIZE
            );

            if (filtered.length === 0) {
              return (
                <Text variant="caption" color="secondary">
                  Không tìm thấy nhân viên nào khớp "{searchQuery}".
                </Text>
              );
            }

            return (
              <>
                <Stack gap="xs">
                  {paged.map((staff) => {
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
                        <Inline gap="xs" align="center" wrap>
                          {staff.isOnline !== undefined && (
                            <StatusBadge
                              status={staff.isOnline ? 'ACTIVE' : 'CREATED'}
                              label={staff.isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}
                            />
                          )}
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
                {totalPages > 1 && (
                  <Inline justify="space-between" align="center" style={{ marginTop: 8 }}>
                    <Text variant="caption" color="secondary">
                      Trang {safePage}/{totalPages} ({filtered.length} nhân sự)
                    </Text>
                    <Inline gap="xs">
                      <Button
                        size="small"
                        variant="secondary"
                        htmlType="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        Trước
                      </Button>
                      <Button
                        size="small"
                        variant="secondary"
                        htmlType="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      >
                        Sau
                      </Button>
                    </Inline>
                  </Inline>
                )}
              </>
            );
          })()}
        </Stack>
      </Stack>
    </Modal>
  );
};
