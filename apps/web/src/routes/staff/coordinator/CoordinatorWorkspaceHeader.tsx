import React from 'react';
import { Tag, Button, Badge } from 'antd';
import {
  LogoutOutlined,
  WifiOutlined,
  DisconnectOutlined,
  SafetyCertificateOutlined,
  AlertOutlined,
  AppstoreOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { StaffSession } from '../../../services/auth.service';
import styles from './CoordinatorWorkspace.module.css';

export interface CoordinatorWorkspaceHeaderProps {
  session: StaffSession;
  isOnline: boolean;
  onLogout: () => void;
  activeTab?: 'dispatch' | 'staff';
  onTabChange?: (tab: 'dispatch' | 'staff') => void;
  incidentCount?: number;
  pendingCount?: number;
}

export const CoordinatorWorkspaceHeader: React.FC<CoordinatorWorkspaceHeaderProps> = ({
  session,
  isOnline,
  onLogout,
  activeTab = 'dispatch',
  onTabChange,
  incidentCount = 0,
  pendingCount = 0,
}) => {
  return (
    <header className={styles.headerContainer}>
      <div className={styles.headerInner}>
        {/* System Identity (Section 10) */}
        <div className={styles.brandGroup}>
          <span className={styles.systemEyebrow}>Hệ thống vận hành nội bộ</span>
          <h2 className={styles.systemTitle}>Trung Tâm Điều Phối Vận Hành</h2>
        </div>

        {/* Quick Module Switcher Tabs in Header */}
        {onTabChange && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Button
              type={activeTab === 'dispatch' ? 'primary' : 'default'}
              icon={<AppstoreOutlined />}
              onClick={() => onTabChange('dispatch')}
            >
              Bàn điều phối (Dispatch Board)
              {pendingCount > 0 && (
                <Badge
                  count={pendingCount}
                  overflowCount={99}
                  style={{
                    backgroundColor: activeTab === 'dispatch' ? '#ffffff' : '#1677ff',
                    color: activeTab === 'dispatch' ? '#1677ff' : '#ffffff',
                    marginLeft: 6,
                  }}
                />
              )}
            </Button>
            <Button
              type={activeTab === 'staff' ? 'primary' : 'default'}
              icon={<TeamOutlined />}
              onClick={() => onTabChange('staff')}
            >
              Đội ngũ nhân sự (Staff Directory)
            </Button>
          </div>
        )}

        {/* Operational Status & Session Controls */}
        <div className={styles.headerActions}>
          {/* Incident Warning Badge */}
          {incidentCount > 0 && (
            <Tag
              icon={<AlertOutlined />}
              color="error"
              style={{
                margin: 0,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontWeight: 600,
                padding: '4px 8px',
              }}
            >
              Cảnh báo: {incidentCount} sự cố vận hành
            </Tag>
          )}

          {/* Connection Status Tag */}
          {isOnline ? (
            <Tag icon={<WifiOutlined />} color="success" style={{ margin: 0 }}>
              Trực tuyến
            </Tag>
          ) : (
            <Tag icon={<DisconnectOutlined />} color="warning" style={{ margin: 0 }}>
              Ngoại tuyến (Bộ nhớ đệm)
            </Tag>
          )}

          {/* User Session Badge */}
          <div className={styles.userCard}>
            <SafetyCertificateOutlined style={{ color: '#722ed1' }} />
            <span className={styles.userName}>{session.staff.displayName}</span>
            <Tag color="purple" style={{ margin: 0, fontSize: 11 }}>
              Điều phối viên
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
