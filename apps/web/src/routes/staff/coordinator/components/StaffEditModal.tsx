import React, { useState, useEffect } from 'react';
import { Alert, InputNumber, Modal } from 'antd';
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

const SKILL_OPTIONS = [
  { value: StaffSkillTag.HEAVY_LIFTING, label: 'Bốc vác đồ nặng (Heavy Lifting)' },
  { value: StaffSkillTag.FRAGILE_CARE, label: 'Đóng gói đồ dễ vỡ (Fragile Care)' },
  { value: StaffSkillTag.DISASSEMBLY, label: 'Tháo lắp đồ đạc (Disassembly)' },
  { value: StaffSkillTag.TRUCK_DRIVER, label: 'Lái xe tải (Truck Driver)' },
  { value: StaffSkillTag.MOTORBIKE_EXPRESS, label: 'Xe máy ngõ hẹp (Motorbike Express)' },
  { value: StaffSkillTag.EXPEDITE, label: 'Vận chuyển hỏa tốc (Expedite)' },
];

const AREA_OPTIONS = [
  { value: 'KTX Khu A - ĐHQG', label: 'KTX Khu A - ĐHQG' },
  { value: 'KTX Khu B - ĐHQG', label: 'KTX Khu B - ĐHQG' },
  { value: 'Quận 10 - Bách Khoa', label: 'Quận 10 - Bách Khoa' },
  { value: 'Thủ Đức - Sư Phạm Kỹ Thuật', label: 'Thủ Đức - Sư Phạm Kỹ Thuật' },
  { value: 'Bình Thạnh - HUTECH', label: 'Bình Thạnh - HUTECH' },
  { value: 'Gò Vấp - ĐH Công Nghiệp', label: 'Gò Vấp - ĐH Công Nghiệp' },
  { value: 'Quận 5 - Sư Phạm', label: 'Quận 5 - Sư Phạm' },
  { value: 'Quận 7 - Tôn Đức Thắng', label: 'Quận 7 - Tôn Đức Thắng' },
];

const VEHICLE_OPTIONS = [
  { value: 'Xe ba gác điện', label: 'Xe ba gác điện' },
  { value: 'Xe tải 1.25 tấn', label: 'Xe tải 1.25 tấn' },
  { value: 'Xe tải 1.5 tấn', label: 'Xe tải 1.5 tấn' },
  { value: 'Xe tải 2 tấn', label: 'Xe tải 2 tấn' },
  { value: 'Xe tải van 750kg', label: 'Xe tải van 750kg' },
  { value: 'Xe máy kéo thùng mini', label: 'Xe máy kéo thùng mini' },
  { value: 'Xe bán tải thùng kín', label: 'Xe bán tải thùng kín' },
];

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
  const [activeArea, setActiveArea] = useState(staff?.activeArea || 'KTX Khu A - ĐHQG');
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
      setActiveArea('KTX Khu A - ĐHQG');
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

    await onSave(payload);
    onClose();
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
              value={role}
              onChange={(val) => setRole(val as StaffRole)}
              options={[
                { value: StaffRole.STAFF, label: 'Nhân sự thực địa (Staff)' },
                { value: StaffRole.COORDINATOR, label: 'Điều phối viên (Coordinator)' },
              ]}
            />
          </FormField>
        </div>

        {/* Duty Status */}
        <div>
          <FormField label="Trạng thái trực ca">
            <Select
              className={styles.fullWidthControl}
              value={dutyStatus}
              onChange={(val) => setDutyStatus(val as StaffDutyStatus)}
              options={[
                { value: StaffDutyStatus.AVAILABLE, label: 'Sẵn sàng nhận việc (Available)' },
                { value: StaffDutyStatus.ON_DUTY, label: 'Đang làm việc (On Duty)' },
                { value: StaffDutyStatus.BUSY, label: 'Bận / Cao điểm (Busy)' },
                { value: StaffDutyStatus.OFF_DUTY, label: 'Ngoài ca trực (Off Duty)' },
                { value: StaffDutyStatus.ON_LEAVE, label: 'Nghỉ phép (On Leave)' },
              ]}
            />
          </FormField>
        </div>

        {/* Max Capacity */}
        <div>
          <FormField label="Năng lực tải tối đa (số đơn)">
            <InputNumber
              className={styles.fullWidthControl}
              min={1}
              max={6}
              value={maxCapacity}
              onChange={(val) => setMaxCapacity(val || 2)}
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

        {/* Active Area */}
        <div>
          <FormField label="Khu vực phụ trách">
            <Select
              className={styles.fullWidthControl}
              value={activeArea}
              onChange={(val) => setActiveArea(String(val))}
              options={AREA_OPTIONS}
              placeholder="Chọn khu vực hoạt động"
            />
          </FormField>
        </div>

        {/* Vehicle Type */}
        <div>
          <FormField label="Phương tiện vận chuyển">
            <Select
              className={styles.fullWidthControl}
              value={vehicleType}
              onChange={(val) => setVehicleType(String(val))}
              options={VEHICLE_OPTIONS}
              placeholder="Chọn phương tiện"
            />
          </FormField>
        </div>

        {/* Rating */}
        <div>
          <FormField label="Điểm đánh giá sao">
            <InputNumber
              className={styles.fullWidthControl}
              min={1.0}
              max={5.0}
              step={0.1}
              value={rating}
              onChange={(val) => setRating(val || 5.0)}
            />
          </FormField>
        </div>

        {/* Skills Tag Multi-Select */}
        <div className={styles.formGridFull}>
          <FormField
            label="Thẻ kỹ năng chuyên môn"
            helperText="Ghi nhận năng lực bốc vác, lái xe, tháo lắp hoặc đóng gói đồ dễ vỡ để điều phối viên dễ dàng phân công công việc."
          >
            <Select<StaffSkillTag[]>
              mode="multiple"
              className={styles.fullWidthControl}
              placeholder="Chọn các kỹ năng của nhân sự"
              value={skills}
              onChange={(val) => setSkills(val)}
              options={SKILL_OPTIONS}
            />
          </FormField>
        </div>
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
