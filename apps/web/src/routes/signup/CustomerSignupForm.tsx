import React, { useState } from 'react';
import { Form, Input, Button, Alert } from 'antd';
import { PhoneOutlined, UserOutlined, LockOutlined, ArrowRightOutlined } from '@ant-design/icons';
import { authService, CustomerSignupPayload } from '../../services/auth.service';
import styles from './SignupPage.module.css';

export interface CustomerSignupFormProps {
  redirect: string;
  isOffline: boolean;
  onSuccess: (targetRedirect: string) => void;
  onNavigateLogin: (prefilledPhone?: string) => void;
  onNavigateStaff: () => void;
}

const VN_PHONE_REGEX = /^(0[3|5|7|8|9])[0-9]{8}$/;

export const CustomerSignupForm: React.FC<CustomerSignupFormProps> = ({
  redirect,
  isOffline,
  onSuccess,
  onNavigateLogin,
  onNavigateStaff,
}) => {
  const [form] = Form.useForm<CustomerSignupPayload>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [phoneConflict, setPhoneConflict] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  const handleSubmit = async (values: CustomerSignupPayload) => {
    setValidationErrors([]);
    if (isOffline) {
      setGeneralError('Bạn đang ngoại tuyến. Không thể tạo tài khoản lúc này.');
      return;
    }

    setPhoneConflict(null);
    setGeneralError(null);
    setIsSubmitting(true);

    try {
      const payload: CustomerSignupPayload = {
        phone: values.phone.trim(),
        displayName: values.displayName.trim(),
        password: values.password,
      };

      const result = await authService.signup(payload);

      if (result.success && result.data) {
        onSuccess(redirect);
      } else if (result.error) {
        if (result.error.code === 'PHONE_ALREADY_EXISTS') {
          setPhoneConflict(payload.phone);
        } else if (result.error.code === 'VALIDATION_ERROR' && result.error.details) {
          // Map server-side field errors if available
          const fields = Object.entries(result.error.details).map(([name, message]) => ({
            name: name as keyof CustomerSignupPayload,
            errors: [message],
          }));
          form.setFields(fields);
        } else {
          setGeneralError(result.error.message);
        }
      }
    } catch {
      setGeneralError('Không thể kết nối để tạo tài khoản. Kiểm tra kết nối mạng rồi thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formContainer}>
      {/* Existing Phone Conflict Warning (AC-SU-07) */}
      {phoneConflict && (
        <div className={styles.alertBox}>
          <Alert
            type="warning"
            showIcon
            message="Số điện thoại này đã có tài khoản trên hệ thống."
            description={
              <div style={{ marginTop: 'var(--space-2)' }}>
                <Button
                  size="small"
                  type="primary"
                  onClick={() => onNavigateLogin(phoneConflict)}
                  icon={<ArrowRightOutlined />}
                >
                  Chuyển sang Đăng nhập
                </Button>
              </div>
            }
            closable
            onClose={() => setPhoneConflict(null)}
          />
        </div>
      )}

      {/* General or Network Error (Section 19) */}
      {generalError && (
        <div className={styles.alertBox}>
          <Alert
            type="error"
            showIcon
            message={generalError}
            closable
            onClose={() => setGeneralError(null)}
          />
        </div>
      )}

      {/* Validation Error Summary */}
      {validationErrors.length > 0 && (
        <div className={styles.alertBox} role="alert" aria-live="assertive">
          <Alert
            type="error"
            showIcon
            message="Vui lòng kiểm tra lại thông tin đăng ký:"
            description={
              <ul style={{ margin: '4px 0 0 16px', padding: 0 }}>
                {validationErrors.map((err, idx) => (
                  <li key={idx}>{err}</li>
                ))}
              </ul>
            }
            closable
            onClose={() => setValidationErrors([])}
          />
        </div>
      )}

      <Form<CustomerSignupPayload>
        form={form}
        layout="vertical"
        validateTrigger="onBlur"
        onFinish={handleSubmit}
        onFinishFailed={({ errorFields }) => {
          const msgs = errorFields
            .flatMap((f) => f.errors)
            .filter((m): m is string => Boolean(m));
          setValidationErrors(msgs);
        }}
        requiredMark={false}
        scrollToFirstError
      >
        {/* Field 1: Phone (Section 6) */}
        <Form.Item
          label={<span className={styles.fieldLabel}>Số điện thoại</span>}
          name="phone"
          validateFirst
          rules={[
            {
              required: true,
              message: 'Vui lòng nhập số điện thoại.',
            },
            {
              validator: (_, value) => {
                if (!value) return Promise.resolve();
                const trimmed = String(value).trim();
                if (!VN_PHONE_REGEX.test(trimmed)) {
                  return Promise.reject(
                    new Error('Số điện thoại phải gồm 10 chữ số hợp lệ tại Việt Nam (đầu số 03, 05, 07, 08, 09).')
                  );
                }
                return Promise.resolve();
              },
            },
          ]}
        >
          <Input
            size="large"
            inputMode="tel"
            placeholder="Ví dụ: 0912345678"
            prefix={<PhoneOutlined className={styles.inputIcon} />}
            disabled={isSubmitting || isOffline}
            autoComplete="tel"
          />
        </Form.Item>

        {/* Field 2: Display Name (Section 7) */}
        <Form.Item
          label={<span className={styles.fieldLabel}>Họ và tên / Bí danh</span>}
          name="displayName"
          validateFirst
          rules={[
            {
              required: true,
              message: 'Vui lòng nhập họ và tên hoặc bí danh.',
            },
            {
              validator: (_, value) => {
                if (!value) return Promise.resolve();
                const trimmed = String(value).trim();
                if (trimmed.length < 2 || trimmed.length > 100) {
                  return Promise.reject(new Error('Họ và tên hoặc bí danh phải từ 2 đến 100 ký tự.'));
                }
                return Promise.resolve();
              },
            },
          ]}
        >
          <Input
            size="large"
            placeholder="Ví dụ: Nguyễn Văn A hoặc Hùng KTX"
            prefix={<UserOutlined className={styles.inputIcon} />}
            disabled={isSubmitting || isOffline}
            autoComplete="name"
          />
        </Form.Item>

        {/* Field 3: Password (Section 8) */}
        <Form.Item
          label={<span className={styles.fieldLabel}>Mật khẩu</span>}
          name="password"
          extra={<span className={styles.helperText}>Mật khẩu dùng để đăng nhập lại cho các lần chuyển trọ sau.</span>}
          rules={[
            {
              required: true,
              message: 'Vui lòng nhập mật khẩu.',
            },
            {
              min: 6,
              message: 'Mật khẩu phải có độ dài tối thiểu 6 ký tự.',
            },
          ]}
        >
          <Input.Password
            size="large"
            placeholder="Tối thiểu 6 ký tự"
            prefix={<LockOutlined className={styles.inputIcon} />}
            disabled={isSubmitting || isOffline}
            autoComplete="new-password"
          />
        </Form.Item>

        {/* Primary CTA (Section 9: AC-SU-06) */}
        <Form.Item style={{ marginTop: 'var(--space-5)', marginBottom: 'var(--space-4)' }}>
          <Button
            type="primary"
            htmlType="submit"
            size="large"
            block
            loading={isSubmitting}
            disabled={isOffline}
            className={styles.submitButton}
          >
            Tạo tài khoản & Tiếp tục đặt dịch vụ
          </Button>
        </Form.Item>
      </Form>

      {/* Login Transition Toggle (Section 12: AC-SU-08) */}
      <div className={styles.switcherBox}>
        <span>Đã có tài khoản sinh viên? </span>
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => onNavigateLogin(form.getFieldValue('phone'))}
        >
          Đăng nhập ngay
        </button>
      </div>

      {/* Restrained Staff Link (Section 22: AC-SU-13) */}
      <div className={styles.staffLinkBox}>
        <button type="button" className={styles.staffLink} onClick={onNavigateStaff}>
          Dành cho nhân viên
        </button>
      </div>
    </div>
  );
};
