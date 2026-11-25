import React from 'react';
import { AlertTriangle, LayoutGrid, LogOut, ShieldCheck, Users, Wifi, WifiOff } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { Button } from '../components/Button';
import styles from './CoordinatorShell.module.css';

export type CoordinatorModuleTab = 'dispatch' | 'staff';

export interface CoordinatorShellProps {
  children: React.ReactNode;
  coordinatorName: string;
  isOnline: boolean;
  activeTab: CoordinatorModuleTab;
  onTabChange: (tab: CoordinatorModuleTab) => void;
  pendingCount?: number;
  incidentCount?: number;
  onLogout: () => void;
}

export const CoordinatorShell: React.FC<CoordinatorShellProps> = ({
  children,
  coordinatorName,
  isOnline,
  activeTab,
  onTabChange,
  pendingCount = 0,
  incidentCount = 0,
  onLogout,
}) => {
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.brandGroup}>
            <BrandMark size={30} />
            <div className={styles.brandText}>
              <span className={styles.eyebrow}>Vận hành nội bộ</span>
              <span className={styles.title}>Trung Tâm Điều Phối</span>
            </div>
          </div>

          <nav className={styles.moduleNav} aria-label="Module điều phối">
            <button
              type="button"
              onClick={() => onTabChange('dispatch')}
              className={`${styles.moduleTab} ${activeTab === 'dispatch' ? styles.moduleTabActive : ''}`.trim()}
              aria-current={activeTab === 'dispatch' ? 'page' : undefined}
            >
              <LayoutGrid size={16} aria-hidden="true" />
              <span>Bàn điều phối</span>
              {pendingCount > 0 ? (
                <span className={styles.pendingBadge} aria-label={`${pendingCount} đơn chờ phân công`}>
                  {pendingCount > 99 ? '99+' : pendingCount}
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => onTabChange('staff')}
              className={`${styles.moduleTab} ${activeTab === 'staff' ? styles.moduleTabActive : ''}`.trim()}
              aria-current={activeTab === 'staff' ? 'page' : undefined}
            >
              <Users size={16} aria-hidden="true" />
              <span>Đội ngũ nhân sự</span>
            </button>
          </nav>

          <div className={styles.actions}>
            {incidentCount > 0 ? (
              <span className={styles.incidentPill} role="status">
                <AlertTriangle size={14} aria-hidden="true" />
                <span>{incidentCount} sự cố</span>
              </span>
            ) : null}

            <span
              className={`${styles.networkPill} ${isOnline ? styles.networkOnline : styles.networkOffline}`.trim()}
              role="status"
            >
              {isOnline ? (
                <>
                  <Wifi size={14} aria-hidden="true" />
                  <span>Trực tuyến</span>
                </>
              ) : (
                <>
                  <WifiOff size={14} aria-hidden="true" />
                  <span>Ngoại tuyến</span>
                </>
              )}
            </span>

            <div className={styles.userBadge}>
              <ShieldCheck size={15} className={styles.userIcon} aria-hidden="true" />
              <span className={styles.userName}>{coordinatorName}</span>
              <span className={styles.roleTag}>Điều phối viên</span>
            </div>

            <Button
              variant="secondary"
              size="small"
              onClick={onLogout}
              icon={<LogOut size={14} aria-hidden="true" />}
            >
              Đăng xuất
            </Button>
          </div>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.container}>{children}</div>
      </main>
    </div>
  );
};
