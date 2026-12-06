import React, { useEffect } from 'react';
import { OfflineBanner } from '@/design-system';
import { authService } from '../../services/auth.service';
import { CustomerSignupForm } from './CustomerSignupForm';
import styles from './SignupPage.module.css';

export interface SignupPageProps {
  redirect?: string;
  isOffline: boolean;
  onSuccess: (targetRedirect: string) => void;
  onNavigateLogin: (prefilledPhone?: string) => void;
  onNavigateStaff: () => void;
}

export const SignupPage: React.FC<SignupPageProps> = ({
  redirect,
  isOffline,
  onSuccess,
  onNavigateLogin,
  onNavigateStaff,
}) => {
  const validatedRedirect = authService.validateRedirect(redirect);

  // Section 15: Existing Authenticated Session check
  useEffect(() => {
    if (authService.isAuthenticated()) {
      onSuccess(validatedRedirect);
    }
  }, [validatedRedirect, onSuccess]);

  return (
    <div className={styles.pageWrapper}>
      <div className={styles.authCard}>
        {/* Header Section */}
        <div className={styles.headerSection}>
          <div className={styles.badgeRow}>
            <span className={styles.badge}>Khách hàng</span>
          </div>

          <h1 className={styles.title}>TẠO TÀI KHOẢN</h1>
          <p className={styles.subtitle}>Tạo tài khoản để tiếp tục đặt dịch vụ.</p>
        </div>

        {/* Offline Warning Banner (AC-SU-12) */}
        <OfflineBanner
          isOffline={isOffline}
          message="Bạn đang ngoại tuyến. Không thể tạo tài khoản lúc này."
          className={styles.alertBox}
        />

        {/* Customer Signup Form */}
        <CustomerSignupForm
          redirect={validatedRedirect}
          isOffline={isOffline}
          onSuccess={onSuccess}
          onNavigateLogin={onNavigateLogin}
          onNavigateStaff={onNavigateStaff}
        />
      </div>
    </div>
  );
};
