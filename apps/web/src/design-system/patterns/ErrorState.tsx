import React from 'react';
import { Alert } from 'antd';
import { Button } from '../components/Button';

export interface ErrorStateProps {
  title?: string;
  message: string;
  isDataSafe?: boolean;
  onRetry?: () => void;
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Không thể hoàn tất thao tác',
  message,
  isDataSafe = true,
  onRetry,
}) => {
  return (
    <div style={{ margin: 'var(--space-4) 0' }}>
      <Alert
        message={title}
        description={
          <div>
            <p style={{ margin: 'var(--space-1) 0' }}>{message}</p>
            {isDataSafe && (
              <p style={{ fontSize: 'var(--font-size-caption)', color: 'var(--color-text-secondary)', margin: 'var(--space-1) 0' }}>
                Dữ liệu trên thiết bị của bạn vẫn được lưu an toàn.
              </p>
            )}
            {onRetry && (
              <div style={{ marginTop: 'var(--space-2)' }}>
                <Button size="small" variant="default" onClick={onRetry}>
                  Thử lại
                </Button>
              </div>
            )}
          </div>
        }
        type="error"
        showIcon
      />
    </div>
  );
};
