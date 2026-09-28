import React from 'react';
import { Alert } from 'antd';
import { DisconnectOutlined } from '@ant-design/icons';

export interface OfflineBannerProps {
  isOffline: boolean;
  message?: string;
}

export const OfflineBanner: React.FC<OfflineBannerProps> = ({
  isOffline,
  message = 'Chế độ ngoại tuyến — Mọi thay đổi đang được lưu trên thiết bị và sẽ tự động đồng bộ khi có mạng trở lại.',
}) => {
  if (!isOffline) return null;

  return (
    <div style={{ marginBottom: 'var(--space-4)' }}>
      <Alert
        message={
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <DisconnectOutlined style={{ color: 'var(--color-offline)' }} />
            <span>{message}</span>
          </div>
        }
        type="warning"
        banner
        style={{
          border: '1px solid var(--color-border)',
          borderRadius: 'var(--radius-md)',
          backgroundColor: 'var(--color-warning-bg)',
        }}
      />
    </div>
  );
};
