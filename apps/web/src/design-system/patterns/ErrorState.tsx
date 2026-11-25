import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { Button } from '../components/Button';
import styles from './ErrorState.module.css';

export interface ErrorStateProps {
  title?: string;
  message: string;
  isDataSafe?: boolean;
  onRetry?: () => void;
  className?: string;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Không thể hoàn tất thao tác',
  message,
  isDataSafe = true,
  onRetry,
  className = '',
}) => {
  return (
    <div role="alert" className={`${styles.container} ${className}`.trim()}>
      <div className={styles.iconBox} aria-hidden="true">
        <AlertCircle size={20} />
      </div>
      <div className={styles.content}>
        <h3 className={styles.title}>{title}</h3>
        <p className={styles.message}>{message}</p>
        {isDataSafe ? (
          <p className={styles.safeNote}>
            Dữ liệu trên thiết bị của bạn vẫn được lưu an toàn.
          </p>
        ) : null}
        {onRetry ? (
          <div className={styles.actions}>
            <Button
              size="small"
              variant="secondary"
              onClick={onRetry}
              icon={<RefreshCw size={14} aria-hidden="true" />}
            >
              Thử lại
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
};
