import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HardDrive,
  RefreshCw,
  UploadCloud,
  WifiOff,
} from 'lucide-react';
import styles from './SyncIndicator.module.css';

export interface SyncIndicatorProps {
  isOnline: boolean;
  isSyncing?: boolean;
  pendingCount?: number;
  hasError?: boolean;
  hasConflict?: boolean;
  isLocalSaved?: boolean;
  showSynced?: boolean;
  compact?: boolean;
  onClick?: () => void;
  className?: string;
}

type SyncVisualState =
  | 'offline'
  | 'syncing'
  | 'conflict'
  | 'error'
  | 'pending'
  | 'local'
  | 'synced';

export const SyncIndicator: React.FC<SyncIndicatorProps> = ({
  isOnline,
  isSyncing = false,
  pendingCount = 0,
  hasError = false,
  hasConflict = false,
  isLocalSaved = false,
  showSynced = true,
  compact = false,
  onClick,
  className = '',
}) => {
  const resolveState = (): {
    state: SyncVisualState;
    label: string;
    compactLabel: string;
    ariaLabel: string;
  } | null => {
    if (!isOnline) {
      return {
        state: 'offline',
        label: pendingCount > 0 ? `Ngoại tuyến (${pendingCount} chờ gửi)` : 'Ngoại tuyến',
        compactLabel: pendingCount > 0 ? `Offline (${pendingCount})` : 'Ngoại tuyến',
        ariaLabel: `Trạng thái mạng ngoại tuyến, ${pendingCount} thay đổi đang chờ đồng bộ`,
      };
    }

    if (isSyncing) {
      return {
        state: 'syncing',
        label: 'Đang đồng bộ...',
        compactLabel: 'Đang đồng bộ...',
        ariaLabel: 'Đang đồng bộ dữ liệu lên máy chủ',
      };
    }

    if (hasConflict) {
      return {
        state: 'conflict',
        label: `Xung đột dữ liệu (${pendingCount})`,
        compactLabel: `Xung đột (${pendingCount})`,
        ariaLabel: `Có xung đột dữ liệu cần xử lý, ${pendingCount} mục`,
      };
    }

    if (hasError) {
      return {
        state: 'error',
        label: `Đồng bộ lỗi (${pendingCount})`,
        compactLabel: `Lỗi (${pendingCount})`,
        ariaLabel: `Đồng bộ thất bại, ${pendingCount} thay đổi chờ thử lại`,
      };
    }

    if (pendingCount > 0) {
      return {
        state: 'pending',
        label: `${pendingCount} thay đổi chờ gửi`,
        compactLabel: `${pendingCount} chờ gửi`,
        ariaLabel: `${pendingCount} thay đổi đang chờ đồng bộ`,
      };
    }

    if (isLocalSaved) {
      return {
        state: 'local',
        label: 'Đã lưu cục bộ',
        compactLabel: 'Lưu cục bộ',
        ariaLabel: 'Dữ liệu đã lưu cục bộ trên thiết bị',
      };
    }

    if (!showSynced) {
      return null;
    }

    return {
      state: 'synced',
      label: 'Đã đồng bộ',
      compactLabel: 'Đã đồng bộ',
      ariaLabel: 'Dữ liệu đã được đồng bộ với máy chủ',
    };
  };

  const resolved = resolveState();
  if (!resolved) return null;

  const { state, label, compactLabel, ariaLabel } = resolved;

  const renderIcon = () => {
    switch (state) {
      case 'offline':
        return <WifiOff size={14} className={styles.icon} aria-hidden="true" />;
      case 'syncing':
        return <RefreshCw size={14} className={`${styles.icon} ${styles.spin}`} aria-hidden="true" />;
      case 'conflict':
      case 'error':
        return <AlertTriangle size={14} className={styles.icon} aria-hidden="true" />;
      case 'pending':
        return <UploadCloud size={14} className={styles.icon} aria-hidden="true" />;
      case 'local':
        return <HardDrive size={14} className={styles.icon} aria-hidden="true" />;
      case 'synced':
        return <CheckCircle2 size={14} className={styles.icon} aria-hidden="true" />;
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      aria-disabled={!onClick ? true : undefined}
      className={`${styles.button} ${styles[state]} ${onClick ? styles.interactive : ''} ${className}`.trim()}
    >
      {renderIcon()}
      <span className={styles.text}>{compact ? compactLabel : label}</span>
    </button>
  );
};
