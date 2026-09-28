import React from 'react';
import { Tag, Button } from 'antd';
import {
  LogoutOutlined,
  CloudUploadOutlined,
  SyncOutlined,
  WifiOutlined,
  DisconnectOutlined,
} from '@ant-design/icons';
import { StaffSession } from '../../../services/auth.service';
import styles from './StaffWorkspace.module.css';

export interface StaffWorkspaceHeaderProps {
  session: StaffSession;
  isOnline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  onOpenSyncDrawer: () => void;
  onLogout: () => void;
}

export const StaffWorkspaceHeader: React.FC<StaffWorkspaceHeaderProps> = ({
  session,
  isOnline,
  isSyncing,
  pendingSyncCount,
  onOpenSyncDrawer,
  onLogout,
}) => {
  return (
    <header className={styles.headerContainer}>
      <div className={styles.headerInner}>
        {/* System Identity (Section 11) */}
        <div className={styles.brandGroup}>
          <span className={styles.systemEyebrow}>Hệ thống vận hành nội bộ</span>
          <h2 className={styles.systemTitle}>Khu Vực Nhân Viên Hiện Trường</h2>
        </div>

        {/* Operational Status & Session Controls */}
        <div className={styles.headerActions}>
          {/* Connection Status Tag */}
          {isOnline ? (
            <Tag icon={<WifiOutlined />} color="success" style={{ margin: 0 }}>
              Trực tuyến
            </Tag>
          ) : (
            <Tag icon={<DisconnectOutlined />} color="warning" style={{ margin: 0 }}>
              Ngoại tuyến
            </Tag>
          )}

          {/* Sync Status Button (Section 17: Visible but subordinate) */}
          {isSyncing ? (
            <Tag icon={<SyncOutlined spin />} color="processing" style={{ margin: 0 }}>
              Đang đồng bộ...
            </Tag>
          ) : pendingSyncCount > 0 ? (
            <button
              type="button"
              className={styles.syncButton}
              onClick={onOpenSyncDrawer}
              title="Xem danh sách thay đổi đang chờ đồng bộ"
            >
              <Tag
                icon={<CloudUploadOutlined />}
                color="warning"
                style={{ cursor: 'pointer', margin: 0 }}
              >
                {pendingSyncCount} thay đổi chờ đồng bộ
              </Tag>
            </button>
          ) : null}

          {/* User Session Badge */}
          <div className={styles.userCard}>
            <span className={styles.userName}>{session.staff.displayName}</span>
            <Tag color="blue" style={{ margin: 0, fontSize: 11 }}>
              Nhân viên
            </Tag>
          </div>

          {/* Logout Button */}
          <Button
            size="middle"
            onClick={onLogout}
            icon={<LogoutOutlined />}
          >
            Đăng xuất
          </Button>
        </div>
      </div>
    </header>
  );
};
