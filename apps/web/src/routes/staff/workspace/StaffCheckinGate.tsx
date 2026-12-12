import React, { useCallback, useEffect, useState } from 'react';
import { Alert } from 'antd';
import { LocateFixed, LogIn, LogOut, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { StaffDutyStatus } from '@student-moving/shared';
import { BrandMark, Button } from '@/design-system';
import { mediaStorageService } from '../../../services/media-storage.service';
import styles from './StaffWorkspace.module.css';

export interface StaffCheckinGateProps {
  staffName: string;
  isOnline: boolean;
  isLoading: boolean;
  isSubmitting: boolean;
  error: string | null;
  onClearError: () => void;
  onCheckIn: (coords: { latitude: number; longitude: number } | null) => Promise<boolean>;
  onLogout: () => void | Promise<void>;
}

export const StaffCheckinGate: React.FC<StaffCheckinGateProps> = ({
  staffName,
  isOnline,
  isLoading,
  isSubmitting,
  error,
  onClearError,
  onCheckIn,
  onLogout,
}) => {
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const refreshLocation = useCallback(async () => {
    setLocating(true);
    try {
      const next = await mediaStorageService.getCurrentCoordinates();
      setCoords(next);
      return next;
    } finally {
      setLocating(false);
    }
  }, []);

  useEffect(() => {
    void refreshLocation();
  }, [refreshLocation]);

  const handlePressCheckIn = async () => {
    if (!isOnline || isSubmitting) return;
    const latestCoords = coords ?? (await refreshLocation());
    await onCheckIn(latestCoords);
  };

  const formattedTime = now.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const formattedDate = now.toLocaleDateString('vi-VN', {
    weekday: 'long',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  return (
    <div
      className={styles.checkinGateOverlay}
      role="dialog"
      aria-modal="true"
      aria-labelledby="staff-checkin-gate-title"
      data-testid="staff-checkin-gate"
    >
      <header className={styles.checkinGateHeader}>
        <div className={styles.checkinGateBrand}>
          <BrandMark size={28} />
          <div className={styles.checkinGateIdentity}>
            <span className={styles.checkinGateName}>{staffName}</span>
            <span
              className={`${styles.checkinGateNetBadge} ${
                isOnline ? styles.checkinGateNetOnline : styles.checkinGateNetOffline
              }`.trim()}
            >
              {isOnline ? <Wifi size={12} aria-hidden="true" /> : <WifiOff size={12} aria-hidden="true" />}
              <span>{isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}</span>
            </span>
          </div>
        </div>

        <Button
          variant="secondary"
          size="small"
          onClick={() => void onLogout()}
          icon={<LogOut size={15} aria-hidden="true" />}
        >
          Đăng xuất
        </Button>
      </header>

      <div className={styles.checkinGateBody}>
        <div className={styles.checkinGateCard}>
          <div className={styles.checkinGateClockBox}>
            <span className={styles.checkinGateClock}>{formattedTime}</span>
            <span className={styles.checkinGateDate}>{formattedDate}</span>
          </div>

          <div className={styles.checkinGateTextGroup}>
            <span className={styles.checkinGateEyebrow}>
              {StaffDutyStatus.OFF_DUTY === 'OFF_DUTY' ? 'Yêu cầu điểm danh vào ca' : ''}
            </span>
            <h2 id="staff-checkin-gate-title" className={styles.checkinGateTitle}>
              Check-in để bắt đầu ca làm việc
            </h2>
            <p className={styles.checkinGateDesc}>
              Xác nhận trạng thái <strong>Sẵn sàng nhận việc</strong> để điều phối viên biết bạn đang
              trực tuyến và mở khóa toàn bộ thao tác trên ứng dụng.
            </p>
          </div>

          <div className={styles.gpsInlineBar}>
            <div className={styles.gpsTitleRow}>
              <LocateFixed size={15} className={styles.gpsIcon} aria-hidden="true" />
              <span className={styles.gpsCoords}>
                {coords
                  ? `GPS: ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`
                  : locating
                    ? 'Đang định vị GPS...'
                    : 'Chưa có GPS (vẫn có thể check-in)'}
              </span>
            </div>
            <button
              type="button"
              className={styles.gpsInlineBtn}
              onClick={() => void refreshLocation()}
              disabled={locating}
              aria-label="Cập nhật tọa độ GPS"
            >
              <RefreshCw
                size={14}
                className={locating ? styles.spinIcon : undefined}
                aria-hidden="true"
              />
              <span>Định vị</span>
            </button>
          </div>

          {!isOnline ? (
            <Alert
              type="warning"
              showIcon
              message="Cần kết nối mạng để chấm công"
              description="Điểm danh vào ca bắt buộc phải trực tuyến để đồng bộ trạng thái nhận việc với điều phối viên."
            />
          ) : null}

          {error ? (
            <Alert
              type="error"
              showIcon
              closable
              onClose={onClearError}
              message={error}
            />
          ) : null}

          <Button
            variant="accent"
            touchSize="field"
            className={styles.checkinGateCta}
            loading={isSubmitting || isLoading}
            disabled={!isOnline || isLoading}
            onClick={() => void handlePressCheckIn()}
            icon={<LogIn size={19} aria-hidden="true" />}
          >
            {isLoading ? 'Đang kiểm tra trạng thái ca...' : 'Check-in vào ca (Sẵn sàng)'}
          </Button>
        </div>
      </div>
    </div>
  );
};
