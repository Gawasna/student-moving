import React, { useEffect, useRef, useState } from 'react';
import { Drawer, Dropdown, Tooltip, type MenuProps } from 'antd';
import {
  Activity,
  BarChart3,
  ChevronDown,
  LayoutGrid,
  LogOut,
  Map as MapIcon,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  User,
  Users,
  Wifi,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { AppHeader } from '../components/AppHeader';
import { BrandMark } from '../components/BrandMark';
import { ConfirmDialog } from '../components/ConfirmDialog';
import styles from './CoordinatorShell.module.css';

export type CoordinatorModuleTab = 'metrics' | 'dispatch' | 'map' | 'staff' | 'presence' | 'inbox';

export interface CoordinatorTabConfig {
  id: CoordinatorModuleTab;
  label: string;
  icon: LucideIcon;
  fullBleed?: boolean;
  fillViewportOnDesktop?: boolean;
}

export const COORDINATOR_TABS: readonly CoordinatorTabConfig[] = [
  { id: 'metrics', label: 'Bảng chỉ số', icon: BarChart3 },
  { id: 'dispatch', label: 'Đơn hàng', icon: LayoutGrid },
  { id: 'map', label: 'Bản đồ điều phối', icon: MapIcon, fillViewportOnDesktop: true },
  { id: 'staff', label: 'Đội ngũ nhân sự', icon: Users },
  { id: 'presence', label: 'Trực tuyến', icon: Activity },
  { id: 'inbox', label: 'Hộp thư', icon: MessageSquare, fullBleed: true, fillViewportOnDesktop: true },
] as const;

const COORDINATOR_TAB_IDS = new Set<string>(COORDINATOR_TABS.map((tab) => tab.id));

export function isCoordinatorModuleTab(value: string): value is CoordinatorModuleTab {
  return COORDINATOR_TAB_IDS.has(value);
}

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'coordinator.sidebarCollapsed';

function readStoredSidebarCollapsed(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function writeStoredSidebarCollapsed(collapsed: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(collapsed));
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

export interface CoordinatorShellProps {
  children: React.ReactNode;
  coordinatorName: string;
  isOnline: boolean;
  activeTab: CoordinatorModuleTab;
  onTabChange: (tab: CoordinatorModuleTab) => void;
  pendingCount?: number;
  incidentCount?: number;
  pendingSyncCount?: number;
  headerActions?: React.ReactNode;
  onLogout: () => void | Promise<void>;
}

export const CoordinatorShell: React.FC<CoordinatorShellProps> = ({
  children,
  coordinatorName,
  isOnline,
  activeTab,
  onTabChange,
  pendingCount = 0,
  incidentCount: _incidentCount = 0,
  pendingSyncCount = 0,
  headerActions,
  onLogout,
}) => {
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readStoredSidebarCollapsed);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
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

  const activeTabConfig =
    COORDINATOR_TABS.find((tab) => tab.id === activeTab) ?? COORDINATOR_TABS[1];

  const handleToggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      writeStoredSidebarCollapsed(next);
      return next;
    });
  };

  const handleSelectTab = (tabId: CoordinatorModuleTab) => {
    onTabChange(tabId);
    setMobileDrawerOpen(false);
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
  const syncSuffix = pendingSyncCount > 0 ? ` • ${pendingSyncCount} chờ đồng bộ` : '';

  const profileMenuItems: MenuProps['items'] = [
    {
      key: 'profile-summary',
      disabled: true,
      className: styles.profileMenuStaticItem,
      label: (
        <div className={styles.profileMenuHeader}>
          <span className={styles.profileMenuName}>{coordinatorName}</span>
          <span className={styles.profileMenuRole}>Điều phối viên</span>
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
      label: (
        <span className={styles.profileMenuStatus}>
          {statusText}
          {syncSuffix}
        </span>
      ),
    },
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

  const renderNavItems = (collapsed: boolean) => (
    <nav className={styles.sidebarNav} aria-label="Module điều phối">
      {COORDINATOR_TABS.map((tab) => {
        const Icon = tab.icon;
        const isActive = activeTab === tab.id;
        const showPendingBadge = tab.id === 'dispatch' && pendingCount > 0;
        const badgeText = pendingCount > 99 ? '99+' : String(pendingCount);

        const button = (
          <button
            key={tab.id}
            type="button"
            onClick={() => handleSelectTab(tab.id)}
            className={`${styles.sidebarItem} ${isActive ? styles.sidebarItemActive : ''} ${
              collapsed ? styles.sidebarItemCollapsed : ''
            }`.trim()}
            aria-current={isActive ? 'page' : undefined}
            aria-label={
              showPendingBadge
                ? `${tab.label} (${pendingCount} đơn chờ phân công)`
                : tab.label
            }
          >
            <span className={styles.sidebarItemIcon}>
              <Icon size={18} aria-hidden="true" />
              {collapsed && showPendingBadge && (
                <span className={styles.collapsedBadgeDot} aria-hidden="true" />
              )}
            </span>

            {!collapsed && <span className={styles.sidebarItemLabel}>{tab.label}</span>}

            {!collapsed && showPendingBadge && (
              <span
                className={styles.pendingBadge}
                aria-label={`${pendingCount} đơn chờ phân công`}
              >
                {badgeText}
              </span>
            )}
          </button>
        );

        return collapsed ? (
          <Tooltip key={tab.id} title={tab.label} placement="right">
            {button}
          </Tooltip>
        ) : (
          button
        );
      })}
    </nav>
  );

  const isFullBleed = Boolean(activeTabConfig.fullBleed);
  const isFillViewportDesktop = Boolean(activeTabConfig.fillViewportOnDesktop);

  return (
    <div className={styles.shell}>
      <AppHeader
        density="ops"
        hideNavOnMobile
        innerClassName={styles.headerInner}
        brand={
          <div className={styles.brandGroup}>
            <button
              type="button"
              className={`${styles.navToggleButton} ${styles.desktopToggle}`.trim()}
              onClick={handleToggleSidebar}
              aria-label={sidebarCollapsed ? 'Mở rộng thanh điều hướng' : 'Thu gọn thanh điều hướng'}
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen size={18} aria-hidden="true" />
              ) : (
                <PanelLeftClose size={18} aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              className={`${styles.navToggleButton} ${styles.mobileToggle}`.trim()}
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Mở menu điều hướng"
              aria-expanded={mobileDrawerOpen}
            >
              <Menu size={18} aria-hidden="true" />
            </button>

            <BrandMark size={30} />
            <div className={styles.brandText}>
              <span className={styles.eyebrow}>Vận hành nội bộ</span>
              <span className={styles.title}>Trung Tâm Điều Phối</span>
            </div>

            <span className={styles.mobileActiveModule}>{activeTabConfig.label}</span>
          </div>
        }
        nav={
          <div
            className={styles.headerClock}
            data-testid="coordinator-header-clock"
            aria-label="Thời gian hiện tại"
          >
            {formattedTime} · {formattedDate}
          </div>
        }
        actions={
          <div className={styles.actions}>
            {headerActions}
            <Dropdown menu={{ items: profileMenuItems }} trigger={['click']} placement="bottomRight">
              <button
                type="button"
                className={styles.profileTrigger}
                aria-label={`Tài khoản điều phối viên: ${coordinatorName}`}
                title={`${coordinatorName} • Điều phối viên`}
              >
                <span className={styles.profileAvatar}>
                  <User size={16} aria-hidden="true" />
                  <span
                    className={`${styles.statusDot} ${
                      isOnline ? styles.statusDotOnline : styles.statusDotOffline
                    }`}
                    aria-hidden="true"
                  />
                </span>
                <span className={styles.userName}>{coordinatorName}</span>
                <ChevronDown size={14} className={styles.profileChevron} aria-hidden="true" />
              </button>
            </Dropdown>
          </div>
        }
      />

      <div className={styles.workspaceFrame}>
        <aside
          className={`${styles.sidebar} ${
            sidebarCollapsed ? styles.sidebarCollapsed : ''
          }`.trim()}
          aria-label="Điều hướng module điều phối"
        >
          <div className={styles.sidebarScroll}>{renderNavItems(sidebarCollapsed)}</div>
        </aside>

        <main
          className={`${styles.main} ${isFullBleed ? styles.mainFullBleed : ''} ${
            isFillViewportDesktop ? styles.mainFillDesktop : ''
          }`.trim()}
        >
          <div
            className={`${styles.container} ${
              isFullBleed ? styles.containerFullBleed : ''
            } ${isFillViewportDesktop ? styles.containerFillDesktop : ''}`.trim()}
          >
            {children}
          </div>
        </main>
      </div>

      <Drawer
        placement="left"
        size={272}
        open={mobileDrawerOpen}
        onClose={() => setMobileDrawerOpen(false)}
        className={styles.mobileDrawer}
        title={
          <div className={styles.drawerTitleGroup}>
            <BrandMark size={26} />
            <div className={styles.drawerTitleText}>
              <span className={styles.eyebrow}>Vận hành nội bộ</span>
              <span className={styles.title}>Trung Tâm Điều Phối</span>
            </div>
          </div>
        }
      >
        {renderNavItems(false)}
      </Drawer>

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
            {pendingSyncCount > 0 ? (
              <span>
                Hiện còn <strong>{pendingSyncCount}</strong> thao tác chưa đồng bộ lên
                máy chủ. Vui lòng hoàn tất đồng bộ trước khi đăng xuất để tránh mất dữ liệu vận
                hành.
              </span>
            ) : (
              <span>
                Bạn có chắc chắn muốn đăng xuất khỏi tài khoản điều phối viên{' '}
                <strong>{coordinatorName}</strong>?
              </span>
            )}
          </>
        }
        onConfirm={handleConfirmLogout}
        onCancel={() => setLogoutConfirmOpen(false)}
      />
    </div>
  );
};
