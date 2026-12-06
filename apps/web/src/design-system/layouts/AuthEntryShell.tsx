import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { Button } from '../components/Button';
import { OfflineBanner } from '../patterns/OfflineBanner';
import {
  resolveSeasonalTheme,
  type SeasonalThemeResolution,
} from '../tokens/seasonal-themes';
import styles from './AuthEntryShell.module.css';

export interface AuthEntryShellProps {
  children: React.ReactNode;
  isOffline?: boolean;
  offlineMessage?: string;
  onBackHome: () => void;
  maxWidth?: number;
  seasonalTheme?: SeasonalThemeResolution;
}

export const AuthEntryShell: React.FC<AuthEntryShellProps> = ({
  children,
  isOffline = false,
  offlineMessage = 'Thiết bị đang ngoại tuyến. Vui lòng kết nối mạng để đăng nhập hoặc tạo tài khoản mới.',
  onBackHome,
  maxWidth = 480,
  seasonalTheme,
}) => {
  const resolvedTheme = seasonalTheme ?? resolveSeasonalTheme();
  return (
    <div
      className={styles.shell}
      data-seasonal-theme={resolvedTheme.enabled ? (resolvedTheme.season ?? undefined) : undefined}
      data-seasonal-palette={resolvedTheme.enabled ? (resolvedTheme.palette?.id ?? undefined) : undefined}
      style={resolvedTheme.enabled ? (resolvedTheme.cssVars as React.CSSProperties) : undefined}
    >
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <button
            type="button"
            className={styles.brand}
            onClick={onBackHome}
            aria-label="Quay về trang chủ Student Moving"
          >
            <BrandMark size={28} />
            <span className={styles.brandTitle}>Student Moving</span>
          </button>

          <Button
            variant="ghost"
            size="small"
            onClick={onBackHome}
            icon={<ArrowLeft size={15} aria-hidden="true" />}
          >
            Về trang chủ
          </Button>
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.centered} style={{ maxWidth }}>
          <OfflineBanner isOffline={isOffline} message={offlineMessage} />
          {children}
        </div>
      </main>

      <footer className={styles.footer}>
        <span>Student Moving · Hệ thống chuyển trọ sinh viên</span>
      </footer>
    </div>
  );
};
