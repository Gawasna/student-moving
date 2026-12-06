import React, { useRef, useState } from 'react';
import { Dropdown, MenuProps } from 'antd';
import { ArrowLeft, LogOut, MoreVertical, RefreshCw, Repeat } from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { BrandMark } from '../components/BrandMark';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { SyncIndicator } from '../patterns/SyncIndicator';
import styles from './StaffFieldShell.module.css';

export interface StaffFieldShellProps {
  children: React.ReactNode;
  staffName: string;
  roleLabel?: string;
  isOnline: boolean;
  isSyncing?: boolean;
  pendingSyncCount?: number;
  hasInProgressWork?: boolean;
  hasSyncError?: boolean;
  hasSyncConflict?: boolean;
  onOpenSyncDrawer?: () => void;
  onBack?: () => void;
  backLabel?: string;
  pageTitle?: string;
  onRefresh?: () => void;
  onChangeRole?: () => void;
  onLogout: () => void | Promise<void>;
}

export const StaffFieldShell: React.FC<StaffFieldShellProps> = ({
  children,
  staffName,
  roleLabel = 'Nhân viên',
  isOnline,
  isSyncing = false,
  pendingSyncCount = 0,
  hasInProgressWork = false,
  hasSyncError = false,
  hasSyncConflict = false,
  onOpenSyncDrawer,
  onBack,
  backLabel = 'Danh sách công việc',
  pageTitle = 'CÔNG VIỆC ĐƯỢC PHÂN CÔNG',
  onRefresh,
  onChangeRole,
  onLogout,
}) => {
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const isLoggingOutRef = useRef(false);

  const handleRequestLogout = () => {
    if (isLoggingOutRef.current || isLoggingOut) return;
    setLogoutConfirmOpen(true);
  };

  const handleConfirmLogout = async () => {
    if (isLoggingOutRef.current || isLoggingOut) return;
    isLoggingOutRef.current = true;
    setIsLoggingOut(true);
    try {
      await onLogout();
      setLogoutConfirmOpen(false);
    } finally {
      isLoggingOutRef.current = false;
      setIsLoggingOut(false);
    }
  };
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
      disabled: isLoggingOut,
      onClick: handleRequestLogout,
    },
  ];

  return (
    <div className={styles.shell} data-density="field">
      <AppHeader
        density="customer"
        brand={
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
              <div className={styles.brandIdentity}>
                <BrandMark size={30} />
                <span className={styles.brandTitle}>Hiện trường</span>
              </div>
            )}
          </div>
        }
        nav={
          !onBack && pageTitle ? (
            <h1 className={styles.headerPageTitle} data-testid="staff-header-title">
              {pageTitle}
            </h1>
          ) : undefined
        }
        actions={
          <div className={styles.rightGroup}>
            <div className={styles.syncSlot}>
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
            </div>

            <Dropdown menu={{ items: menuItems }} trigger={['click']} placement="bottomRight">
              <button
                type="button"
                className={styles.menuButton}
                aria-label="Tùy chọn nhân viên hiện trường"
              >
                <MoreVertical size={18} aria-hidden="true" />
              </button>
            </Dropdown>

            <div className={styles.accountGroup}>
              <div className={styles.identity}>
                <div className={styles.identityText}>
                  <span className={styles.staffName}>{staffName}</span>
                  <span className={styles.rolePill}>{roleLabel}</span>
                </div>
              </div>

              <Button
                variant="secondary"
                size="small"
                className={styles.logoutIconBtn}
                onClick={handleRequestLogout}
                disabled={isLoggingOut}
                aria-label="Đăng xuất"
                title="Đăng xuất"
                icon={<LogOut size={15} aria-hidden="true" />}
              />
            </div>
          </div>
        }
      />

      <main className={styles.main}>{children}</main>

      <ConfirmDialog
        open={logoutConfirmOpen}
        title="Xác nhận đăng xuất"
        severity={pendingSyncCount > 0 || hasInProgressWork ? 'danger' : 'warning'}
        confirmText="Đăng xuất"
        cancelText={pendingSyncCount > 0 ? 'Ở lại để đồng bộ' : 'Hủy bỏ'}
        loading={isLoggingOut}
        loadingText="Đang đăng xuất an toàn..."
        description={
          <>
            <p>Bạn có chắc chắn muốn đăng xuất khỏi phiên làm việc hiện trường?</p>
            {pendingSyncCount > 0 ? (
              <p>
                <strong>Cảnh báo:</strong> Hiện có {pendingSyncCount} thao tác chưa đồng bộ trong
                hàng đợi ngoại tuyến. Vui lòng đồng bộ trước khi đăng xuất hoặc tiếp tục nếu bạn
                muốn giữ hàng đợi cục bộ.
              </p>
            ) : null}
            {hasInProgressWork ? (
              <p>
                <strong>Lưu ý:</strong> Bạn đang có công việc chưa hoàn tất trên thiết bị này.
              </p>
            ) : null}
          </>
        }
        onConfirm={handleConfirmLogout}
        onCancel={() => {
          if (!isLoggingOut) setLogoutConfirmOpen(false);
        }}
      />
    </div>
  );
};
