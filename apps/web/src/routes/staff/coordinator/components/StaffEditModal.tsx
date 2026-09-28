import React, { useState, useEffect } from 'react';
import { Modal, Input, Select, InputNumber, Button, Alert } from 'antd';
import { UserOutlined, PhoneOutlined } from '@ant-design/icons';
import { StaffRole } from '@student-moving/shared';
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
  onSave: (payload: Partial<StaffProfile>) => Promise<void> | void;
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
  const [validationError, setValidationError] = useState<string | null>(null);

  // Sync state whenever modal opens or target staff changes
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
    } else {
      setDisplayName('');
      setPhone('');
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
    // 1. Validate display name
    const trimmedName = displayName.trim();
    if (!trimmedName || trimmedName.length < 2) {
      setValidationError('Họ và tên nhân sự là bắt buộc (tối thiểu 2 ký tự).');
      return;
    }

    // 2. Validate phone number
    const trimmedPhone = phone.trim();
    if (!trimmedPhone || !VN_PHONE_REGEX.test(trimmedPhone)) {
      setValidationError('Số điện thoại không hợp lệ (yêu cầu 10 chữ số chuẩn di động Việt Nam).');
      return;
    }

    setValidationError(null);

    const payload: Partial<StaffProfile> = {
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
          style={{ marginBottom: 8 }}
        />
      )}

      <div className={styles.formGrid}>
        {/* Display Name */}
        <div className={styles.formGridFull}>
          <label className={styles.formLabel}>
            <strong>Họ và tên <span style={{ color: '#ff4d4f' }}>*</span></strong>
          </label>
          <Input
            prefix={<UserOutlined />}
            placeholder="VD: Nguyễn Văn An"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={60}
          />
        </div>

        {/* Phone Number */}
        <div>
          <label className={styles.formLabel}>
            <strong>Số điện thoại <span style={{ color: '#ff4d4f' }}>*</span></strong>
          </label>
          <Input
            prefix={<PhoneOutlined />}
            placeholder="VD: 0988000111"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            maxLength={12}
          />
        </div>

        {/* Role */}
        <div>
          <label className={styles.formLabel}>
            <strong>Vai trò vận hành <span style={{ color: '#ff4d4f' }}>*</span></strong>
          </label>
          <Select
            style={{ width: '100%' }}
            value={role}
            onChange={(val) => setRole(val as StaffRole)}
            options={[
              { value: StaffRole.STAFF, label: 'Nhân sự thực địa (Staff)' },
              { value: StaffRole.COORDINATOR, label: 'Điều phối viên (Coordinator)' },
            ]}
          />
        </div>

        {/* Duty Status */}
        <div>
          <label className={styles.formLabel}>
            <strong>Trạng thái trực ca</strong>
          </label>
          <Select
            style={{ width: '100%' }}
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
        </div>

        {/* Max Capacity */}
        <div>
          <label className={styles.formLabel}>
            <strong>Năng lực tải tối đa (số đơn)</strong>
          </label>
          <InputNumber
            style={{ width: '100%' }}
            min={1}
            max={6}
            value={maxCapacity}
            onChange={(val) => setMaxCapacity(val || 2)}
          />
        </div>

        {/* Active Area */}
        <div>
          <label className={styles.formLabel}>
            <strong>Khu vực phụ trách</strong>
          </label>
          <Select
            style={{ width: '100%' }}
            value={activeArea}
            onChange={(val) => setActiveArea(val)}
            options={AREA_OPTIONS}
            placeholder="Chọn khu vực hoạt động"
          />
        </div>

        {/* Vehicle Type */}
        <div>
          <label className={styles.formLabel}>
            <strong>Phương tiện vận chuyển</strong>
          </label>
          <Select
            style={{ width: '100%' }}
            value={vehicleType}
            onChange={(val) => setVehicleType(val)}
            options={VEHICLE_OPTIONS}
            placeholder="Chọn phương tiện"
          />
        </div>

        {/* Rating */}
        <div>
          <label className={styles.formLabel}>
            <strong>Điểm đánh giá sao</strong>
          </label>
          <InputNumber
            style={{ width: '100%' }}
            min={1.0}
            max={5.0}
            step={0.1}
            value={rating}
            onChange={(val) => setRating(val || 5.0)}
          />
        </div>

        {/* Skills Tag Multi-Select */}
        <div className={styles.formGridFull}>
          <label className={styles.formLabel}>
            <strong>Thẻ kỹ năng chuyên môn</strong>
          </label>
          <Select
            mode="multiple"
            style={{ width: '100%' }}
            placeholder="Chọn các kỹ năng của nhân sự"
            value={skills}
            onChange={(val) => setSkills(val as StaffSkillTag[])}
            options={SKILL_OPTIONS}
          />
          <span className={styles.formHelpText}>
            Ghi nhận năng lực bốc vác, lái xe, tháo lắp hoặc đóng gói đồ dễ vỡ để điều phối viên dễ dàng phân công công việc.
          </span>
        </div>
      </div>
    </div>
  );

  if (inline) {
    return (
      <div data-testid="staff-edit-modal-inline">
        <h3>{modalTitle}</h3>
        {modalBody}
        <div>
          <Button onClick={onClose}>Hủy bỏ</Button>
          <Button type="primary" onClick={handleSubmit}>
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
        <Button key="cancel" onClick={onClose} disabled={isLoading}>
          Hủy bỏ
        </Button>,
        <Button
          key="submit"
          type="primary"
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
