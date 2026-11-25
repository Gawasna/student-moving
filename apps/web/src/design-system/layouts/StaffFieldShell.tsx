import React from 'react';
import { Dropdown, MenuProps } from 'antd';
import { ArrowLeft, LogOut, MoreVertical, RefreshCw, Repeat } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { SyncIndicator } from '../patterns/SyncIndicator';
import styles from './StaffFieldShell.module.css';

export interface StaffFieldShellProps {
  children: React.ReactNode;
  staffName: string;
  roleLabel?: string;
  isOnline: boolean;
  isSyncing?: boolean;
  pendingSyncCount?: number;
  hasSyncError?: boolean;
  hasSyncConflict?: boolean;
  onOpenSyncDrawer?: () => void;
  onBack?: () => void;
  backLabel?: string;
  onRefresh?: () => void;
  onChangeRole?: () => void;
  onLogout: () => void;
}

export const StaffFieldShell: React.FC<StaffFieldShellProps> = ({
  children,
  staffName,
  roleLabel = 'Nhân viên',
  isOnline,
  isSyncing = false,
  pendingSyncCount = 0,
  hasSyncError = false,
  hasSyncConflict = false,
  onOpenSyncDrawer,
  onBack,
  backLabel = 'Danh sách công việc',
  onRefresh,
  onChangeRole,
  onLogout,
}) => {
  const menuItems: MenuProps['items'] = [
    ...(onRefresh
      ? [
          {
            key: 'refresh',
            label: 'Làm mới danh sách',
            icon: <RefreshCw size={15} aria-hidden="true" />,
            onClick: onRefresh,
          },
        ]
      : []),
    ...(onChangeRole
      ? [
          {
            key: 'switch-role',
            label: 'Đổi vai trò',
            icon: <Repeat size={15} aria-hidden="true" />,
            onClick: onChangeRole,
          },
        ]
      : []),
    {
      key: 'logout',
      label: 'Đăng xuất',
      icon: <LogOut size={15} aria-hidden="true" />,
      danger: true,
      onClick: onLogout,
    },
  ];

  return (
    <div className={styles.shell} data-density="field">
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <div className={styles.leftGroup}>
            {onBack ? (
              <button
                type="button"
                className={styles.backButton}
                onClick={onBack}
                aria-label={backLabel}
              >
                <ArrowLeft size={18} aria-hidden="true" />
                <span className={styles.backText}>{backLabel}</span>
              </button>
            ) : (
              <div className={styles.identity}>
                <BrandMark size={28} />
                <div className={styles.identityText}>
                  <span className={styles.staffName}>{staffName}</span>
                  <span className={styles.rolePill}>{roleLabel}</span>
                </div>
              </div>
            )}
          </div>

          <div className={styles.rightGroup}>
            <SyncIndicator
              isOnline={isOnline}
              isSyncing={isSyncing}
              pendingCount={pendingSyncCount}
              hasError={hasSyncError}
              hasConflict={hasSyncConflict}
              showSynced={true}
              compact
              onClick={onOpenSyncDrawer}
            />

            <Dropdown menu={{ items: menuItems }} trigger={['click']} placement="bottomRight">
              <button
                type="button"
                className={styles.menuButton}
                aria-label="Tùy chọn nhân viên hiện trường"
              >
                <MoreVertical size={18} aria-hidden="true" />
              </button>
            </Dropdown>
          </div>
        </div>
      </header>

      <main className={styles.main}>{children}</main>
    </div>
  );
};
