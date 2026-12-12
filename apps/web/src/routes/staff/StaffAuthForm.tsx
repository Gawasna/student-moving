import React, { useId, useRef, useState } from 'react';
import { ArrowLeft, Eye, EyeOff, Lock, Phone } from 'lucide-react';
import {
  AccessDeniedState,
  Button,
  ErrorSummary,
  ErrorSummaryItem,
  FormField,
  Input,
  OfflineBanner,
} from '@/design-system';
import { authService, StaffSession } from '../../services/auth.service';
import styles from './StaffEntryPage.module.css';

export interface StaffAuthFormProps {
  role: 'staff' | 'coordinator';
  isOffline: boolean;
  staffOnlyMode?: boolean;
  onBackToRoleSelection: () => void;
  onAuthSuccess: (session: StaffSession) => void;
}

export const StaffAuthForm: React.FC<StaffAuthFormProps> = ({
  role,
  isOffline,
  staffOnlyMode = false,
  onBackToRoleSelection,
  onAuthSuccess,
}) => {
  const phoneFieldId = useId();
  const passwordFieldId = useId();
  const summaryRef = useRef<HTMLDivElement>(null);

  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [phoneError, setPhoneError] = useState<string | undefined>(undefined);
  const [passwordError, setPasswordError] = useState<string | undefined>(undefined);
  const [summaryErrors, setSummaryErrors] = useState<ErrorSummaryItem[]>([]);
  const [roleMismatchMessage, setRoleMismatchMessage] = useState<string | null>(null);

  const roleTitle = role === 'coordinator' ? 'Điều phối vận hành' : 'Nhân viên hiện trường';
  const ctaText = role === 'coordinator' ? 'Đăng nhập Điều phối' : 'Đăng nhập Nhân viên';
  const defaultPlaceholderPhone = role === 'coordinator' ? 'Ví dụ: 0988000999' : 'Ví dụ: 0988000111';

  const focusSummary = () => {
    if (typeof window === 'undefined') return;
    window.requestAnimationFrame(() => {
      summaryRef.current?.focus();
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRoleMismatchMessage(null);

    const trimmedPhone = phone.trim();
    const validationErrors: ErrorSummaryItem[] = [];
    if (!trimmedPhone) {
      const msg = 'Vui lòng nhập số điện thoại.';
      setPhoneError(msg);
      validationErrors.push({ field: 'Số điện thoại nhân sự', fieldId: phoneFieldId, message: msg });
    } else {
      setPhoneError(undefined);
    }

    if (!password) {
      const msg = 'Vui lòng nhập mật khẩu nhân sự.';
      setPasswordError(msg);
      validationErrors.push({ field: 'Mật khẩu nhân sự', fieldId: passwordFieldId, message: msg });
    } else {
      setPasswordError(undefined);
    }

    if (validationErrors.length > 0) {
      setSummaryErrors(validationErrors);
      focusSummary();
      return;
    }

    if (isOffline) {
      setSummaryErrors([
        {
          message: 'Bạn đang ngoại tuyến. Không thể đăng nhập tài khoản nội bộ lúc này.',
        },
      ]);
      focusSummary();
      return;
    }

    setSummaryErrors([]);
    setIsSubmitting(true);

    try {
      const result = await authService.staffLogin({
        phone: trimmedPhone,
        password,
        intendedRole: role,
      });

      if (result.success && result.data) {
        onAuthSuccess(result.data);
      } else if (result.roleMismatch) {
        setRoleMismatchMessage(
          result.error?.message ||
            `Tài khoản hiện tại không có quyền truy cập với vai trò ${roleTitle}.`
        );
      } else {
        setSummaryErrors([
          {
            message:
              result.error?.message ||
              'Đăng nhập không thành công. Vui lòng kiểm tra thông tin và thử lại.',
          },
        ]);
        focusSummary();
      }
    } catch {
      setSummaryErrors([
        {
          message: 'Không thể kết nối máy chủ để đăng nhập. Kiểm tra kết nối mạng rồi thử lại.',
        },
      ]);
      focusSummary();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={styles.authFormWrapper}>
      {!staffOnlyMode ? (
        <div className={styles.backNavRow}>
          <Button
            variant="ghost"
            touchSize="field"
            className={styles.backButton}
            onClick={onBackToRoleSelection}
            disabled={isSubmitting}
            icon={<ArrowLeft size={16} aria-hidden="true" />}
          >
            Chọn vai trò khác
          </Button>
        </div>
      ) : null}

      <div className={styles.formHeader}>
        <div className={styles.badgeRow}>
          <span className={styles.badge}>Cổng nội bộ</span>
        </div>
        <h2 className={styles.formTitle}>ĐĂNG NHẬP</h2>
        <p className={styles.formSubtitle}>{roleTitle}</p>
      </div>

      <OfflineBanner
        isOffline={isOffline}
        message="Bạn đang ngoại tuyến. Không thể đăng nhập tài khoản nội bộ lúc này."
      />

      {roleMismatchMessage ? (
        <div className={styles.alertBox}>
          <AccessDeniedState
            title="Không đúng phân quyền vai trò"
            message={roleMismatchMessage}
            onChangeRole={staffOnlyMode ? undefined : onBackToRoleSelection}
          />
        </div>
      ) : null}

      {summaryErrors.length > 0 ? (
        <div className={styles.alertBox}>
          <ErrorSummary
            summaryRef={summaryRef}
            title="Không thể đăng nhập"
            errors={summaryErrors}
          />
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className={styles.formFields} noValidate>
        <FormField
          id={phoneFieldId}
          label="Số điện thoại nhân sự"
          required
          error={phoneError}
        >
          <Input
            size="large"
            inputMode="tel"
            placeholder={defaultPlaceholderPhone}
            prefix={<Phone size={16} className={styles.inputIcon} aria-hidden="true" />}
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value);
              if (phoneError && e.target.value.trim()) {
                setPhoneError(undefined);
              }
            }}
            disabled={isSubmitting || isOffline}
            autoComplete="tel"
          />
        </FormField>

        <FormField
          id={passwordFieldId}
          label="Mật khẩu nhân sự"
          required
          error={passwordError}
        >
          <Input
            size="large"
            type={showPassword ? 'text' : 'password'}
            placeholder="Nhập mật khẩu nội bộ"
            prefix={<Lock size={16} className={styles.inputIcon} aria-hidden="true" />}
            suffix={
              <Button
                variant="text"
                size="small"
                className={styles.passwordToggle}
                onClick={() => setShowPassword((prev) => !prev)}
                disabled={isSubmitting || isOffline}
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                icon={
                  showPassword ? (
                    <EyeOff size={16} aria-hidden="true" />
                  ) : (
                    <Eye size={16} aria-hidden="true" />
                  )
                }
              />
            }
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (passwordError && e.target.value) {
                setPasswordError(undefined);
              }
            }}
            disabled={isSubmitting || isOffline}
            autoComplete="current-password"
          />
        </FormField>

        <div className={styles.submitRow}>
          <Button
            variant="primary"
            touchSize="field"
            htmlType="submit"
            block
            loading={isSubmitting}
            disabled={isOffline}
            className={styles.submitButton}
          >
            {ctaText}
          </Button>
        </div>
      </form>
    </div>
  );
};
