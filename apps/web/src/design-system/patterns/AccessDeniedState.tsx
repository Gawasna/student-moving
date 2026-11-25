import React from 'react';
import { ShieldAlert, ArrowLeft, LogOut, Home } from 'lucide-react';
import { Button } from '../components/Button';
import styles from './AccessDeniedState.module.css';

export interface AccessDeniedStateProps {
  title?: string;
  message?: string;
  userName?: string;
  currentRole?: string;
  targetArea?: string;
  onChangeRole?: () => void;
  onLogout?: () => void;
  onBackHome?: () => void;
  className?: string;
}

export const AccessDeniedState: React.FC<AccessDeniedStateProps> = ({
  title = 'Không có quyền truy cập',
  message,
  userName,
  currentRole,
  targetArea = 'khu vực vận hành này',
  onChangeRole,
  onLogout,
  onBackHome,
  className = '',
}) => {
  const resolvedMessage =
    message ||
    (userName
      ? `Tài khoản ${userName}${currentRole ? ` (${currentRole})` : ''} không có quyền truy cập vào ${targetArea}.`
      : `Tài khoản hiện tại không có quyền truy cập vào ${targetArea}.`);

  return (
    <div
      role="alert"
      className={`${styles.container} ${className}`.trim()}
    >
      <div className={styles.card}>
        <div className={styles.iconBox} aria-hidden="true">
          <ShieldAlert size={24} />
        </div>
        <h2 className={styles.title}>{title}</h2>
        <p className={styles.description}>{resolvedMessage}</p>
        <div className={styles.actions}>
          {onChangeRole ? (
            <Button
              variant="primary"
              touchSize="field"
              icon={<ArrowLeft size={16} aria-hidden="true" />}
              onClick={onChangeRole}
            >
              Chọn vai trò khác
            </Button>
          ) : null}
          {onLogout ? (
            <Button
              variant="secondary"
              touchSize="field"
              icon={<LogOut size={16} aria-hidden="true" />}
              onClick={onLogout}
            >
              Đăng xuất tài khoản
            </Button>
          ) : null}
          {onBackHome ? (
            <Button
              variant="ghost"
              touchSize="field"
              icon={<Home size={16} aria-hidden="true" />}
              onClick={onBackHome}
            >
              Về trang chủ
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
};
