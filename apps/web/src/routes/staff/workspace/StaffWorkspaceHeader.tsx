import React from 'react';
import { LogOut } from 'lucide-react';
import { Button, StatusBadge, SyncIndicator } from '@/design-system';
import { StaffStatus } from '@student-moving/shared';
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

/**
 * Legacy-compatible operational status bar.
 * Renders a compact non-sticky region without a duplicate <header>,
 * since top-level navigation and sticky header live in StaffFieldShell.
 */
export const StaffWorkspaceHeader: React.FC<StaffWorkspaceHeaderProps> = ({
  session,
  isOnline,
  isSyncing,
  pendingSyncCount,
  onOpenSyncDrawer,
  onLogout,
}) => {
  return (
    <div
      className={styles.statusStrip}
      role="region"
      aria-label="Trạng thái nhân viên hiện trường"
    >
      <div className={styles.statusStripInner}>
        <div className={styles.brandGroup}>
          <span className={styles.systemEyebrow}>Hệ thống vận hành nội bộ</span>
          <h2 className={styles.systemTitle}>Khu Vực Nhân Viên Hiện Trường</h2>
        </div>

        <div className={styles.headerActions}>
          <SyncIndicator
            isOnline={isOnline}
            isSyncing={isSyncing}
            pendingCount={pendingSyncCount}
            showSynced
            compact
            onClick={onOpenSyncDrawer}
          />

          <div className={styles.userCard}>
            <span className={styles.userName}>{session.staff.displayName}</span>
            <StatusBadge status={StaffStatus.ACTIVE} label="Nhân viên" />
          </div>

          <Button
            variant="secondary"
            touchSize="field"
            onClick={onLogout}
            icon={<LogOut size={16} aria-hidden="true" />}
          >
            Đăng xuất
          </Button>
        </div>
      </div>
    </div>
  );
};
