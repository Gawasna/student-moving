import React, { useEffect, useRef, useState } from 'react';
import { Alert } from 'antd';
import { Eye, EyeOff, Lock, Phone } from 'lucide-react';
import { SyncStatus } from '@student-moving/shared';
import { Button, ErrorSummary, ErrorSummaryItem, FormField, Input, LoadingState, StatusBadge } from '@/design-system';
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
const AUTH_SUCCESS_REDIRECT_DELAY_MS = 500;
const FIELD_IDS = {
  phone: 'login-phone',
  password: 'login-password',
} as const;

type AuthFormStatus = 'idle' | 'submitting' | 'success';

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
  const [authStatus, setAuthStatus] = useState<AuthFormStatus>('idle');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ phone?: string; password?: string }>({});
  const [validationErrors, setValidationErrors] = useState<ErrorSummaryItem[]>([]);
  const summaryRef = useRef<HTMLDivElement>(null);
  const redirectRef = useRef(redirect);
  const onSuccessRef = useRef(onSuccess);
  redirectRef.current = redirect;
  onSuccessRef.current = onSuccess;

  const isSubmitting = authStatus === 'submitting';
  const isSuccess = authStatus === 'success';
  const isBusy = authStatus !== 'idle';

  useEffect(() => {
    if (prefilledPhone) {
      setPhone(prefilledPhone);
    }
  }, [prefilledPhone]);

  useEffect(() => {
    if (authStatus !== 'success') {
      return;
    }
    const timer = setTimeout(() => {
      onSuccessRef.current(redirectRef.current);
    }, AUTH_SUCCESS_REDIRECT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [authStatus]);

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
    if (isBusy) return;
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

    setAuthStatus('submitting');
    let succeeded = false;

    try {
      const payload: CustomerLoginPayload = {
        phone: phone.trim(),
        password,
      };

      const result = await authService.login(payload);

      if (result.success && result.data) {
        succeeded = true;
        setAuthStatus('success');
      } else {
        setLoginError(result.error?.message || 'Số điện thoại hoặc mật khẩu không chính xác.');
      }
    } catch {
      setLoginError('Không thể kết nối để đăng nhập. Kiểm tra kết nối mạng rồi thử lại.');
    } finally {
      if (!succeeded) {
        setAuthStatus('idle');
      }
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

      <form onSubmit={handleSubmit} noValidate aria-busy={isBusy}>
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
              disabled={isBusy || isOffline}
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
                  disabled={isBusy || isOffline}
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
              disabled={isBusy || isOffline}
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
            disabled={isOffline || isSuccess}
            className={styles.submitButton}
          >
            {isSubmitting
              ? 'Đang xác thực tài khoản...'
              : isSuccess
              ? 'Đăng nhập thành công'
              : 'Đăng nhập & Tiếp tục'}
          </Button>
          {isSubmitting && (
            <div className={styles.loadingStatus} data-testid="login-loading-status">
              <LoadingState
                variant="inline"
                tip="Đang xác thực tài khoản, vui lòng chờ trong giây lát..."
              />
            </div>
          )}
          {isSuccess && (
            <div
              className={styles.loadingStatus}
              data-testid="login-success-status"
              role="status"
              aria-live="polite"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 'var(--ds-space-2, 8px)',
                padding: 'var(--ds-space-2, 8px) var(--ds-space-3, 12px)',
                borderRadius: 'var(--ds-radius-md, 8px)',
                backgroundColor: 'var(--ds-color-success-bg, #f6ffed)',
                border: '1px solid var(--ds-color-success-border, #b7eb8f)',
                color: 'var(--ds-color-success, #389e0d)',
                fontSize: 'var(--ds-font-size-body-sm, 13px)',
                fontWeight: 500,
              }}
            >
              <StatusBadge status={SyncStatus.SYNCED} label="Đăng nhập thành công" />
              <span>Đang chuyển hướng...</span>
            </div>
          )}
        </div>
      </form>

      {/* Signup Transition Toggle */}
      <div className={styles.switcherBox}>
        <span>Chưa có tài khoản sinh viên?</span>
        <Button
          variant="link"
          className={styles.linkButton}
          onClick={onNavigateSignup}
          disabled={isBusy}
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
          disabled={isBusy}
        >
          Dành cho nhân viên
        </Button>
      </div>
    </div>
  );
};
