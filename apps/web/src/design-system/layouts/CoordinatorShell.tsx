import React, { useRef, useState } from 'react';
import { Activity, BarChart3, LayoutGrid, LogOut, Map as MapIcon, ShieldCheck, Users } from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { BrandMark } from '../components/BrandMark';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import styles from './CoordinatorShell.module.css';

export type CoordinatorModuleTab = 'metrics' | 'dispatch' | 'map' | 'staff' | 'presence';

const TAB_PAGE_TITLES: Record<CoordinatorModuleTab, string> = {
  metrics: 'BẢNG CHỈ SỐ VẬN HÀNH',
  dispatch: 'ĐIỀU PHỐI ĐƠN HÀNG',
  map: 'BẢN ĐỒ ĐIỀU PHỐI TẬP TRUNG',
  staff: 'QUẢN LÝ ĐỘI NGŨ NHÂN SỰ',
  presence: 'TRẠNG THÁI TRỰC TUYẾN',
};

export interface CoordinatorShellProps {
  children: React.ReactNode;
  coordinatorName: string;
  isOnline: boolean;
  activeTab: CoordinatorModuleTab;
  onTabChange: (tab: CoordinatorModuleTab) => void;
  pendingCount?: number;
  incidentCount?: number;
  pendingSyncCount?: number;
  onLogout: () => void | Promise<void>;
}

export const CoordinatorShell: React.FC<CoordinatorShellProps> = ({
  children,
  coordinatorName,
  isOnline: _isOnline,
  activeTab,
  onTabChange,
  pendingCount = 0,
  incidentCount: _incidentCount = 0,
  pendingSyncCount = 0,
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
  return (
    <div className={styles.shell}>
      <AppHeader
        density="ops"
        innerClassName={styles.headerInner}
        brand={
          <div className={styles.brandGroup}>
            <BrandMark size={30} />
            <div className={styles.brandText}>
              <span className={styles.eyebrow}>Vận hành nội bộ</span>
              <span className={styles.title}>Trung Tâm Điều Phối</span>
            </div>
          </div>
        }
        nav={
          <h1 className={styles.headerPageTitle} data-testid="coordinator-header-title">
            {TAB_PAGE_TITLES[activeTab]}
          </h1>
        }
        actions={
          <div className={styles.actions}>
            <div className={styles.accountGroup}>
              <div className={styles.userBadge}>
                <ShieldCheck size={15} className={styles.userIcon} aria-hidden="true" />
                <span className={styles.userName}>{coordinatorName}</span>
                <span className={styles.roleTag}>Điều phối viên</span>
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

      <div className={styles.subHeader}>
        <div className={styles.subHeaderInner}>
          <nav className={styles.moduleNav} aria-label="Module điều phối">
            <button
              type="button"
              onClick={() => onTabChange('metrics')}
              className={`${styles.moduleTab} ${activeTab === 'metrics' ? styles.moduleTabActive : ''}`.trim()}
              aria-current={activeTab === 'metrics' ? 'page' : undefined}
            >
              <BarChart3 size={16} aria-hidden="true" />
              <span className={styles.moduleTabLabel} data-label="Bảng chỉ số">
                Bảng chỉ số
              </span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange('dispatch')}
              className={`${styles.moduleTab} ${activeTab === 'dispatch' ? styles.moduleTabActive : ''}`.trim()}
              aria-current={activeTab === 'dispatch' ? 'page' : undefined}
            >
              <LayoutGrid size={16} aria-hidden="true" />
              <span className={styles.moduleTabLabel} data-label="Đơn hàng">
                Đơn hàng
              </span>
              {pendingCount > 0 ? (
                <span className={styles.pendingBadge} aria-label={`${pendingCount} đơn chờ phân công`}>
                  {pendingCount > 99 ? '99+' : pendingCount}
                </span>
              ) : (
                <span className={`${styles.pendingBadge} ${styles.pendingBadgeHidden}`} aria-hidden="true">
                  0
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => onTabChange('map')}
              className={`${styles.moduleTab} ${activeTab === 'map' ? styles.moduleTabActive : ''}`.trim()}
              aria-current={activeTab === 'map' ? 'page' : undefined}
            >
              <MapIcon size={16} aria-hidden="true" />
              <span className={styles.moduleTabLabel} data-label="Bản đồ điều phối">
                Bản đồ điều phối
              </span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange('staff')}
              className={`${styles.moduleTab} ${activeTab === 'staff' ? styles.moduleTabActive : ''}`.trim()}
              aria-current={activeTab === 'staff' ? 'page' : undefined}
            >
              <Users size={16} aria-hidden="true" />
              <span className={styles.moduleTabLabel} data-label="Đội ngũ nhân sự">
                Đội ngũ nhân sự
              </span>
            </button>

            <button
              type="button"
              onClick={() => onTabChange('presence')}
              className={`${styles.moduleTab} ${activeTab === 'presence' ? styles.moduleTabActive : ''}`.trim()}
              aria-current={activeTab === 'presence' ? 'page' : undefined}
            >
              <Activity size={16} aria-hidden="true" />
              <span className={styles.moduleTabLabel} data-label="Trực tuyến">
                Trực tuyến
              </span>
            </button>
          </nav>
        </div>
      </div>

      <main className={styles.main}>
        <div className={styles.container}>{children}</div>
      </main>

      <ConfirmDialog
        open={logoutConfirmOpen}
        title="Xác nhận đăng xuất"
        severity={pendingSyncCount > 0 ? 'danger' : 'warning'}
        confirmText="Đăng xuất"
        cancelText={pendingSyncCount > 0 ? 'Ở lại để đồng bộ' : 'Hủy bỏ'}
        loading={isLoggingOut}
        loadingText="Đang đăng xuất an toàn..."
        description={
          <>
            <p>Bạn có chắc chắn muốn đăng xuất khỏi Trung Tâm Điều Phối?</p>
            {pendingSyncCount > 0 ? (
              <p>
                <strong>Cảnh báo:</strong> Hiện có {pendingSyncCount} thao tác chưa đồng bộ trong
                hàng đợi ngoại tuyến. Bạn nên ở lại để đồng bộ trước hoặc tiếp tục đăng xuất.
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
