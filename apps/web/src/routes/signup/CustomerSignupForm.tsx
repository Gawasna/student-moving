import React, { useEffect, useRef, useState } from 'react';
import { Alert } from 'antd';
import { ArrowRight, Eye, EyeOff, Lock, Phone, User } from 'lucide-react';
import { SyncStatus } from '@student-moving/shared';
import { Button, ErrorSummary, ErrorSummaryItem, FormField, Input, LoadingState, StatusBadge } from '@/design-system';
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
const AUTH_SUCCESS_REDIRECT_DELAY_MS = 500;
const FIELD_IDS = {
  phone: 'signup-phone',
  displayName: 'signup-display-name',
  password: 'signup-password',
} as const;

type AuthFormStatus = 'idle' | 'submitting' | 'success';

export const CustomerSignupForm: React.FC<CustomerSignupFormProps> = ({
  redirect,
  isOffline,
  onSuccess,
  onNavigateLogin,
  onNavigateStaff,
}) => {
  const [phone, setPhone] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authStatus, setAuthStatus] = useState<AuthFormStatus>('idle');
  const [phoneConflict, setPhoneConflict] = useState<string | null>(null);
  const [duplicatePhone, setDuplicatePhone] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{
    phone?: string;
    displayName?: string;
    password?: string;
  }>({});
  const [validationErrors, setValidationErrors] = useState<ErrorSummaryItem[]>([]);
  const summaryRef = useRef<HTMLDivElement>(null);
  const phoneCheckTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phoneCheckAbortRef = useRef<AbortController | null>(null);
  const phoneCheckSeqRef = useRef(0);
  const latestPhoneRef = useRef('');
  const lastCheckedPhoneRef = useRef<string | null>(null);
  const redirectRef = useRef(redirect);
  const onSuccessRef = useRef(onSuccess);
  redirectRef.current = redirect;
  onSuccessRef.current = onSuccess;

  const isSubmitting = authStatus === 'submitting';
  const isSuccess = authStatus === 'success';
  const isBusy = authStatus !== 'idle';

  useEffect(() => {
    if (authStatus !== 'success') {
      return;
    }
    const timer = setTimeout(() => {
      onSuccessRef.current(redirectRef.current);
    }, AUTH_SUCCESS_REDIRECT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [authStatus]);

  const cancelPendingPhoneCheck = () => {
    if (phoneCheckTimerRef.current !== null) {
      clearTimeout(phoneCheckTimerRef.current);
      phoneCheckTimerRef.current = null;
    }
    if (phoneCheckAbortRef.current) {
      phoneCheckAbortRef.current.abort();
      phoneCheckAbortRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      cancelPendingPhoneCheck();
    };
  }, []);

  const runPhoneAvailabilityCheck = async (rawPhone: string) => {
    const trimmed = rawPhone.trim();
    if (!VN_PHONE_REGEX.test(trimmed) || isOffline) {
      return;
    }
    if (lastCheckedPhoneRef.current === trimmed) {
      return;
    }

    cancelPendingPhoneCheck();
    const seq = ++phoneCheckSeqRef.current;
    const controller = new AbortController();
    phoneCheckAbortRef.current = controller;

    const result = await authService.checkPhoneAvailability(trimmed, controller.signal);
    if (phoneCheckAbortRef.current === controller) {
      phoneCheckAbortRef.current = null;
    }

    if (seq !== phoneCheckSeqRef.current || latestPhoneRef.current.trim() !== trimmed) {
      return;
    }

    lastCheckedPhoneRef.current = trimmed;
    if (!result.available) {
      setDuplicatePhone(result.phone || trimmed);
    } else {
      setDuplicatePhone(null);
    }
  };

  const validatePhoneField = (val: string): string | undefined => {
    const trimmed = val.trim();
    if (!trimmed) return 'Vui lòng nhập số điện thoại.';
    if (!VN_PHONE_REGEX.test(trimmed)) {
      return 'Số điện thoại phải gồm 10 chữ số hợp lệ tại Việt Nam (đầu số 03, 05, 07, 08, 09).';
    }
    return undefined;
  };

  const validateDisplayNameField = (val: string): string | undefined => {
    const trimmed = val.trim();
    if (!trimmed) return 'Vui lòng nhập họ và tên hoặc bí danh.';
    if (trimmed.length < 2 || trimmed.length > 100) {
      return 'Họ và tên hoặc bí danh phải từ 2 đến 100 ký tự.';
    }
    return undefined;
  };

  const validatePasswordField = (val: string): string | undefined => {
    if (!val) return 'Vui lòng nhập mật khẩu.';
    if (val.length < 6) return 'Mật khẩu phải có độ dài tối thiểu 6 ký tự.';
    return undefined;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setPhoneConflict(null);
    setGeneralError(null);

    const phoneErr = validatePhoneField(phone);
    const displayNameErr = validateDisplayNameField(displayName);
    const passwordErr = validatePasswordField(password);

    setFieldErrors({
      phone: phoneErr,
      displayName: displayNameErr,
      password: passwordErr,
    });

    const summaryItems: ErrorSummaryItem[] = [];
    if (phoneErr) {
      summaryItems.push({ field: 'Số điện thoại', fieldId: FIELD_IDS.phone, message: phoneErr });
    }
    if (displayNameErr) {
      summaryItems.push({ field: 'Họ và tên / Bí danh', fieldId: FIELD_IDS.displayName, message: displayNameErr });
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
      setGeneralError('Bạn đang ngoại tuyến. Không thể tạo tài khoản lúc này.');
      return;
    }

    cancelPendingPhoneCheck();
    setAuthStatus('submitting');
    let succeeded = false;

    try {
      const payload: CustomerSignupPayload = {
        phone: phone.trim(),
        displayName: displayName.trim(),
        password,
      };

      const result = await authService.signup(payload);

      if (result.success && result.data) {
        succeeded = true;
        setAuthStatus('success');
      } else if (result.error) {
        if (result.error.code === 'PHONE_ALREADY_EXISTS') {
          setPhoneConflict(payload.phone);
        } else if (result.error.code === 'VALIDATION_ERROR' && result.error.details) {
          const nextErrors: { phone?: string; displayName?: string; password?: string } = {};
          const serverItems: ErrorSummaryItem[] = [];
          for (const [name, message] of Object.entries(result.error.details)) {
            if (name === 'phone' || name === 'displayName' || name === 'password') {
              nextErrors[name] = message;
              serverItems.push({
                field: name === 'phone' ? 'Số điện thoại' : name === 'displayName' ? 'Họ và tên / Bí danh' : 'Mật khẩu',
                fieldId: FIELD_IDS[name],
                message,
              });
            }
          }
          setFieldErrors(nextErrors);
          if (serverItems.length > 0) {
            setValidationErrors(serverItems);
            requestAnimationFrame(() => summaryRef.current?.focus());
          }
        } else {
          setGeneralError(result.error.message);
        }
      }
    } catch {
      setGeneralError('Không thể kết nối để tạo tài khoản. Kiểm tra kết nối mạng rồi thử lại.');
    } finally {
      if (!succeeded) {
        setAuthStatus('idle');
      }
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
              <div className={styles.conflictAction}>
                <Button
                  size="small"
                  variant="primary"
                  onClick={() => onNavigateLogin(phoneConflict)}
                  disabled={isBusy}
                  icon={<ArrowRight size={14} aria-hidden="true" />}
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

      {/* General or Network Error */}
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

      {/* Focusable Top Validation Error Summary */}
      <ErrorSummary
        title="Vui lòng kiểm tra lại thông tin đăng ký:"
        errors={validationErrors}
        summaryRef={summaryRef}
        className={styles.alertBox}
      />

      <form onSubmit={handleSubmit} noValidate aria-busy={isBusy}>
        <div className={styles.formFields}>
          <div>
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
                  const trimmed = next.trim();
                  latestPhoneRef.current = next;
                  setPhone(next);
                  setDuplicatePhone(null);
                  lastCheckedPhoneRef.current = null;
                  phoneCheckSeqRef.current += 1;
                  cancelPendingPhoneCheck();

                  if (fieldErrors.phone) {
                    setFieldErrors((prev) => ({ ...prev, phone: validatePhoneField(next) }));
                  }

                  if (VN_PHONE_REGEX.test(trimmed) && !isOffline) {
                    phoneCheckTimerRef.current = setTimeout(() => {
                      phoneCheckTimerRef.current = null;
                      void runPhoneAvailabilityCheck(next);
                    }, 350);
                  }
                }}
                onBlur={() => {
                  const phoneErr = validatePhoneField(phone);
                  setFieldErrors((prev) => ({ ...prev, phone: phoneErr }));
                  if (!phoneErr && !isOffline) {
                    void runPhoneAvailabilityCheck(phone);
                  }
                }}
                disabled={isBusy || isOffline}
                autoComplete="tel"
              />
            </FormField>
            {duplicatePhone && !fieldErrors.phone && (
              <p
                data-testid="phone-duplicate-hint"
                role="status"
                aria-live="polite"
                style={{
                  margin: '6px 0 0',
                  fontSize: 'var(--ds-font-size-body-sm, 13px)',
                  color: 'var(--ds-color-warning, #b45309)',
                  lineHeight: 1.4,
                }}
              >
                Số điện thoại này đã được đăng ký.{' '}
                <Button
                  variant="link"
                  size="small"
                  className={styles.linkButton}
                  onClick={() => onNavigateLogin(duplicatePhone)}
                  disabled={isBusy}
                  style={{ padding: 0, height: 'auto', minHeight: 'auto', verticalAlign: 'baseline' }}
                >
                  Đăng nhập với số này
                </Button>
              </p>
            )}
          </div>

          <FormField
            id={FIELD_IDS.displayName}
            label="Họ và tên / Bí danh"
            required
            error={fieldErrors.displayName}
          >
            <Input
              size="large"
              placeholder="Ví dụ: Nguyễn Văn A hoặc Hùng KTX"
              prefix={<User size={16} className={styles.inputIcon} aria-hidden="true" />}
              value={displayName}
              onChange={(e) => {
                const next = e.target.value;
                setDisplayName(next);
                if (fieldErrors.displayName) {
                  setFieldErrors((prev) => ({ ...prev, displayName: validateDisplayNameField(next) }));
                }
              }}
              onBlur={() =>
                setFieldErrors((prev) => ({ ...prev, displayName: validateDisplayNameField(displayName) }))
              }
              disabled={isBusy || isOffline}
              autoComplete="name"
            />
          </FormField>

          <FormField
            id={FIELD_IDS.password}
            label="Mật khẩu"
            required
            helperText="Mật khẩu dùng để đăng nhập lại cho các lần chuyển trọ sau."
            error={fieldErrors.password}
          >
            <Input
              size="large"
              type={showPassword ? 'text' : 'password'}
              placeholder="Tối thiểu 6 ký tự"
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
              onBlur={() =>
                setFieldErrors((prev) => ({ ...prev, password: validatePasswordField(password) }))
              }
              disabled={isBusy || isOffline}
              autoComplete="new-password"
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
              ? 'Đang tạo tài khoản...'
              : isSuccess
              ? 'Đăng ký thành công'
              : 'Tạo tài khoản & Tiếp tục đặt dịch vụ'}
          </Button>
          {isSubmitting && (
            <div className={styles.loadingStatus} data-testid="signup-loading-status">
              <LoadingState
                variant="inline"
                tip="Đang tạo tài khoản và thiết lập phiên đăng nhập..."
              />
            </div>
          )}
          {isSuccess && (
            <div
              className={styles.loadingStatus}
              data-testid="signup-success-status"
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
              <StatusBadge status={SyncStatus.SYNCED} label="Đăng ký thành công" />
              <span>Đang chuyển hướng...</span>
            </div>
          )}
        </div>
      </form>

      {/* Login Transition Toggle */}
      <div className={styles.switcherBox}>
        <span>Đã có tài khoản sinh viên?</span>
        <Button
          variant="link"
          className={styles.linkButton}
          onClick={() => onNavigateLogin(phone.trim() || undefined)}
          disabled={isBusy}
        >
          Đăng nhập ngay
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
