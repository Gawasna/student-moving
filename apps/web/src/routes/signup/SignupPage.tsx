import React, { useEffect } from 'react';
import { Alert } from 'antd';
import { SafetyCertificateOutlined } from '@ant-design/icons';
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
        {/* Header Section (Section 4) */}
        <div className={styles.headerSection}>
          <div className={styles.badgeRow}>
            <span className={styles.badge}>Khách hàng</span>
          </div>

          <h1 className={styles.title}>TẠO TÀI KHOẢN</h1>
          <p className={styles.subtitle}>Tạo tài khoản để tiếp tục đặt dịch vụ.</p>

          {/* No-OTP Policy Callout */}
          <div className={styles.policyCallout}>
            <SafetyCertificateOutlined className={styles.policyIcon} />
            <span>Xác thực tức thì bằng mật khẩu. Không cần mã OTP.</span>
          </div>
        </div>

        {/* Offline Warning Banner (Section 20: AC-SU-12) */}
        {isOffline && (
          <div className={styles.alertBox}>
            <Alert
              type="error"
              showIcon
              message="Bạn đang ngoại tuyến. Không thể tạo tài khoản lúc này."
            />
          </div>
        )}

        {/* Customer Signup Form (Section 5) */}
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
