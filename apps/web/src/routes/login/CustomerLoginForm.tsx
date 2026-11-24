import React, { useState, useEffect } from 'react';
import { Form, Input, Button, Alert } from 'antd';
import { PhoneOutlined, LockOutlined } from '@ant-design/icons';
import { authService, CustomerLoginPayload } from '../../services/auth.service';
import styles from '../signup/SignupPage.module.css';

export interface CustomerLoginFormProps {
  redirect: string;
  prefilledPhone?: string;
  isOffline: boolean;
  onSuccess: (targetRedirect: string) => void;
  onNavigateSignup: () => void;
  onNavigateStaff: () => void;
}

const VN_PHONE_REGEX = /^(0[3|5|7|8|9])[0-9]{8}$/;

export const CustomerLoginForm: React.FC<CustomerLoginFormProps> = ({
  redirect,
  prefilledPhone,
  isOffline,
  onSuccess,
  onNavigateSignup,
  onNavigateStaff,
}) => {
  const [form] = Form.useForm<CustomerLoginPayload>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  useEffect(() => {
    if (prefilledPhone) {
      form.setFieldsValue({ phone: prefilledPhone });
    }
  }, [prefilledPhone, form]);

  const handleSubmit = async (values: CustomerLoginPayload) => {
    setValidationErrors([]);
    if (isOffline) {
      setLoginError('Bạn đang ngoại tuyến. Không thể xác thực tài khoản lúc này.');
      return;
    }

    setLoginError(null);
    setIsSubmitting(true);

    try {
      const payload: CustomerLoginPayload = {
        phone: values.phone.trim(),
        password: values.password,
      };

      const result = await authService.login(payload);

      if (result.success && result.data) {
        onSuccess(redirect);
      } else {
        // Section 10 & 27: Neutral error message to prevent account enumeration
        setLoginError(result.error?.message || 'Số điện thoại hoặc mật khẩu không chính xác.');
      }
    } catch {
      setLoginError('Không thể kết nối để đăng nhập. Kiểm tra kết nối mạng rồi thử lại.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.formContainer}>
      {/* Invalid Credentials or Network Error Alert (Section 10, 19, 27) */}
      {loginError && (
        <div className={styles.alertBox}>
          <Alert
            type="error"
            showIcon
            message={loginError}
            closable
            onClose={() => setLoginError(null)}
          />
        </div>
      )}

      {/* Validation Error Summary */}
      {validationErrors.length > 0 && (
        <div className={styles.alertBox} role="alert" aria-live="assertive">
          <Alert
            type="error"
            showIcon
            message="Vui lòng kiểm tra lại thông tin đăng nhập:"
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

      <Form<CustomerLoginPayload>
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

        {/* Field 2: Password (Section 7) */}
        <Form.Item
          label={<span className={styles.fieldLabel}>Mật khẩu</span>}
          name="password"
          rules={[
            {
              required: true,
              message: 'Vui lòng nhập mật khẩu.',
            },
          ]}
        >
          <Input.Password
            size="large"
            placeholder="Mật khẩu"
            prefix={<LockOutlined className={styles.inputIcon} />}
            disabled={isSubmitting || isOffline}
            autoComplete="current-password"
          />
        </Form.Item>

        {/* Primary CTA (Section 8: AC-LG-03) */}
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
            Đăng nhập & Tiếp tục
          </Button>
        </Form.Item>
      </Form>

      {/* Signup Transition Toggle (Section 9: AC-LG-05) */}
      <div className={styles.switcherBox}>
        <span>Chưa có tài khoản sinh viên? </span>
        <button
          type="button"
          className={styles.linkButton}
          onClick={onNavigateSignup}
        >
          Tạo tài khoản mới
        </button>
      </div>

      {/* Restrained Staff Link (Section 21: AC-LG-09) */}
      <div className={styles.staffLinkBox}>
        <button type="button" className={styles.staffLink} onClick={onNavigateStaff}>
          Dành cho nhân viên
        </button>
      </div>
    </div>
  );
};
