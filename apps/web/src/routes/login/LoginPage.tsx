import React, { useEffect } from 'react';
import { Alert } from 'antd';
import { SafetyCertificateOutlined } from '@ant-design/icons';
import { authService } from '../../services/auth.service';
import { CustomerLoginForm } from './CustomerLoginForm';
import styles from '../signup/SignupPage.module.css';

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
  const validatedRedirect = authService.validateRedirect(redirect);

  // Section 15: Existing Session Resolution (AC-LG-11)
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

          <h1 className={styles.title}>ĐĂNG NHẬP</h1>
          <p className={styles.subtitle}>Đăng nhập để tiếp tục đặt dịch vụ.</p>

          {/* No-OTP Policy Callout */}
          <div className={styles.policyCallout}>
            <SafetyCertificateOutlined className={styles.policyIcon} />
            <span>Xác thực an toàn bằng mật khẩu. Không cần mã OTP.</span>
          </div>
        </div>

        {/* Offline Warning Banner (Section 20: AC-LG-10) */}
        {isOffline && (
          <div className={styles.alertBox}>
            <Alert
              type="error"
              showIcon
              message="Bạn đang ngoại tuyến. Không thể xác thực tài khoản lúc này."
            />
          </div>
        )}

        {/* Customer Login Form (Section 5, 26) */}
        <CustomerLoginForm
          redirect={validatedRedirect}
          prefilledPhone={prefilledPhone}
          isOffline={isOffline}
          onSuccess={onSuccess}
          onNavigateSignup={onNavigateSignup}
          onNavigateStaff={onNavigateStaff}
        />
      </div>
    </div>
  );
};
