import React, { useState, useEffect } from 'react';
import { Alert, Modal } from 'antd';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  MapPin,
  Star,
  Truck,
  User,
} from 'lucide-react';
import { JobStatus, StaffStatus } from '@student-moving/shared';
import { Button, Input, StatusBadge, TextArea } from '@/design-system';
import {
  CoordinatorJobModel,
  JobAssignmentRequest,
  StaffDutyStatus,
  StaffProfile,
  StaffSkillTag,
} from '../types';
import styles from '../styles/DispatchBoard.module.css';

export interface AssignStaffModalProps {
  job: CoordinatorJobModel | null;
  open: boolean;
  onClose: () => void;
  onAssign: (request: JobAssignmentRequest) => Promise<void> | void;
  onConflictReload?: () => Promise<void> | void;
  staffList?: StaffProfile[];
  isLoading?: boolean;
  inline?: boolean;
}

const SKILL_LABEL_MAP: Record<StaffSkillTag, string> = {
  [StaffSkillTag.HEAVY_LIFTING]: 'Bốc vác nặng',
  [StaffSkillTag.FRAGILE_CARE]: 'Đồ dễ vỡ',
  [StaffSkillTag.DISASSEMBLY]: 'Tháo lắp đồ',
  [StaffSkillTag.TRUCK_DRIVER]: 'Lái xe tải',
  [StaffSkillTag.MOTORBIKE_EXPRESS]: 'Xe máy / Ba gác',
  [StaffSkillTag.EXPEDITE]: 'Hỏa tốc',
};

export const AssignStaffModal: React.FC<AssignStaffModalProps> = ({
  job,
  open,
  onClose,
  onAssign,
  onConflictReload,
  staffList = [],
  isLoading = false,
  inline = false,
}) => {
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [staffPage, setStaffPage] = useState<number>(1);
  const [note, setNote] = useState<string>('');
  const [scheduledAt, setScheduledAt] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (job) {
      const assignedIds =
        job.assignedStaffIds && job.assignedStaffIds.length > 0
          ? job.assignedStaffIds
          : job.assignedStaffId
            ? [job.assignedStaffId]
            : [];
      setSelectedStaffIds(assignedIds);
      setSearchQuery('');
      setStaffPage(1);
      setNote(job.notes || '');
      setScheduledAt(job.scheduledAt || '');
      setErrorMsg(null);
    }
  }, [job, open]);

  if (!job) return null;

  const isStaffCurrentlyAssigned = (staffId: string) =>
    job.assignedStaffId === staffId ||
    Boolean(job.assignedStaffIds?.includes(staffId));

  const handleSelectStaff = (staff: StaffProfile) => {
    const isCurrentAssigned = isStaffCurrentlyAssigned(staff.id);
    const isAvailable =
      staff.dutyStatus !== StaffDutyStatus.OFF_DUTY &&
      staff.dutyStatus !== StaffDutyStatus.ON_LEAVE &&
      (staff.workload.activeJobs < staff.workload.maxCapacity || isCurrentAssigned);

    if (!isAvailable) return;

    setSelectedStaffIds((prev) =>
      prev.includes(staff.id)
        ? prev.filter((id) => id !== staff.id)
        : [...prev, staff.id]
    );
    setErrorMsg(null);
  };

  const handleConfirm = async () => {
    if (selectedStaffIds.length === 0) {
      setErrorMsg('Vui lòng chọn ít nhất 1 nhân sự thực địa để phân công.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg(null);
      await onAssign({
        jobId: job.id,
        staffId: selectedStaffIds[0],
        staffIds: selectedStaffIds,
        note: note.trim() || undefined,
        scheduledAt: scheduledAt || undefined,
      });
      setIsSubmitting(false);
      onClose();
    } catch (err: unknown) {
      setIsSubmitting(false);
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định khi phân công.';
      const isConflict =
        msg.includes('OCC_CONFLICT') ||
        msg.includes('409') ||
        msg.toLowerCase().includes('version');
      if (isConflict) {
        await onConflictReload?.();
        setErrorMsg(
          `${msg} Đã tự động tải lại phiên bản mới nhất của đơn, vui lòng kiểm tra và xác nhận lại.`
        );
        return;
      }
      setErrorMsg(msg);
    }
  };

  const getDutyStatusBadge = (status: StaffDutyStatus) => {
    switch (status) {
      case StaffDutyStatus.AVAILABLE:
        return <StatusBadge status={StaffStatus.ACTIVE} label="Sẵn sàng" />;
      case StaffDutyStatus.ON_DUTY:
        return <StatusBadge status={JobStatus.IN_PROGRESS} label="Đang trực ca" />;
      case StaffDutyStatus.BUSY:
        return <StatusBadge status={JobStatus.DELIVERY_INSPECTION} label="Bận việc" />;
      case StaffDutyStatus.OFF_DUTY:
        return <StatusBadge status={StaffStatus.INACTIVE} label="Ngoài ca trực" />;
      case StaffDutyStatus.ON_LEAVE:
        return <StatusBadge status={JobStatus.ABANDONED} label="Nghỉ phép" />;
      default:
        return <StatusBadge status={status} />;
    }
  };

  const modalContent = (
    <>
      {/* Job summary */}
      <div className={styles.modalSummaryCard} data-testid="assign-job-summary">
        <div className={styles.summaryRow}>
          <span className={styles.summaryLabel}>Khách hàng:</span>
          <span className={styles.summaryValue}>
            {job.booking?.customer?.displayName || 'Khách hàng'} (
            {job.booking?.customer?.phone || '--'})
          </span>
        </div>
        <div className={styles.summaryRow}>
          <span className={styles.summaryLabel}>Lộ trình:</span>
          <span className={styles.summaryValue}>
            <span>{job.booking?.pickupAddress}</span>
            <ArrowRight size={13} aria-hidden="true" />
            <span>{job.booking?.dropoffAddress}</span>
          </span>
        </div>
        <div className={styles.summaryRow}>
          <span className={styles.summaryLabel}>Hiện tại phụ trách:</span>
          <span className={styles.summaryValue}>
            {job.assignedStaff?.displayName ? (
              <span className={styles.assignedStaffBadge}>{job.assignedStaff.displayName}</span>
            ) : (
              <span className={styles.staffUnassigned}>Chưa phân công</span>
            )}
          </span>
        </div>
      </div>

      {errorMsg && (
        <Alert
          type="error"
          showIcon
          icon={<AlertTriangle size={16} aria-hidden="true" />}
          message={errorMsg}
          className={styles.modalAlert}
        />
      )}

      {/* Staff selection list */}
      <div className={styles.staffSelectContainer}>
        <div className={`${styles.modalFieldLabel} ${styles.staffSelectHeading}`}>
          Danh sách nhân sự khả dụng ({selectedStaffIds.length} đã chọn / {staffList.length} nhân viên):
        </div>
        <div style={{ marginBottom: 8 }}>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setStaffPage(1);
            }}
            placeholder="Tìm nhân viên theo tên hoặc SĐT..."
            className={styles.modalInput}
            style={{ width: '100%' }}
          />
        </div>

        <div
          className={styles.staffListScroll}
          role="listbox"
          aria-multiselectable="true"
          aria-label="Danh sách nhân sự"
        >
          {(() => {
            const PAGE_SIZE = 6;
            const q = searchQuery.trim().toLowerCase();
            const filtered = q
              ? staffList.filter(
                  (s) =>
                    s.displayName.toLowerCase().includes(q) ||
                    s.phone.toLowerCase().includes(q)
                )
              : staffList;
            const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
            const safePage = Math.min(staffPage, totalPages);
            const paged = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

            if (filtered.length === 0) {
              return (
                <div className={styles.staffPhoneMuted} style={{ padding: 12 }}>
                  Không tìm thấy nhân viên nào khớp "{searchQuery}".
                </div>
              );
            }

            return (
              <>
                {paged.map((staff) => {
                  const isSelected = selectedStaffIds.includes(staff.id);
                  const isCurrentAssigned = isStaffCurrentlyAssigned(staff.id);
                  const isAtCapacity = staff.workload.activeJobs >= staff.workload.maxCapacity;
                  const isOffDuty =
                    staff.dutyStatus === StaffDutyStatus.OFF_DUTY ||
                    staff.dutyStatus === StaffDutyStatus.ON_LEAVE;
                  const isDisabled = (isAtCapacity || isOffDuty) && !isCurrentAssigned;

                  return (
                    <div
                      key={staff.id}
                      role="option"
                      tabIndex={isDisabled ? -1 : 0}
                      aria-selected={isSelected}
                      aria-disabled={isDisabled}
                      data-testid={`staff-option-${staff.id}`}
                      className={`${styles.staffItemCard} ${
                        isSelected ? styles.staffItemSelected : ''
                      } ${isDisabled ? styles.staffItemDisabled : ''}`.trim()}
                      onClick={() => handleSelectStaff(staff)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectStaff(staff);
                        }
                      }}
                    >
                      <div className={styles.staffItemTop}>
                        <div className={styles.staffItemName}>
                          {isSelected && (
                            <CheckCircle2
                              size={15}
                              className={styles.staffSelectedIcon}
                              aria-hidden="true"
                            />
                          )}
                          <span>{staff.displayName}</span>
                          <span className={styles.staffPhoneMuted}>({staff.phone})</span>
                          {isCurrentAssigned && (
                            <span className={styles.currentAssignedPill}>Đang gán đơn này</span>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                          {staff.isOnline !== undefined && (
                            <span
                              className={styles.currentAssignedPill}
                              style={{
                                background: staff.isOnline ? '#dcfce7' : '#f1f5f9',
                                color: staff.isOnline ? '#166534' : '#64748b',
                              }}
                            >
                              {staff.isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}
                            </span>
                          )}
                          {getDutyStatusBadge(staff.dutyStatus)}
                        </div>
                      </div>

                      <div className={styles.staffItemDetails}>
                        <span className={styles.workloadBadge}>
                          Tải: {staff.workload.activeJobs}/{staff.workload.maxCapacity} đơn (
                          {staff.workload.utilizationRate}%)
                        </span>

                        {staff.activeArea && (
                          <span className={styles.staffDetailMeta}>
                            <MapPin size={12} aria-hidden="true" />
                            <span>{staff.activeArea}</span>
                          </span>
                        )}

                        {staff.vehicleType && (
                          <span className={styles.staffDetailMeta}>
                            <Truck size={12} aria-hidden="true" />
                            <span>{staff.vehicleType}</span>
                          </span>
                        )}

                        {staff.rating && (
                          <span className={styles.staffDetailMeta}>
                            <Star size={12} className={styles.ratingStarIcon} aria-hidden="true" />
                            <span>{staff.rating.toFixed(1)}</span>
                          </span>
                        )}
                      </div>

                      {staff.skills && staff.skills.length > 0 && (
                        <div className={styles.skillsContainer}>
                          {staff.skills.map((sk) => (
                            <span key={sk} className={styles.skillPill}>
                              {SKILL_LABEL_MAP[sk] || sk}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
                {totalPages > 1 && (
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      paddingTop: 8,
                    }}
                  >
                    <span className={styles.staffPhoneMuted}>
                      Trang {safePage}/{totalPages} ({filtered.length} nhân sự)
                    </span>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        type="button"
                        className={styles.cancelBtn}
                        disabled={safePage <= 1}
                        onClick={() => setStaffPage((p) => Math.max(1, p - 1))}
                      >
                        Trước
                      </button>
                      <button
                        type="button"
                        className={styles.cancelBtn}
                        disabled={safePage >= totalPages}
                        onClick={() => setStaffPage((p) => Math.min(totalPages, p + 1))}
                      >
                        Sau
                      </button>
                    </div>
                  </div>
                )}
              </>
            );
          })()}
        </div>
      </div>

      {/* Dispatch note */}
      <div className={styles.modalFieldGroup}>
        <label htmlFor="assign-note-input" className={styles.modalFieldLabel}>
          Ghi chú & Chỉ đạo điều phối cho nhân sự:
        </label>
        <TextArea
          id="assign-note-input"
          data-testid="assign-note-input"
          rows={3}
          placeholder="Nhập hướng dẫn cụ thể (ví dụ: chú ý đóng gói màn hình máy tính, mang theo xe kéo...)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
      </div>

      {/* Scheduled time */}
      <div className={styles.modalFieldGroup}>
        <label htmlFor="assign-schedule-input" className={styles.modalFieldLabel}>
          Thời gian hẹn triển khai:
        </label>
        <Input
          id="assign-schedule-input"
          data-testid="assign-schedule-input"
          placeholder="VD: 2026-11-02T14:00:00.000Z hoặc Giờ hẹn cụ thể"
          value={scheduledAt}
          onChange={(e) => setScheduledAt(e.target.value)}
        />
      </div>
    </>
  );

  if (inline) {
    return (
      <div data-testid="assign-staff-modal-inline" className={styles.modalContainer}>
        {modalContent}
      </div>
    );
  }

  return (
    <Modal
      open={open}
      centered
      destroyOnHidden
      title={
        <div className={styles.modalTitleRow}>
          <User size={16} className={styles.modalTitleIcon} aria-hidden="true" />
          <span>Điều phối Nhân sự Thực địa - #{job.id.slice(0, 8)}</span>
        </div>
      }
      onCancel={onClose}
      footer={[
        <Button key="cancel" variant="secondary" onClick={onClose} disabled={isSubmitting}>
          Đóng
        </Button>,
        <Button
          key="submit"
          variant="primary"
          loading={isSubmitting || isLoading}
          data-testid="assign-submit-button"
          onClick={handleConfirm}
        >
          Xác nhận phân công
        </Button>,
      ]}
      width={680}
    >
      {modalContent}
    </Modal>
  );
};
