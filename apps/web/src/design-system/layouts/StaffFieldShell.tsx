import React, { useEffect, useRef, useState } from 'react';
import { Dropdown, type MenuProps } from 'antd';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  CloudOff,
  History,
  Inbox,
  LogOut,
  MapPin,
  Navigation,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  User,
  Wifi,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { BrandMark } from '../components/BrandMark';
import { ConfirmDialog } from '../components/ConfirmDialog';
import styles from './StaffFieldShell.module.css';

export type StaffModuleTab = 'jobs' | 'checkin' | 'active' | 'history' | 'inbox' | 'incident';

export interface StaffTabConfig {
  id: StaffModuleTab;
  label: string;
  icon: LucideIcon;
}

export const STAFF_TABS: readonly StaffTabConfig[] = [
  { id: 'jobs', label: 'Công việc', icon: ClipboardList },
  { id: 'checkin', label: 'Check-in', icon: MapPin },
  { id: 'active', label: 'Đang chạy', icon: Navigation },
  { id: 'history', label: 'Lịch sử', icon: History },
  { id: 'inbox', label: 'Hộp thư', icon: Inbox },
  { id: 'incident', label: 'Sự cố', icon: AlertTriangle },
] as const;

export interface StaffBottomAction {
  id: string;
  label: string;
  icon: LucideIcon;
  badgeCount?: number;
  isActive?: boolean;
  onClick?: () => void;
}

const SIDEBAR_HIDDEN_STORAGE_KEY = 'staff.sidebarHidden';

function readStoredSidebarHidden(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_HIDDEN_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeStoredSidebarHidden(hidden: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SIDEBAR_HIDDEN_STORAGE_KEY, String(hidden));
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export interface StaffFieldShellProps {
  children: React.ReactNode;
  staffName: string;
  roleLabel?: string;
  isOnline: boolean;
  isSyncing?: boolean;
  pendingSyncCount?: number;
  activeJobsCount?: number;
  unreadInboxCount?: number;
  hasInProgressWork?: boolean;
  hasSyncError?: boolean;
  hasSyncConflict?: boolean;
  activeTab?: StaffModuleTab;
  onTabChange?: (tab: StaffModuleTab) => void;
  bottomActions?: StaffBottomAction[];
  onOpenSyncDrawer?: () => void;
  onBack?: () => void;
  backLabel?: string;
  pageTitle?: string;
  onRefresh?: () => void;
  onLogout: () => void | Promise<void>;
  staffAvatar?: React.ReactNode;
  onEditAvatar?: () => void;
}

export const StaffFieldShell: React.FC<StaffFieldShellProps> = ({
  children,
  staffName,
  roleLabel = 'Nhân viên',
  isOnline,
  isSyncing = false,
  pendingSyncCount = 0,
  activeJobsCount = 0,
  unreadInboxCount = 0,
  hasInProgressWork = false,
  hasSyncError = false,
  hasSyncConflict = false,
  activeTab = 'jobs',
  onTabChange,
  bottomActions,
  onOpenSyncDrawer,
  onBack,
  backLabel = 'Danh sách việc',
  onRefresh,
  onLogout,
  staffAvatar,
  onEditAvatar,
}) => {
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState<boolean>(readStoredSidebarHidden);
  const [now, setNow] = useState<Date>(() => new Date());
  const isLoggingOutRef = useRef(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const formattedTime = now.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const formattedDate = now.toLocaleDateString('vi-VN', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const handleToggleSidebar = () => {
    setSidebarHidden((prev) => {
      const next = !prev;
      writeStoredSidebarHidden(next);
      return next;
    });
  };

  const handleSelectTab = (tabId: StaffModuleTab) => {
    onTabChange?.(tabId);
  };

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

  const statusText = isOnline ? 'Trực tuyến' : 'Ngoại tuyến';

  const syncLabel = hasSyncConflict
    ? 'Xung đột dữ liệu'
    : hasSyncError
      ? 'Lỗi đồng bộ'
      : isSyncing
        ? 'Đang đồng bộ...'
        : pendingSyncCount > 0
          ? `${pendingSyncCount} chờ đồng bộ`
          : isOnline
            ? 'Đã đồng bộ'
            : 'Lưu cục bộ (ngoại tuyến)';

  const syncIcon = hasSyncConflict || hasSyncError ? (
    <AlertTriangle size={15} className={styles.statusIconDanger} aria-hidden="true" />
  ) : isSyncing ? (
    <RefreshCw size={15} className={`${styles.statusIconPrimary} ${styles.spinIcon}`} aria-hidden="true" />
  ) : !isOnline ? (
    <CloudOff size={15} className={styles.statusIconOffline} aria-hidden="true" />
  ) : pendingSyncCount > 0 ? (
    <RefreshCw size={15} className={styles.statusIconOffline} aria-hidden="true" />
  ) : (
    <CheckCircle2 size={15} className={styles.statusIconOnline} aria-hidden="true" />
  );

  const statusDotClass =
    hasSyncConflict || hasSyncError
      ? styles.statusDotDanger
      : !isOnline || pendingSyncCount > 0
        ? styles.statusDotOffline
        : styles.statusDotOnline;

  const profileMenuItems: MenuProps['items'] = [
    {
      key: 'profile-summary',
      disabled: true,
      className: styles.profileMenuStaticItem,
      label: (
        <div className={styles.profileMenuHeader}>
          <span className={styles.profileMenuName}>{staffName}</span>
          <span className={styles.profileMenuRole}>{roleLabel}</span>
        </div>
      ),
    },
    {
      type: 'divider',
    },
    {
      key: 'network-status',
      disabled: true,
      className: styles.profileMenuStaticItem,
      icon: isOnline ? (
        <Wifi size={15} className={styles.statusIconOnline} aria-hidden="true" />
      ) : (
        <WifiOff size={15} className={styles.statusIconOffline} aria-hidden="true" />
      ),
      label: <span className={styles.profileMenuStatus}>{statusText}</span>,
    },
    {
      key: 'sync-status',
      disabled: !onOpenSyncDrawer,
      className: onOpenSyncDrawer ? undefined : styles.profileMenuStaticItem,
      icon: syncIcon,
      label: (
        <div className={styles.syncMenuRow}>
          <span className={styles.profileMenuStatus}>{syncLabel}</span>
          {onOpenSyncDrawer && pendingSyncCount > 0 ? (
            <span className={styles.syncMenuBadge}>
              {pendingSyncCount > 99 ? '99+' : pendingSyncCount}
            </span>
          ) : null}
        </div>
      ),
      onClick: onOpenSyncDrawer,
    },
    ...(onEditAvatar
      ? [
          {
            type: 'divider' as const,
          },
          {
            key: 'edit-avatar',
            label: 'Đổi ảnh đại diện',
            icon: <Camera size={15} aria-hidden="true" />,
            onClick: onEditAvatar,
          },
        ]
      : []),
    ...(onRefresh
      ? [
          {
            type: 'divider' as const,
          },
          {
            key: 'refresh',
            label: 'Làm mới danh sách',
            icon: <RefreshCw size={15} aria-hidden="true" />,
            onClick: onRefresh,
          },
        ]
      : []),
    {
      type: 'divider',
    },
    {
      key: 'logout',
      label: 'Đăng xuất',
      icon: <LogOut size={15} aria-hidden="true" />,
      danger: true,
      disabled: isLoggingOut,
      onClick: handleRequestLogout,
    },
  ];

  const resolvedBottomActions: StaffBottomAction[] = bottomActions ?? [
    {
      id: 'cta-jobs',
      label: 'Công việc',
      icon: ClipboardList,
      isActive: activeTab === 'jobs',
      onClick: () => handleSelectTab('jobs'),
    },
    {
      id: 'cta-checkin',
      label: 'Check-in',
      icon: MapPin,
      isActive: activeTab === 'checkin',
      onClick: () => handleSelectTab('checkin'),
    },
    {
      id: 'cta-inbox',
      label: 'Hộp thư',
      icon: Inbox,
      badgeCount: unreadInboxCount > 0 ? unreadInboxCount : undefined,
      isActive: activeTab === 'inbox',
      onClick: () => handleSelectTab('inbox'),
    },
    {
      id: 'cta-incident',
      label: 'Sự cố',
      icon: AlertTriangle,
      isActive: activeTab === 'incident',
      onClick: () => handleSelectTab('incident'),
    },
    {
      id: 'cta-sync',
      label: 'Đồng bộ',
      icon: isOnline ? RefreshCw : CloudOff,
      badgeCount: pendingSyncCount > 0 ? pendingSyncCount : undefined,
      onClick: onOpenSyncDrawer ?? (() => {}),
    },
  ];

  return (
    <div className={styles.shell} data-density="field">
      <AppHeader
        density="ops"
        hideNavOnMobile
        innerClassName={styles.headerInner}
        brand={
          <div className={styles.brandGroup}>
            {onBack ? (
              <button
                type="button"
                className={styles.backButton}
                onClick={onBack}
                aria-label={backLabel}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span className={styles.backText}>{backLabel}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className={styles.navToggleButton}
                  onClick={handleToggleSidebar}
                  aria-label={sidebarHidden ? 'Hiện thanh điều hướng bên trái' : 'Ẩn thanh điều hướng bên trái'}
                  aria-expanded={!sidebarHidden}
                  title={sidebarHidden ? 'Hiện thanh bên trái' : 'Ẩn thanh bên trái'}
                >
                  {sidebarHidden ? (
                    <PanelLeftOpen size={18} aria-hidden="true" />
                  ) : (
                    <PanelLeftClose size={18} aria-hidden="true" />
                  )}
                </button>

                <BrandMark size={30} />
                <div className={styles.brandText}>
                  <span className={styles.eyebrow}>Vận hành hiện trường</span>
                  <span className={styles.title}>Nhân Viên Hiện Trường</span>
                </div>
              </>
            )}
          </div>
        }
        nav={
          <div
            className={styles.headerClock}
            data-testid="staff-header-clock"
            aria-label="Thời gian hiện tại"
          >
            {formattedTime} · {formattedDate}
          </div>
        }
        actions={
          <div className={styles.actions}>
            <Dropdown menu={{ items: profileMenuItems }} trigger={['click']} placement="bottomRight">
              <button
                type="button"
                className={styles.profileTrigger}
                aria-label="Tùy chọn nhân viên hiện trường"
                title={`${staffName} • ${roleLabel} • ${syncLabel}`}
              >
                <span className={styles.profileAvatar}>
                  {staffAvatar ?? <User size={16} aria-hidden="true" />}
                  <span className={`${styles.statusDot} ${statusDotClass}`} aria-hidden="true" />
                </span>
                <span className={styles.userName}>{staffName}</span>
                {pendingSyncCount > 0 ? (
                  <span className={styles.triggerSyncCount} aria-label={`${pendingSyncCount} chờ đồng bộ`}>
                    {pendingSyncCount > 99 ? '99+' : pendingSyncCount}
                  </span>
                ) : null}
                <ChevronDown size={14} className={styles.profileChevron} aria-hidden="true" />
              </button>
            </Dropdown>
          </div>
        }
      />

      <div className={styles.workspaceFrame}>
        {!onBack ? (
          <aside
            className={`${styles.sideRail} ${sidebarHidden ? styles.sideRailHidden : ''}`.trim()}
            aria-label="Thanh điều hướng nhân viên hiện trường"
            aria-hidden={sidebarHidden}
          >
            <nav className={styles.sideRailNav}>
              {STAFF_TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                const rawBadgeCount =
                  tab.id === 'active'
                    ? activeJobsCount
                    : tab.id === 'inbox'
                      ? unreadInboxCount
                      : 0;
                const showBadge = rawBadgeCount > 0;
                const badgeText = rawBadgeCount > 99 ? '99+' : String(rawBadgeCount);

                return (
                  <button
                    key={tab.id}
                    type="button"
                    tabIndex={sidebarHidden ? -1 : 0}
                    onClick={() => handleSelectTab(tab.id)}
                    className={`${styles.railBtn} ${isActive ? styles.railBtnActive : ''}`.trim()}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={showBadge ? `${tab.label} (${rawBadgeCount})` : tab.label}
                  >
                    <span className={styles.railIconWrap}>
                      <Icon size={19} aria-hidden="true" />
                      {showBadge ? <span className={styles.railBadge}>{badgeText}</span> : null}
                    </span>
                    <span className={styles.railLabel}>{tab.label}</span>
                  </button>
                );
              })}

              {onOpenSyncDrawer ? (
                <>
                  <div className={styles.railDivider} />
                  <button
                    type="button"
                    tabIndex={sidebarHidden ? -1 : 0}
                    onClick={onOpenSyncDrawer}
                    className={styles.railBtn}
                    aria-label="Hàng đợi đồng bộ"
                  >
                    <span className={styles.railIconWrap}>
                      <RefreshCw size={19} aria-hidden="true" />
                      {pendingSyncCount > 0 ? (
                        <span className={styles.railBadge}>
                          {pendingSyncCount > 99 ? '99+' : pendingSyncCount}
                        </span>
                      ) : null}
                    </span>
                    <span className={styles.railLabel}>Đồng bộ</span>
                  </button>
                </>
              ) : null}
            </nav>
          </aside>
        ) : null}

        <main className={styles.main}>{children}</main>
      </div>

      {!onBack ? (
        <nav className={styles.bottomCtaBar} aria-label="Thanh thao tác nhanh hiện trường">
          {resolvedBottomActions.map((action) => {
            const Icon = action.icon;
            return (
              <button
                key={action.id}
                type="button"
                onClick={action.onClick}
                className={`${styles.bottomCtaBtn} ${
                  action.isActive ? styles.bottomCtaBtnActive : ''
                }`.trim()}
                aria-current={action.isActive ? 'page' : undefined}
              >
                <span className={styles.bottomCtaIconWrap}>
                  <Icon size={19} aria-hidden="true" />
                  {action.badgeCount && action.badgeCount > 0 ? (
                    <span className={styles.bottomCtaBadge}>
                      {action.badgeCount > 99 ? '99+' : action.badgeCount}
                    </span>
                  ) : null}
                </span>
                <span className={styles.bottomCtaLabel}>{action.label}</span>
              </button>
            );
          })}
        </nav>
      ) : null}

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
