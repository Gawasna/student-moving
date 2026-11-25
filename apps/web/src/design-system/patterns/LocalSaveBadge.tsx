import React from 'react';
import { HardDrive } from 'lucide-react';
import styles from './LocalSaveBadge.module.css';

export interface LocalSaveBadgeProps {
  label?: string;
  savedAt?: string;
  className?: string;
}

export const LocalSaveBadge: React.FC<LocalSaveBadgeProps> = ({
  label = 'Đã lưu trên thiết bị — chưa gửi server',
  savedAt,
  className = '',
}) => {
  return (
    <div className={`${styles.badge} ${className}`.trim()} role="status">
      <HardDrive size={14} className={styles.icon} aria-hidden="true" />
      <span className={styles.label}>{label}</span>
      {savedAt ? (
        <span className={styles.time}>
          ({new Date(savedAt).toLocaleTimeString('vi-VN')})
        </span>
      ) : null}
    </div>
  );
};
