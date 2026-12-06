import React, { useEffect, useMemo } from 'react';
import { OfflineBanner } from '@/design-system';
import { authService } from '../../services/auth.service';
import { CustomerLoginForm } from './CustomerLoginForm';
import styles from '../signup/SignupPage.module.css';
import loginStyles from './LoginPage.module.css';

export interface LoginPageProps {
  redirect?: string;
  prefilledPhone?: string;
  isOffline: boolean;
  onSuccess: (targetRedirect: string) => void;
  onNavigateSignup: () => void;
  onNavigateStaff: () => void;
}

export const LoginPage: React.FC<LoginPageProps> = ({
  redirect,
  prefilledPhone,
  isOffline,
  onSuccess,
  onNavigateSignup,
  onNavigateStaff,
}) => {
  const validatedRedirect = redirect?.trim() ? authService.validateRedirect(redirect) : '/';
  const resolvedPrefilledPhone = useMemo(() => {
    if (prefilledPhone?.trim()) {
      return prefilledPhone.trim();
    }
    if (typeof window === 'undefined') {
      return '';
    }
    return new URLSearchParams(window.location.search).get('phone')?.trim() || '';
  }, [prefilledPhone]);

  // Section 15: Existing Session Resolution (AC-LG-11)
  useEffect(() => {
    if (authService.isAuthenticated()) {
      onSuccess(validatedRedirect);
    }
  }, [validatedRedirect, onSuccess]);

  return (
    <div className={loginStyles.pageWrapper}>
      <div className={styles.authCard}>
        {/* Header Section */}
        <div className={styles.headerSection}>
          <div className={styles.badgeRow}>
            <span className={styles.badge}>Khách hàng</span>
          </div>

          <h1 className={styles.title}>ĐĂNG NHẬP</h1>
          <p className={styles.subtitle}>Đăng nhập để tiếp tục đặt dịch vụ.</p>
        </div>

        {/* Offline Warning Banner (AC-LG-10) */}
        <OfflineBanner
          isOffline={isOffline}
          message="Bạn đang ngoại tuyến. Không thể xác thực tài khoản lúc này."
          className={styles.alertBox}
        />

        {/* Customer Login Form */}
        <CustomerLoginForm
          redirect={validatedRedirect}
          prefilledPhone={resolvedPrefilledPhone}
          isOffline={isOffline}
          onSuccess={onSuccess}
          onNavigateSignup={onNavigateSignup}
          onNavigateStaff={onNavigateStaff}
        />
      </div>
    </div>
  );
};
