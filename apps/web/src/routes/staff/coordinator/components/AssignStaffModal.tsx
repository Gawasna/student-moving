import React, { useState, useEffect } from 'react';
import { Modal, Input, Button, Tag, Alert } from 'antd';
import {
  UserOutlined,
  CheckCircleOutlined,
  WarningOutlined,
  CarOutlined,
  StarOutlined,
  EnvironmentOutlined,
} from '@ant-design/icons';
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
  staffList = [],
  isLoading = false,
  inline = false,
}) => {
  const [selectedStaffId, setSelectedStaffId] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [scheduledAt, setScheduledAt] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (job) {
      setSelectedStaffId(job.assignedStaffId || '');
      setNote(job.notes || '');
      setScheduledAt(job.scheduledAt || '');
      setErrorMsg(null);
    }
  }, [job, open]);

  if (!job) return null;

  const handleSelectStaff = (staff: StaffProfile) => {
    const isCurrentAssigned = job.assignedStaffId === staff.id;
    const isAvailable =
      staff.dutyStatus !== StaffDutyStatus.OFF_DUTY &&
      staff.dutyStatus !== StaffDutyStatus.ON_LEAVE &&
      (staff.workload.activeJobs < staff.workload.maxCapacity || isCurrentAssigned);

    if (!isAvailable) return;

    setSelectedStaffId(staff.id);
    setErrorMsg(null);
  };

  const handleConfirm = async () => {
    if (!selectedStaffId) {
      setErrorMsg('Vui lòng chọn nhân sự thực địa để phân công.');
      return;
    }

    try {
      setIsSubmitting(true);
      setErrorMsg(null);
      await onAssign({
        jobId: job.id,
        staffId: selectedStaffId,
        note: note.trim() || undefined,
        scheduledAt: scheduledAt || undefined,
      });
      setIsSubmitting(false);
      onClose();
    } catch (err: unknown) {
      setIsSubmitting(false);
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định khi phân công.';
      setErrorMsg(msg);
    }
  };

  const getDutyStatusTag = (status: StaffDutyStatus) => {
    switch (status) {
      case StaffDutyStatus.AVAILABLE:
        return <Tag color="success">Sẵn sàng</Tag>;
      case StaffDutyStatus.ON_DUTY:
        return <Tag color="processing">Đang trực ca</Tag>;
      case StaffDutyStatus.BUSY:
        return <Tag color="warning">Bận việc</Tag>;
      case StaffDutyStatus.OFF_DUTY:
        return <Tag color="default">Ngoài ca trực</Tag>;
      case StaffDutyStatus.ON_LEAVE:
        return <Tag color="error">Nghỉ phép</Tag>;
      default:
        return <Tag>{status}</Tag>;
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
            {job.booking?.pickupAddress} ➔ {job.booking?.dropoffAddress}
          </span>
        </div>
        <div className={styles.summaryRow}>
          <span className={styles.summaryLabel}>Hiện tại phụ trách:</span>
          <span className={styles.summaryValue}>
            {job.assignedStaff?.displayName ? (
              <Tag color="blue">{job.assignedStaff.displayName}</Tag>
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
          icon={<WarningOutlined />}
          message={errorMsg}
          style={{ marginBottom: 16 }}
        />
      )}

      {/* Staff selection list */}
      <div className={styles.staffSelectContainer}>
        <div className={styles.modalFieldLabel} style={{ marginBottom: 8 }}>
          Danh sách nhân sự khả dụng ({staffList.length} nhân viên):
        </div>

        <div className={styles.staffListScroll} role="listbox" aria-label="Danh sách nhân sự">
          {staffList.map((staff) => {
            const isSelected = selectedStaffId === staff.id;
            const isCurrentAssigned = job.assignedStaffId === staff.id;
            const isAtCapacity = staff.workload.activeJobs >= staff.workload.maxCapacity;
            const isOffDuty =
              staff.dutyStatus === StaffDutyStatus.OFF_DUTY ||
              staff.dutyStatus === StaffDutyStatus.ON_LEAVE;
            const isDisabled = (isAtCapacity || isOffDuty) && !isCurrentAssigned;

            return (
              <div
                key={staff.id}
                role="option"
                aria-selected={isSelected}
                aria-disabled={isDisabled}
                data-testid={`staff-option-${staff.id}`}
                className={`${styles.staffItemCard} ${
                  isSelected ? styles.staffItemSelected : ''
                } ${isDisabled ? styles.staffItemDisabled : ''}`}
                onClick={() => handleSelectStaff(staff)}
              >
                <div className={styles.staffItemTop}>
                  <div className={styles.staffItemName}>
                    {isSelected && <CheckCircleOutlined style={{ color: 'var(--color-primary)' }} />}
                    <span>{staff.displayName}</span>
                    <span style={{ fontSize: 12, color: 'var(--color-text-muted)', fontWeight: 400 }}>
                      ({staff.phone})
                    </span>
                    {isCurrentAssigned && <Tag color="geekblue">Đang gán đơn này</Tag>}
                  </div>
                  <div>{getDutyStatusTag(staff.dutyStatus)}</div>
                </div>

                <div className={styles.staffItemDetails}>
                  <span className={styles.workloadBadge}>
                    Tải: {staff.workload.activeJobs}/{staff.workload.maxCapacity} đơn (
                    {staff.workload.utilizationRate}%)
                  </span>

                  {staff.activeArea && (
                    <span>
                      <EnvironmentOutlined /> {staff.activeArea}
                    </span>
                  )}

                  {staff.vehicleType && (
                    <span>
                      <CarOutlined /> {staff.vehicleType}
                    </span>
                  )}

                  {staff.rating && (
                    <span>
                      <StarOutlined style={{ color: '#faad14' }} /> {staff.rating.toFixed(1)}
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
        </div>
      </div>

      {/* Dispatch note */}
      <div className={styles.modalFieldGroup}>
        <label htmlFor="assign-note-input" className={styles.modalFieldLabel}>
          Ghi chú & Chỉ đạo điều phối cho nhân sự:
        </label>
        <Input.TextArea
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
      destroyOnHidden
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <UserOutlined style={{ color: 'var(--color-primary)' }} />
          <span>Điều phối Nhân sự Thực địa - #{job.id.slice(0, 8)}</span>
        </div>
      }
      onCancel={onClose}
      footer={[
        <Button key="cancel" onClick={onClose} disabled={isSubmitting}>
          Đóng
        </Button>,
        <Button
          key="submit"
          type="primary"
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
