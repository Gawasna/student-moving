import React from 'react';
import { WifiOff } from 'lucide-react';
import styles from './OfflineBanner.module.css';

export interface OfflineBannerProps {
  isOffline: boolean;
  message?: string;
  className?: string;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({
  isOffline,
  message = 'Chế độ ngoại tuyến — Mọi thay đổi đang được lưu trên thiết bị và sẽ tự động đồng bộ khi có mạng trở lại.',
  className = '',
}) => {
  if (!isOffline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`${styles.banner} ${className}`.trim()}
    >
      <WifiOff size={16} className={styles.icon} aria-hidden="true" />
      <span className={styles.message}>{message}</span>
    </div>
  );
};
