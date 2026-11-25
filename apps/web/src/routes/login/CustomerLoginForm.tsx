import React, { useEffect, useRef, useState } from 'react';
import { Alert } from 'antd';
import { Eye, EyeOff, Lock, Phone } from 'lucide-react';
import { Button, ErrorSummary, ErrorSummaryItem, FormField, Input } from '@/design-system';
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
const FIELD_IDS = {
  phone: 'login-phone',
  password: 'login-password',
} as const;

export const CustomerLoginForm: React.FC<CustomerLoginFormProps> = ({
  redirect,
  prefilledPhone,
  isOffline,
  onSuccess,
  onNavigateSignup,
  onNavigateStaff,
}) => {
  const [phone, setPhone] = useState(prefilledPhone ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ phone?: string; password?: string }>({});
  const [validationErrors, setValidationErrors] = useState<ErrorSummaryItem[]>([]);
  const summaryRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (prefilledPhone) {
      setPhone(prefilledPhone);
    }
  }, [prefilledPhone]);

  const validatePhoneField = (val: string): string | undefined => {
    const trimmed = val.trim();
    if (!trimmed) return 'Vui lòng nhập số điện thoại.';
    if (!VN_PHONE_REGEX.test(trimmed)) {
      return 'Số điện thoại phải gồm 10 chữ số hợp lệ tại Việt Nam (đầu số 03, 05, 07, 08, 09).';
    }
    return undefined;
  };

  const validatePasswordField = (val: string): string | undefined => {
    if (!val) return 'Vui lòng nhập mật khẩu.';
    return undefined;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    const phoneErr = validatePhoneField(phone);
    const passwordErr = validatePasswordField(password);
    const nextFieldErrors = { phone: phoneErr, password: passwordErr };
    setFieldErrors(nextFieldErrors);

    const summaryItems: ErrorSummaryItem[] = [];
    if (phoneErr) {
      summaryItems.push({ field: 'Số điện thoại', fieldId: FIELD_IDS.phone, message: phoneErr });
    }
    if (passwordErr) {
      summaryItems.push({ field: 'Mật khẩu', fieldId: FIELD_IDS.password, message: passwordErr });
    }

    if (summaryItems.length > 0) {
      setValidationErrors(summaryItems);
      requestAnimationFrame(() => summaryRef.current?.focus());
      return;
    }

    setValidationErrors([]);

    if (isOffline) {
      setLoginError('Bạn đang ngoại tuyến. Không thể xác thực tài khoản lúc này.');
      return;
    }

    setIsSubmitting(true);

    try {
      const payload: CustomerLoginPayload = {
        phone: phone.trim(),
        password,
      };

      const result = await authService.login(payload);

      if (result.success && result.data) {
        onSuccess(redirect);
      } else {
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
      {/* Invalid Credentials or Network Error Alert */}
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

      {/* Focusable Top Validation Error Summary */}
      <ErrorSummary
        title="Vui lòng kiểm tra lại thông tin đăng nhập:"
        errors={validationErrors}
        summaryRef={summaryRef}
        className={styles.alertBox}
      />

      <form onSubmit={handleSubmit} noValidate>
        <div className={styles.formFields}>
          <FormField
            id={FIELD_IDS.phone}
            label="Số điện thoại"
            required
            error={fieldErrors.phone}
          >
            <Input
              size="large"
              inputMode="tel"
              placeholder="Ví dụ: 0912345678"
              prefix={<Phone size={16} className={styles.inputIcon} aria-hidden="true" />}
              value={phone}
              onChange={(e) => {
                const next = e.target.value;
                setPhone(next);
                if (fieldErrors.phone) {
                  setFieldErrors((prev) => ({ ...prev, phone: validatePhoneField(next) }));
                }
              }}
              onBlur={() => setFieldErrors((prev) => ({ ...prev, phone: validatePhoneField(phone) }))}
              disabled={isSubmitting || isOffline}
              autoComplete="tel"
            />
          </FormField>

          <FormField
            id={FIELD_IDS.password}
            label="Mật khẩu"
            required
            error={fieldErrors.password}
          >
            <Input
              size="large"
              type={showPassword ? 'text' : 'password'}
              placeholder="Mật khẩu"
              prefix={<Lock size={16} className={styles.inputIcon} aria-hidden="true" />}
              suffix={
                <Button
                  variant="ghost"
                  size="small"
                  className={styles.passwordToggleBtn}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  disabled={isSubmitting || isOffline}
                >
                  {showPassword ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
                </Button>
              }
              value={password}
              onChange={(e) => {
                const next = e.target.value;
                setPassword(next);
                if (fieldErrors.password) {
                  setFieldErrors((prev) => ({ ...prev, password: validatePasswordField(next) }));
                }
              }}
              onBlur={() => setFieldErrors((prev) => ({ ...prev, password: validatePasswordField(password) }))}
              disabled={isSubmitting || isOffline}
              autoComplete="current-password"
            />
          </FormField>
        </div>

        {/* Primary CTA */}
        <div className={styles.submitWrapper}>
          <Button
            variant="primary"
            htmlType="submit"
            size="large"
            block
            loading={isSubmitting}
            disabled={isOffline}
            className={styles.submitButton}
          >
            Đăng nhập &amp; Tiếp tục
          </Button>
        </div>
      </form>

      {/* Signup Transition Toggle */}
      <div className={styles.switcherBox}>
        <span>Chưa có tài khoản sinh viên?</span>
        <Button
          variant="link"
          className={styles.linkButton}
          onClick={onNavigateSignup}
        >
          Tạo tài khoản mới
        </Button>
      </div>

      {/* Restrained Staff Link */}
      <div className={styles.staffLinkBox}>
        <Button
          variant="ghost"
          className={styles.staffLink}
          onClick={onNavigateStaff}
        >
          Dành cho nhân viên
        </Button>
      </div>
    </div>
  );
};
