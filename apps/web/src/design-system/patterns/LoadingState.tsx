import React from 'react';
import { Skeleton, Spin } from 'antd';

export interface LoadingStateProps {
  type?: 'skeleton' | 'spinner';
  rows?: number;
  tip?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  type = 'skeleton',
  rows = 4,
  tip = 'Đang tải dữ liệu...',
}) => {
  if (type === 'spinner') {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: 'var(--space-8)' }}>
        <Spin tip={tip} />
      </div>
    );
  }

  return (
    <div style={{ padding: 'var(--space-4)', backgroundColor: 'var(--color-surface)', borderRadius: 'var(--radius-md)' }}>
      <Skeleton active paragraph={{ rows }} />
    </div>
  );
};
