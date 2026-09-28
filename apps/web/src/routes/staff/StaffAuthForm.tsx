import React, { useState } from 'react';
import { Form, Input, Button, Alert } from 'antd';
import { PhoneOutlined, LockOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { authService, StaffSession } from '../../services/auth.service';
import styles from './StaffEntryPage.module.css';

export interface StaffAuthFormProps {
  role: 'staff' | 'coordinator';
  isOffline: boolean;
  onBackToRoleSelection: () => void;
  onAuthSuccess: (session: StaffSession) => void;
}

interface StaffAuthFields {
  phone: string;
  password?: string;
}

export const StaffAuthForm: React.FC<StaffAuthFormProps> = ({
  role,
  isOffline,
  onBackToRoleSelection,
  onAuthSuccess,
}) => {
  const [form] = Form.useForm<StaffAuthFields>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [roleMismatch, setRoleMismatch] = useState<boolean>(false);

  const roleTitle = role === 'coordinator' ? 'Điều phối vận hành' : 'Nhân viên hiện trường';
  const ctaText = role === 'coordinator' ? 'Đăng nhập Điều phối' : 'Đăng nhập Nhân viên';
  const defaultPlaceholderPhone = role === 'coordinator' ? 'Ví dụ: 0988000999' : 'Ví dụ: 0988000111';

  const handleSubmit = async (values: StaffAuthFields) => {
    if (isOffline) {
      setAuthError('Bạn đang ngoại tuyến. Không thể đăng nhập tài khoản nội bộ lúc này.');
      return;
    }

    setAuthError(null);
    setRoleMismatch(false);
    setIsSubmitting(true);

    try {
      const result = await authService.staffLogin({
        phone: values.phone.trim(),
        password: values.password,
        intendedRole: role,
      });

      if (result.success && result.data) {
        onAuthSuccess(result.data);
      } else if (result.roleMismatch) {
        setRoleMismatch(true);
        setAuthError(result.error?.message || `Tài khoản hiện tại không có quyền truy cập với vai trò ${roleTitle}.`);
      } else {
        setAuthError(result.error?.message || 'Đăng nhập không thành công. Vui lòng kiểm tra thông tin và thử lại.');
      }
    } catch {
      setAuthError('Không thể kết nối máy chủ để đăng nhập. Kiểm tra kết nối mạng rồi thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.authFormWrapper}>
      {/* Back to Role Selection Button (Section 17) */}
      <div className={styles.backNavRow}>
        <button
          type="button"
          className={styles.backButton}
          onClick={onBackToRoleSelection}
          disabled={isSubmitting}
        >
          <ArrowLeftOutlined />
          <span>Chọn vai trò khác</span>
        </button>
      </div>

      {/* Form Context Header */}
      <div className={styles.formHeader}>
        <div className={styles.badgeRow}>
          <span className={styles.badge}>Cổng nội bộ</span>
        </div>
        <h2 className={styles.formTitle}>ĐĂNG NHẬP</h2>
        <p className={styles.formSubtitle}>{roleTitle}</p>
      </div>

      {/* Offline Warning Banner (Section 20) */}
      {isOffline && (
        <div className={styles.alertBox}>
          <Alert
            type="error"
            showIcon
            message="Bạn đang ngoại tuyến. Không thể đăng nhập tài khoản nội bộ lúc này."
          />
        </div>
      )}

      {/* Role Mismatch State (Section 14) */}
      {roleMismatch && (
        <div className={styles.alertBox}>
          <Alert
            type="warning"
            showIcon
            message="Không đúng phân quyền vai trò"
            description={authError}
            action={
              <Button size="small" type="primary" onClick={onBackToRoleSelection}>
                Đổi vai trò
              </Button>
            }
          />
        </div>
      )}

      {/* General Authentication Error (Section 19) */}
      {!roleMismatch && authError && (
        <div className={styles.alertBox}>
          <Alert
            type="error"
            showIcon
            message={authError}
            closable
            onClose={() => setAuthError(null)}
          />
        </div>
      )}

      <Form<StaffAuthFields>
        form={form}
        layout="vertical"
        onFinish={handleSubmit}
        requiredMark={false}
      >
        <Form.Item
          label={<span className={styles.fieldLabel}>Số điện thoại nhân sự</span>}
          name="phone"
          rules={[{ required: true, message: 'Vui lòng nhập số điện thoại.' }]}
        >
          <Input
            size="large"
            inputMode="tel"
            placeholder={defaultPlaceholderPhone}
            prefix={<PhoneOutlined className={styles.inputIcon} />}
            disabled={isSubmitting || isOffline}
            autoComplete="tel"
          />
        </Form.Item>

        <Form.Item
          label={<span className={styles.fieldLabel}>Mật khẩu / Mã xác thực</span>}
          name="password"
          extra={
            <span className={styles.helperText}>
              Dành cho môi trường phát triển: có thể để trống hoặc dùng mã nhân sự.
            </span>
          }
        >
          <Input.Password
            size="large"
            placeholder="Mật khẩu nội bộ"
            prefix={<LockOutlined className={styles.inputIcon} />}
            disabled={isSubmitting || isOffline}
            autoComplete="current-password"
          />
        </Form.Item>

        <Form.Item style={{ marginTop: 'var(--space-5)', marginBottom: 0 }}>
          <Button
            type="primary"
            htmlType="submit"
            size="large"
            block
            loading={isSubmitting}
            disabled={isOffline}
            className={styles.submitButton}
          >
            {ctaText}
          </Button>
        </Form.Item>
      </Form>
    </div>
  );
};
