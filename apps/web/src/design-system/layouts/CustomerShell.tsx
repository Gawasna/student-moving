import React, { useState } from 'react';
import { Divider, Drawer } from 'antd';
import { ChevronRight, ClipboardList, LogOut, Menu, User } from 'lucide-react';
import type { CustomerSession } from '../../services/auth.service';
import { BrandMark } from '../components/BrandMark';
import { Button } from '../components/Button';
import { Text } from '../primitives/Text';
import { ScrollIndicator } from '../patterns/ScrollIndicator';
import { SyncIndicator } from '../patterns/SyncIndicator';
import styles from './CustomerShell.module.css';

export type NavKey =
  | 'home'
  | 'services'
  | 'pricing'
  | 'customer'
  | 'bookings'
  | 'booking-detail'
  | 'staff'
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
  onLogoutCustomer?: () => void;
  onNavigateLogin?: () => void;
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
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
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
                  aria-current={isActive ? 'page' : undefined}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className={styles.desktopActions}>
            {customerSession ? (
              <div className={styles.accountGroup}>
                <button
                  type="button"
                  onClick={() => handleNavClick('bookings')}
                  className={styles.accountButton}
                  aria-label="Tài khoản khách hàng"
                >
                  <User size={14} aria-hidden="true" />
                  <span>{customerSession.customer.displayName}</span>
                </button>
                {onLogoutCustomer ? (
                  <Button
                    variant="secondary"
                    size="small"
                    onClick={onLogoutCustomer}
                    aria-label="Đăng xuất"
                    icon={<LogOut size={14} aria-hidden="true" />}
                  >
                    Đăng xuất
                  </Button>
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

            <Button
              variant={activeNav === 'customer' ? 'primary' : 'accent'}
              size="small"
              onClick={() => handleNavClick('customer')}
            >
              Đặt dịch vụ
            </Button>

            {(!isOnline || pendingSyncCount > 0 || isSyncing) ? (
              <SyncIndicator
                isOnline={isOnline}
                isSyncing={isSyncing}
                pendingCount={pendingSyncCount}
                showSynced={false}
                onClick={onOpenSyncDrawer}
              />
            ) : null}
          </div>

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
        </div>
      </header>

      <ScrollIndicator />

      <Drawer
        title={
          <div className={styles.drawerTitle}>
            <BrandMark size={26} />
            <span>Student Moving</span>
          </div>
        }
        placement="right"
        width={300}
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
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLogoutCustomer();
                  }}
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
              onClick={() => handleNavClick('staff')}
              className={styles.footerLink}
            >
              Cổng nhân viên
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
