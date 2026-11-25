import React from 'react';
import { Skeleton } from 'antd';
import { Loader2 } from 'lucide-react';
import styles from './LoadingState.module.css';

export interface LoadingStateProps {
  type?: 'skeleton' | 'spinner' | 'inline';
  variant?: 'skeleton' | 'spinner' | 'inline';
  rows?: number;
  tip?: string;
  className?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  type,
  variant,
  rows = 4,
  tip = 'Đang tải dữ liệu...',
  className = '',
}) => {
  const mode = variant || type || 'skeleton';

  if (mode === 'inline') {
    return (
      <div className={`${styles.inline} ${className}`.trim()} role="status" aria-live="polite">
        <Loader2 size={16} className={styles.spinnerIcon} aria-hidden="true" />
        <span className={styles.tip}>{tip}</span>
      </div>
    );
  }

  if (mode === 'spinner') {
    return (
      <div className={`${styles.spinnerContainer} ${className}`.trim()} role="status" aria-live="polite">
        <Loader2 size={24} className={styles.spinnerIcon} aria-hidden="true" />
        <span className={styles.tip}>{tip}</span>
      </div>
    );
  }

  return (
    <div className={`${styles.skeletonContainer} ${className}`.trim()} aria-busy="true">
      <Skeleton active paragraph={{ rows }} />
    </div>
  );
};
