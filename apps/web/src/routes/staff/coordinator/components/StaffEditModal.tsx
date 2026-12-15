import React, { useState, useEffect } from 'react';
import { Alert, Modal } from 'antd';
import { Phone, User } from 'lucide-react';
import { StaffRole } from '@student-moving/shared';
import { Button, FormField, Input, Select } from '@/design-system';
import {
  StaffDutyStatus,
  StaffProfile,
  StaffSkillTag,
} from '../types';
import styles from '../styles/StaffManagement.module.css';

export interface StaffEditModalProps {
  open: boolean;
  staff?: StaffProfile | null;
  onClose: () => void;
  onSave: (payload: Partial<StaffProfile> & { initialPassword?: string }) => Promise<void> | void;
  isLoading?: boolean;
  inline?: boolean;
}

const VN_PHONE_REGEX = /^(03|05|07|08|09)\d{8}$/;

export const StaffEditModal: React.FC<StaffEditModalProps> = ({
  open,
  staff,
  onClose,
  onSave,
  isLoading = false,
  inline = false,
}) => {
  const [displayName, setDisplayName] = useState(staff?.displayName || '');
  const [phone, setPhone] = useState(staff?.phone || '');
  const [role, setRole] = useState<StaffRole>(staff?.role || StaffRole.STAFF);
  const [dutyStatus, setDutyStatus] = useState<StaffDutyStatus>(
    staff?.dutyStatus || StaffDutyStatus.AVAILABLE
  );
  const [activeArea, setActiveArea] = useState(staff?.activeArea || 'Hải Châu - Trung tâm');
  const [vehicleType, setVehicleType] = useState(staff?.vehicleType || 'Xe ba gác điện');
  const [skills, setSkills] = useState<StaffSkillTag[]>(
    staff?.skills || [StaffSkillTag.HEAVY_LIFTING]
  );
  const [maxCapacity, setMaxCapacity] = useState<number>(staff?.workload?.maxCapacity || 3);
  const [rating, setRating] = useState<number>(staff?.rating ?? 5.0);
  const [initialPassword, setInitialPassword] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (staff) {
      setDisplayName(staff.displayName || '');
      setPhone(staff.phone || '');
      setRole(staff.role || StaffRole.STAFF);
      setDutyStatus(staff.dutyStatus || StaffDutyStatus.AVAILABLE);
      setActiveArea(staff.activeArea || '');
      setVehicleType(staff.vehicleType || '');
      setSkills(staff.skills || []);
      setMaxCapacity(staff.workload?.maxCapacity || 3);
      setRating(staff.rating ?? 5.0);
      setInitialPassword('');
    } else {
      setDisplayName('');
      setPhone('');
      setInitialPassword('');
      setRole(StaffRole.STAFF);
      setDutyStatus(StaffDutyStatus.AVAILABLE);
      setActiveArea('Hải Châu - Trung tâm');
      setVehicleType('Xe ba gác điện');
      setSkills([StaffSkillTag.HEAVY_LIFTING]);
      setMaxCapacity(3);
      setRating(5.0);
    }
    setValidationError(null);
  }, [staff, open]);

  const handleSubmit = async () => {
    const trimmedName = displayName.trim();
    if (!trimmedName || trimmedName.length < 2) {
      setValidationError('Họ và tên nhân sự là bắt buộc (tối thiểu 2 ký tự).');
      return;
    }

    const trimmedPhone = phone.trim();
    if (!trimmedPhone || !VN_PHONE_REGEX.test(trimmedPhone)) {
      setValidationError('Số điện thoại không hợp lệ (yêu cầu 10 chữ số chuẩn di động Việt Nam).');
      return;
    }

    if (!staff?.id && initialPassword.trim().length < 6) {
      setValidationError('Mật khẩu khởi tạo phải có ít nhất 6 ký tự.');
      return;
    }

    setValidationError(null);

    const payload: Partial<StaffProfile> & { initialPassword?: string } = {
      displayName: trimmedName,
      phone: trimmedPhone,
      role,
      dutyStatus,
      activeArea: activeArea || undefined,
      vehicleType: vehicleType || undefined,
      skills,
      workload: staff
        ? {
            ...staff.workload,
            maxCapacity,
            utilizationRate: Math.min(
              100,
              Math.round((staff.workload.activeJobs / maxCapacity) * 100)
            ),
          }
        : {
            activeJobs: 0,
            maxCapacity,
            completedToday: 0,
            incidentCount: 0,
            utilizationRate: 0,
          },
      rating,
    };

    if (staff?.id) {
      payload.id = staff.id;
    } else {
      payload.initialPassword = initialPassword;
    }

    try {
      await onSave(payload);
      onClose();
    } catch (err: unknown) {
      setValidationError(
        err instanceof Error ? err.message : 'Không thể lưu thông tin nhân sự.'
      );
    }
  };

  const isEditing = Boolean(staff?.id);

  const modalTitle = isEditing
    ? `Chỉnh sửa hồ sơ nhân sự: ${staff?.displayName}`
    : 'Thêm mới nhân sự vào đội ngũ';

  const modalBody = (
    <div className={styles.modalFormWrapper}>
      {validationError && (
        <Alert
          type="error"
          message={validationError}
          showIcon
          className={styles.modalAlert}
        />
      )}

      <div className={styles.formGrid}>
        {/* Display Name */}
        <div className={styles.formGridFull}>
          <FormField label="Họ và tên" required>
            <Input
              prefix={<User size={14} aria-hidden="true" />}
              placeholder="VD: Nguyễn Văn An"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={60}
            />
          </FormField>
        </div>

        {/* Phone Number */}
        <div>
          <FormField label="Số điện thoại" required>
            <Input
              prefix={<Phone size={14} aria-hidden="true" />}
              placeholder="VD: 0988000111"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={12}
            />
          </FormField>
        </div>

        {/* Role */}
        <div>
          <FormField label="Vai trò vận hành" required>
            <Select
              className={styles.fullWidthControl}
              value={StaffRole.STAFF}
              disabled
              onChange={() => setRole(StaffRole.STAFF)}
              options={[
                { value: StaffRole.STAFF, label: 'Nhân sự thực địa (Staff)' },
              ]}
            />
          </FormField>
        </div>

        {!isEditing && (
          <div>
            <FormField label="Mật khẩu khởi tạo (bắt buộc đổi lần đầu)" required>
              <Input
                type="password"
                value={initialPassword}
                onChange={(e) => setInitialPassword(e.target.value)}
                placeholder="Tối thiểu 6 ký tự"
              />
            </FormField>
          </div>
        )}
      </div>
    </div>
  );

  if (inline) {
    return (
      <div data-testid="staff-edit-modal-inline" className={styles.inlineModalRoot}>
        <h3 className={styles.inlineModalTitle}>{modalTitle}</h3>
        {modalBody}
        <div className={styles.inlineModalFooter}>
          <Button variant="secondary" onClick={onClose}>
            Hủy bỏ
          </Button>
          <Button variant="primary" onClick={handleSubmit}>
            {isEditing ? 'Lưu thay đổi' : 'Tạo mới nhân sự'}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <Modal
      open={open}
      centered
      title={modalTitle}
      onCancel={onClose}
      footer={[
        <Button key="cancel" variant="secondary" onClick={onClose} disabled={isLoading}>
          Hủy bỏ
        </Button>,
        <Button
          key="submit"
          variant="primary"
          onClick={handleSubmit}
          loading={isLoading}
        >
          {isEditing ? 'Lưu thay đổi' : 'Tạo mới nhân sự'}
        </Button>,
      ]}
      destroyOnHidden
      width={640}
    >
      {modalBody}
    </Modal>
  );
};
