import React, { useState } from 'react';
import { Drawer, Divider } from 'antd';
import { Menu, ChevronRight } from 'lucide-react';
import { SyncIndicator } from '../patterns/SyncIndicator';
import { ScrollIndicator } from '../patterns/ScrollIndicator';
import { Button } from '../components/Button';
import { Text } from '../primitives/Text';
import styles from './AppShell.module.css';

export type NavKey = 'home' | 'services' | 'pricing' | 'customer' | 'staff' | 'sync' | 'signup' | 'login';

export interface AppShellProps {
  children: React.ReactNode;
  activeNav: NavKey;
  onSelectNav: (nav: NavKey) => void;
  onNavigateSection?: (sectionId: string) => void;
  isOnline: boolean;
  isSyncing?: boolean;
  pendingSyncCount?: number;
  onOpenSyncDrawer?: () => void;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  activeNav,
  onSelectNav,
  onNavigateSection,
  isOnline,
  isSyncing = false,
  pendingSyncCount = 0,
  onOpenSyncDrawer,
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

  const navItems = [
    { key: 'home' as NavKey, label: 'Trang Chủ' },
    { key: 'services' as NavKey, label: 'Dịch Vụ' },
    { key: 'pricing' as NavKey, label: 'Bảng Giá' },
    { key: 'staff' as NavKey, label: 'Hiện Trường' },
  ];

  return (
    <div className={styles.shell}>
      {/* 1. Functional Sticky Header */}
      <header className={styles.header}>
        <div className={styles.headerInner}>
          {/* Service Identity */}
          <div
            className={styles.brand}
            onClick={() => handleNavClick('home')}
            role="button"
            tabIndex={0}
            aria-label="Student Moving Trang Chủ"
          >
            <div className={styles.brandLogo}>SM</div>
            <div className={styles.brandInfo}>
              <div className={styles.brandTitle}>Student Moving</div>
              <span className={styles.brandSubtitle}>Dịch vụ chuyển trọ sinh viên</span>
            </div>
          </div>

          {/* Desktop Navigation Bar (Quy Trình and FAQ removed - they are on Home) */}
          <nav className={styles.desktopNav} aria-label="Điều hướng chính">
            {navItems.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavClick(item.key)}
                className={`${styles.navButton} ${
                  activeNav === item.key ? styles.navButtonActive : ''
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Desktop Actions & Status */}
          <div className={styles.desktopActions}>
            <Button
              variant={activeNav === 'customer' ? 'default' : 'primary'}
              size="small"
              onClick={() => handleNavClick('customer')}
            >
              Đặt Dịch Vụ
            </Button>
            <SyncIndicator
              isOnline={isOnline}
              isSyncing={isSyncing}
              pendingCount={pendingSyncCount}
              onClick={onOpenSyncDrawer}
            />
          </div>

          {/* Mobile Actions: Mini Indicator + Quick CTA + Hamburger Button */}
          <div className={styles.mobileActions}>
            <SyncIndicator
              isOnline={isOnline}
              isSyncing={isSyncing}
              pendingCount={pendingSyncCount}
              onClick={onOpenSyncDrawer}
            />
            <div className={styles.mobileQuickCta}>
              <Button
                variant={activeNav === 'customer' ? 'default' : 'primary'}
                size="small"
                onClick={() => handleNavClick('customer')}
              >
                Đặt Lịch
              </Button>
            </div>
            <button
              type="button"
              className={styles.menuToggleBtn}
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Mở menu điều hướng"
              aria-expanded={mobileMenuOpen}
            >
              <Menu size={20} />
            </button>
          </div>
        </div>
      </header>

      {/* 2. Scroll Indicator (Auto-detects section, displays visible location, fades out on idle) */}
      <ScrollIndicator />

      {/* 3. Mobile Navigation Drawer */}
      <Drawer
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div className={styles.brandLogo}>SM</div>
            <div style={{ fontWeight: 600, fontSize: 15 }}>Student Moving</div>
          </div>
        }
        placement="right"
        width={300}
        open={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        styles={{ body: { padding: '16px' } }}
      >
        <nav className={styles.mobileDrawerNav} aria-label="Điều hướng di động">
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => handleNavClick(item.key)}
              className={`${styles.mobileNavItem} ${
                activeNav === item.key ? styles.mobileNavItemActive : ''
              }`}
            >
              <span>{item.label}</span>
              <ChevronRight size={16} style={{ color: 'var(--color-text-muted)' }} />
            </button>
          ))}
        </nav>

        <div className={styles.mobileDrawerCta}>
          <Button
            variant={activeNav === 'customer' ? 'default' : 'primary'}
            size="middle"
            onClick={() => handleNavClick('customer')}
            style={{ width: '100%' }}
          >
            Đăng Ký Đặt Dịch Vụ
          </Button>
        </div>

        <Divider style={{ margin: '16px 0' }} />

        {/* Mobile Connection & Sync Info */}
        <div className={styles.mobileSyncCard}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text weight="semibold" style={{ fontSize: 13 }}>
              Trạng thái hệ thống
            </Text>
            <span
              style={{
                fontSize: 12,
                color: isOnline ? 'var(--color-success)' : 'var(--color-warning)',
                fontWeight: 600,
              }}
            >
              {isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}
            </span>
          </div>

          <Text variant="caption" style={{ color: 'var(--color-text-secondary)' }}>
            {isOnline
              ? 'Đã kết nối với máy chủ Homelab. Dữ liệu thời gian thực được đồng bộ tức thì.'
              : 'Đang hoạt động trên bộ nhớ đệm thiết bị. Các thay đổi sẽ tự động gửi lên server khi có mạng.'}
          </Text>

          {pendingSyncCount > 0 && (
            <div style={{ marginTop: 6 }}>
              <Button
                variant="default"
                size="small"
                onClick={() => {
                  setMobileMenuOpen(false);
                  if (onOpenSyncDrawer) onOpenSyncDrawer();
                }}
                style={{ width: '100%', fontSize: 12 }}
              >
                Xem {pendingSyncCount} tác vụ chờ đồng bộ
              </Button>
            </div>
          )}
        </div>
      </Drawer>

      {/* 4. Main Page Content */}
      <main className={styles.main}>
        {children}
      </main>

      {/* 5. Compact Operational Footer */}
      <footer className={styles.footer}>
        <div className={styles.footerInner}>
          <div>
            <div style={{ fontWeight: 600, fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text)' }}>
              Dịch vụ chuyển trọ sinh viên
            </div>
            <Text variant="caption">
              Hệ thống quản lý và thực hiện công việc chuyển trọ thực địa — LTDD Đa Nền Tảng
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
              onClick={() => handleNavClick('staff')}
              className={styles.footerLink}
            >
              Dành cho nhân viên
            </button>
            <button
              type="button"
              onClick={() => handleNavClick('services', 'faq')}
              className={styles.footerLink}
            >
              Câu hỏi thường gặp
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
