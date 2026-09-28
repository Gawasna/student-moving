import React from 'react';
import { Tag } from 'antd';
import {
  SyncOutlined,
  ExclamationCircleOutlined,
  CloudOutlined,
  DisconnectOutlined,
} from '@ant-design/icons';

export interface SyncIndicatorProps {
  isOnline: boolean;
  isSyncing?: boolean;
  pendingCount?: number;
  hasError?: boolean;
  onClick?: () => void;
}

export const SyncIndicator: React.FC<SyncIndicatorProps> = ({
  isOnline,
  isSyncing = false,
  pendingCount = 0,
  hasError = false,
  onClick,
}) => {
  const renderIndicator = () => {
    if (!isOnline) {
      return (
        <Tag
          icon={<DisconnectOutlined />}
          color="default"
          style={{ cursor: onClick ? 'pointer' : 'default', margin: 0 }}
        >
          Ngoại tuyến ({pendingCount} chờ đồng bộ)
        </Tag>
      );
    }

    if (isSyncing) {
      return (
        <Tag
          icon={<SyncOutlined spin />}
          color="processing"
          style={{ cursor: onClick ? 'pointer' : 'default', margin: 0 }}
        >
          Đang đồng bộ...
        </Tag>
      );
    }

    if (hasError) {
      return (
        <Tag
          icon={<ExclamationCircleOutlined />}
          color="error"
          style={{ cursor: onClick ? 'pointer' : 'default', margin: 0 }}
        >
          Đồng bộ thất bại ({pendingCount})
        </Tag>
      );
    }

    if (pendingCount > 0) {
      return (
        <Tag
          icon={<CloudOutlined />}
          color="warning"
          style={{ cursor: onClick ? 'pointer' : 'default', margin: 0 }}
        >
          {pendingCount} thay đổi chờ gửi
        </Tag>
      );
    }

    // Synced state is removed as per requirements - future systems will manage this UI
    return null;
  };

  const indicator = renderIndicator();
  if (!indicator) return null;

  return <span onClick={onClick}>{indicator}</span>;
};
