import React, { useRef, useState } from 'react';
import { Divider, Drawer } from 'antd';
import { ChevronRight, ClipboardList, LogOut, Menu, User } from 'lucide-react';
import type { CustomerSession } from '../../services/auth.service';
import { AppHeader } from '../components/AppHeader';
import { BrandMark } from '../components/BrandMark';
import { Button } from '../components/Button';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Text } from '../primitives/Text';
import { ScrollIndicator } from '../patterns/ScrollIndicator';
import { SyncIndicator } from '../patterns/SyncIndicator';
import {
  resolveSeasonalTheme,
  type SeasonalThemeResolution,
} from '../tokens/seasonal-themes';
import styles from './CustomerShell.module.css';

export type NavKey =
  | 'home'
  | 'services'
  | 'pricing'
  | 'customer'
  | 'bookings'
  | 'booking-detail'
  | 'staff-login'
  | 'staff'
  | 'coordinator'
  | 'sync'
  | 'signup'
  | 'login';

export interface CustomerShellProps {
  children: React.ReactNode;
  activeNav: NavKey;
  onSelectNav: (nav: NavKey) => void;
  onNavigateSection?: (sectionId: string) => void;
  isOnline: boolean;
  isSyncing?: boolean;
  pendingSyncCount?: number;
  onOpenSyncDrawer?: () => void;
  customerSession?: CustomerSession | null;
  onLogoutCustomer?: () => void | Promise<void>;
  onNavigateLogin?: () => void;
  seasonalTheme?: SeasonalThemeResolution;
}

export const CustomerShell: React.FC<CustomerShellProps> = ({
  children,
  activeNav,
  onSelectNav,
  onNavigateSection,
  isOnline,
  isSyncing = false,
  pendingSyncCount = 0,
  onOpenSyncDrawer,
  customerSession,
  onLogoutCustomer,
  onNavigateLogin,
  seasonalTheme,
}) => {
  const resolvedTheme = seasonalTheme ?? resolveSeasonalTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const isLoggingOutRef = useRef(false);

  const handleRequestLogout = () => {
    if (isLoggingOutRef.current || isLoggingOut) return;
    setMobileMenuOpen(false);
    setLogoutConfirmOpen(true);
  };

  const handleConfirmLogout = async () => {
    if (isLoggingOutRef.current || isLoggingOut || !onLogoutCustomer) return;
    isLoggingOutRef.current = true;
    setIsLoggingOut(true);
    try {
      await onLogoutCustomer();
      setLogoutConfirmOpen(false);
    } finally {
      isLoggingOutRef.current = false;
      setIsLoggingOut(false);
    }
  };

  const handleNavClick = (key: NavKey, sectionId?: string) => {
    setMobileMenuOpen(false);
    if (sectionId && onNavigateSection) {
      onNavigateSection(sectionId);
    } else {
      onSelectNav(key);
    }
  };

  const handleBrandKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      handleNavClick('home');
    }
  };

  const navItems: Array<{ key: NavKey; label: string }> = [
    { key: 'home', label: 'Trang chủ' },
    { key: 'services', label: 'Dịch vụ' },
    { key: 'pricing', label: 'Bảng giá' },
    ...(customerSession ? [{ key: 'bookings' as NavKey, label: 'Đơn của tôi' }] : []),
  ];

  const isBookingsActive = activeNav === 'bookings' || activeNav === 'booking-detail';

  return (
    <div
      className={styles.shell}
      data-seasonal-theme={resolvedTheme.enabled ? (resolvedTheme.season ?? undefined) : undefined}
      data-seasonal-palette={resolvedTheme.enabled ? (resolvedTheme.palette?.id ?? undefined) : undefined}
      style={resolvedTheme.enabled ? (resolvedTheme.cssVars as React.CSSProperties) : undefined}
    >
      <AppHeader
        density="customer"
        brand={
          <button
            type="button"
            className={styles.brand}
            onClick={() => handleNavClick('home')}
            onKeyDown={handleBrandKeyDown}
            aria-label="Student Moving Trang chủ"
          >
            <BrandMark size={30} />
            <span className={styles.brandInfo}>
              <span className={styles.brandTitle}>Student Moving</span>
              <span className={styles.brandSubtitle}>Dịch vụ chuyển trọ sinh viên</span>
            </span>
          </button>
        }
        nav={
          <nav className={styles.desktopNav} aria-label="Điều hướng khách hàng">
            {navItems.map((item) => {
              const isActive =
                item.key === 'bookings' ? isBookingsActive : activeNav === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => handleNavClick(item.key)}
                  className={`${styles.navButton} ${isActive ? styles.navButtonActive : ''}`.trim()}
                  data-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        }
        hideNavOnMobile
        actions={
          <div className={styles.desktopActions}>
            {(!isOnline || pendingSyncCount > 0 || isSyncing) ? (
              <SyncIndicator
                isOnline={isOnline}
                isSyncing={isSyncing}
                pendingCount={pendingSyncCount}
                showSynced={false}
                onClick={onOpenSyncDrawer}
              />
            ) : null}

            <Button
              variant={activeNav === 'customer' ? 'primary' : 'accent'}
              size="small"
              onClick={() => handleNavClick('customer')}
            >
              Đặt dịch vụ
            </Button>

            {customerSession ? (
              <div className={styles.accountGroup}>
                <button
                  type="button"
                  onClick={() => handleNavClick('bookings')}
                  className={styles.accountButton}
                  aria-label="Tài khoản khách hàng"
                >
                  <User size={14} aria-hidden="true" />
                  <span className={styles.accountName}>{customerSession.customer.displayName}</span>
                </button>
                {onLogoutCustomer ? (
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
                ) : null}
              </div>
            ) : onNavigateLogin ? (
              <Button
                variant="secondary"
                size="small"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigateLogin();
                }}
              >
                Đăng nhập
              </Button>
            ) : null}
          </div>
        }
        hideActionsOnMobile
        mobileTrailing={
          <div className={styles.mobileActions}>
            {(!isOnline || pendingSyncCount > 0 || isSyncing) ? (
              <SyncIndicator
                isOnline={isOnline}
                isSyncing={isSyncing}
                pendingCount={pendingSyncCount}
                showSynced={false}
                compact
                onClick={onOpenSyncDrawer}
              />
            ) : null}

            <div className={styles.mobileQuickCta}>
              <Button
                variant={activeNav === 'customer' ? 'primary' : 'accent'}
                size="small"
                onClick={() => handleNavClick('customer')}
              >
                Đặt lịch
              </Button>
            </div>

            <button
              type="button"
              className={styles.menuToggleBtn}
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              aria-expanded={mobileMenuOpen}
            >
              <Menu size={20} aria-hidden="true" />
            </button>
          </div>
        }
      />

      <ScrollIndicator />

      <Drawer
        title={
          <div className={styles.drawerTitle}>
            <BrandMark size={26} />
            <span>Student Moving</span>
          </div>
        }
        placement="right"
        size={300}
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      >
        <nav className={styles.mobileDrawerNav} aria-label="Điều hướng di động">
          {navItems.map((item) => {
            const isActive =
              item.key === 'bookings' ? isBookingsActive : activeNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.key)}
                className={`${styles.mobileNavItem} ${isActive ? styles.mobileNavItemActive : ''}`.trim()}
              >
                <span>{item.label}</span>
                <ChevronRight size={16} className={styles.chevronIcon} aria-hidden="true" />
              </button>
            );
          })}
        </nav>

        <div className={styles.mobileDrawerCta}>
          <Button
            variant={activeNav === 'customer' ? 'primary' : 'accent'}
            size="large"
            className={styles.mobileFullBtn}
            onClick={() => handleNavClick('customer')}
          >
            Đăng ký đặt dịch vụ
          </Button>

          {customerSession ? (
            <div className={styles.mobileAccountStack}>
              <div className={styles.mobileUserCard}>
                <User size={16} aria-hidden="true" />
                <div className={styles.mobileUserMeta}>
                  <div className={styles.mobileUserName}>{customerSession.customer.displayName}</div>
                  <div className={styles.mobileUserPhone}>{customerSession.customer.phone}</div>
                </div>
              </div>
              <Button
                variant="secondary"
                className={styles.mobileFullBtn}
                onClick={() => handleNavClick('bookings')}
                icon={<ClipboardList size={16} aria-hidden="true" />}
              >
                Đơn của tôi
              </Button>
              {onLogoutCustomer ? (
                <Button
                  variant="secondary"
                  className={styles.mobileFullBtn}
                  onClick={handleRequestLogout}
                  disabled={isLoggingOut}
                  icon={<LogOut size={16} aria-hidden="true" />}
                >
                  Đăng xuất
                </Button>
              ) : null}
            </div>
          ) : onNavigateLogin ? (
            <Button
              variant="secondary"
              className={styles.mobileFullBtn}
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigateLogin();
              }}
            >
              Đăng nhập khách hàng
            </Button>
          ) : null}
        </div>

        <Divider />

        <div className={styles.mobileSyncCard}>
          <div className={styles.mobileSyncHeader}>
            <Text weight="semibold">Trạng thái kết nối</Text>
            <span className={isOnline ? styles.onlineLabel : styles.offlineLabel}>
              {isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}
            </span>
          </div>
          <Text variant="caption">
            {isOnline
              ? 'Đã kết nối với máy chủ dịch vụ. Thông tin đặt lịch được cập nhật tức thì.'
              : 'Mất kết nối mạng. Vui lòng kiểm tra Wi-Fi hoặc dữ liệu di động trước khi đặt lịch.'}
          </Text>
        </div>
      </Drawer>

      <main className={styles.main}>{children}</main>

      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div>
            <div className={styles.footerTitle}>Dịch vụ chuyển trọ sinh viên</div>
            <Text variant="caption">
              Hệ thống đặt lịch và vận hành chuyển trọ sinh viên — Student Moving
            </Text>
          </div>

          <div className={styles.footerLinks}>
            <button
              type="button"
              onClick={() => handleNavClick('services')}
              className={styles.footerLink}
            >
              Chi tiết dịch vụ
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('pricing')}
              className={styles.footerLink}
            >
              Bảng giá tham khảo
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('customer')}
              className={styles.footerLink}
            >
              Đặt dịch vụ
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('services', 'faq')}
              className={styles.footerLink}
            >
              Câu hỏi thường gặp
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('staff-login')}
              className={styles.footerLink}
            >
              Cổng nhân viên
            </button>
          </div>
        </div>
      </footer>

      {onLogoutCustomer ? (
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
              <p>Bạn có chắc chắn muốn đăng xuất khỏi tài khoản khách hàng?</p>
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
      ) : null}
    </div>
  );
};
