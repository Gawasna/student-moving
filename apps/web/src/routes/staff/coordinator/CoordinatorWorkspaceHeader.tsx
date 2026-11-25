import React from 'react';
import {
  AlertTriangle,
  LayoutGrid,
  LogOut,
  ShieldCheck,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { Button } from '@/design-system';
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
        {/* System Identity */}
        <div className={styles.brandGroup}>
          <span className={styles.systemEyebrow}>Hệ thống vận hành nội bộ</span>
          <h2 className={styles.systemTitle}>Trung Tâm Điều Phối Vận Hành</h2>
        </div>

        {/* Quick Module Switcher Tabs in Header */}
        {onTabChange && (
          <nav className={styles.headerNavGroup} aria-label="Điều hướng phân hệ điều phối">
            <Button
              variant={activeTab === 'dispatch' ? 'primary' : 'secondary'}
              icon={<LayoutGrid size={15} aria-hidden="true" />}
              aria-pressed={activeTab === 'dispatch'}
              onClick={() => onTabChange('dispatch')}
            >
              <span>Bàn điều phối (Dispatch Board)</span>
              {pendingCount > 0 && (
                <span
                  className={`${styles.tabCounterBadge} ${
                    activeTab === 'dispatch' ? styles.tabCounterBadgeActive : ''
                  }`.trim()}
                  aria-label={`${pendingCount} đơn chờ phân công`}
                >
                  {pendingCount > 99 ? '99+' : pendingCount}
                </span>
              )}
            </Button>
            <Button
              variant={activeTab === 'staff' ? 'primary' : 'secondary'}
              icon={<Users size={15} aria-hidden="true" />}
              aria-pressed={activeTab === 'staff'}
              onClick={() => onTabChange('staff')}
            >
              Đội ngũ nhân sự (Staff Directory)
            </Button>
          </nav>
        )}

        {/* Operational Status & Session Controls */}
        <div className={styles.headerActions}>
          {incidentCount > 0 && (
            <span className={styles.incidentAlertPill} role="status">
              <AlertTriangle size={14} aria-hidden="true" />
              <span>Cảnh báo: {incidentCount} sự cố vận hành</span>
            </span>
          )}

          {isOnline ? (
            <span className={`${styles.networkStatusPill} ${styles.networkOnline}`.trim()} role="status">
              <Wifi size={14} aria-hidden="true" />
              <span>Trực tuyến</span>
            </span>
          ) : (
            <span className={`${styles.networkStatusPill} ${styles.networkOffline}`.trim()} role="status">
              <WifiOff size={14} aria-hidden="true" />
              <span>Ngoại tuyến (Bộ nhớ đệm)</span>
            </span>
          )}

          <div className={styles.userCard}>
            <ShieldCheck size={15} className={styles.userIcon} aria-hidden="true" />
            <span className={styles.userName}>{session.staff.displayName}</span>
            <span className={styles.rolePill}>Điều phối viên</span>
          </div>

          <Button
            variant="secondary"
            size="middle"
            onClick={onLogout}
            icon={<LogOut size={15} aria-hidden="true" />}
          >
            Đăng xuất
          </Button>
        </div>
      </div>
    </header>
  );
};
