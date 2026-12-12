import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert } from 'antd';
import {
  CheckCircle2,
  Clock,
  LocateFixed,
  LogIn,
  LogOut,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  JobModel,
  JobStatus,
  StaffDutyStatus,
} from '@student-moving/shared';
import { Button, StatusBadge } from '@/design-system';
import { mediaStorageService } from '../../../services/media-storage.service';
import { formatJobSchedule } from './jobQuickHelpers';
import {
  getAttendanceTodayKey,
  isCheckedInDutyStatus,
  type StaffAttendanceController,
} from './useStaffAttendance';
import styles from './StaffWorkspace.module.css';

export interface StaffCheckinViewProps {
  staffName: string;
  jobs: JobModel[];
  isOffline: boolean;
  attendanceController: StaffAttendanceController;
  onSelectJob: (jobId: string) => void;
}

const DUTY_META: Record<
  StaffDutyStatus,
  { label: string; hint: string; toneClass: string }
> = {
  [StaffDutyStatus.OFF_DUTY]: {
    label: 'Ngoài ca trực',
    hint: 'Chưa chấm công vào ca. Bấm Check-in để chuyển sang trạng thái Sẵn sàng nhận việc.',
    toneClass: 'dutyBadgeOff',
  },
  [StaffDutyStatus.AVAILABLE]: {
    label: 'Sẵn sàng nhận việc',
    hint: 'Bạn đang trực ca và sẵn sàng nhận phân công mới từ điều phối viên.',
    toneClass: 'dutyBadgeAvailable',
  },
  [StaffDutyStatus.ON_DUTY]: {
    label: 'Đang làm việc',
    hint: 'Đang thực hiện công việc hiện trường trong ca trực.',
    toneClass: 'dutyBadgeOnDuty',
  },
  [StaffDutyStatus.BUSY]: {
    label: 'Đang bận / Cao điểm',
    hint: 'Tạm ưu tiên hoàn tất đơn hiện tại trước khi nhận thêm đơn mới.',
    toneClass: 'dutyBadgeBusy',
  },
  [StaffDutyStatus.ON_LEAVE]: {
    label: 'Nghỉ phép',
    hint: 'Tài khoản đang ở trạng thái nghỉ phép.',
    toneClass: 'dutyBadgeOff',
  },
};

function formatClock(iso: string | null): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export const StaffCheckinView: React.FC<StaffCheckinViewProps> = ({
  staffName,
  jobs,
  isOffline,
  attendanceController,
  onSelectJob,
}) => {
  const { attendance, isSubmitting, error, clearError, transitionDuty } = attendanceController;
  const [coords, setCoords] = useState<{
    latitude: number;
    longitude: number;
    accuracy?: number;
  } | null>(null);
  const [locating, setLocating] = useState(false);
  const [gpsDisabled, setGpsDisabled] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const refreshLocation = useCallback(async (promptToEnable = false) => {
    setLocating(true);
    try {
      const enabled = await mediaStorageService.isDeviceLocationEnabled(promptToEnable);
      setGpsDisabled(!enabled);
      if (!enabled) {
        setCoords(null);
        return null;
      }
      const nextCoords = await mediaStorageService.getCurrentCoordinates({ promptToEnable });
      setCoords(nextCoords);
      return nextCoords;
    } finally {
      setLocating(false);
    }
  }, []);

  useEffect(() => {
    void refreshLocation(false);
  }, [refreshLocation]);

  const handleTransitionDuty = async (nextStatus: StaffDutyStatus, actionLabel: string) => {
    if (isOffline || isSubmitting) return;
    setSuccessMsg(null);
    clearError();
    const latestCoords = coords ?? (await refreshLocation());
    const ok = await transitionDuty(nextStatus, actionLabel, latestCoords);
    if (ok) {
      setSuccessMsg(`${actionLabel} lúc ${formatClock(new Date().toISOString())}.`);
    }
  };

  const isCheckedIn = isCheckedInDutyStatus(attendance.dutyStatus);
  const dutyMeta = DUTY_META[attendance.dutyStatus];

  const activeOrAssignedJobs = useMemo(
    () =>
      jobs.filter(
        (j) =>
          j.status === JobStatus.ASSIGNED ||
          j.status === JobStatus.IN_PROGRESS ||
          j.status === JobStatus.IN_TRANSIT
      ),
    [jobs]
  );

  return (
    <div className={styles.checkinRoot}>
      <section className={styles.attendanceCard} aria-label="Chấm công ca trực">
        <div className={styles.attendanceHeader}>
          <div className={styles.attendanceIdentity}>
            <span className={styles.attendanceEyebrow}>
              Chấm công ca trực · {getAttendanceTodayKey()}
            </span>
            <h2 className={styles.attendanceName}>{staffName}</h2>
          </div>
          <span className={`${styles.dutyBadge} ${styles[dutyMeta.toneClass]}`}>
            {dutyMeta.label}
          </span>
        </div>

        <p className={styles.attendanceHint}>{dutyMeta.hint}</p>

        <div className={styles.attendanceMetrics}>
          <div className={styles.attendanceMetricBox}>
            <span className={styles.attendanceMetricLabel}>Giờ vào ca</span>
            <strong className={styles.attendanceMetricValue}>
              {formatClock(attendance.checkedInAt)}
            </strong>
          </div>
          <div className={styles.attendanceMetricBox}>
            <span className={styles.attendanceMetricLabel}>Giờ ra ca</span>
            <strong className={styles.attendanceMetricValue}>
              {formatClock(attendance.checkedOutAt)}
            </strong>
          </div>
          <div className={styles.attendanceMetricBox}>
            <span className={styles.attendanceMetricLabel}>Đơn đang phụ trách</span>
            <strong className={styles.attendanceMetricValue}>{activeOrAssignedJobs.length}</strong>
          </div>
        </div>

        <div className={styles.gpsInlineBar}>
          <div className={styles.gpsTitleRow}>
            <LocateFixed size={15} className={styles.gpsIcon} aria-hidden="true" />
            <span className={styles.gpsCoords}>
              {coords
                ? `GPS: ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}${
                    typeof coords.accuracy === 'number'
                      ? ` (±${Math.round(coords.accuracy)}m)`
                      : ''
                  }`
                : locating
                  ? 'Đang lấy tọa độ GPS...'
                  : gpsDisabled
                    ? 'GPS trên điện thoại đang tắt. Bấm Định vị để bật.'
                    : 'Chưa có GPS (vẫn chấm công được)'}
            </span>
          </div>
          <button
            type="button"
            className={styles.gpsInlineBtn}
            onClick={() => void refreshLocation(true)}
            disabled={locating}
            aria-label="Cập nhật tọa độ GPS"
          >
            <RefreshCw size={14} className={locating ? styles.spinIcon : undefined} aria-hidden="true" />
            <span>Định vị</span>
          </button>
        </div>

        {isOffline ? (
          <Alert
            type="warning"
            showIcon
            message="Cần có kết nối mạng để chấm công hoặc đổi trạng thái ca trực"
          />
        ) : null}

        {!isCheckedIn ? (
          <Button
            variant="accent"
            touchSize="field"
            className={styles.attendancePrimaryCta}
            loading={isSubmitting}
            disabled={isOffline}
            onClick={() =>
              void handleTransitionDuty(StaffDutyStatus.AVAILABLE, 'Check-in Sẵn sàng nhận việc')
            }
            icon={<LogIn size={18} aria-hidden="true" />}
          >
            Check-in vào ca (Sẵn sàng)
          </Button>
        ) : (
          <div className={styles.attendanceActionsGroup}>
            <div className={styles.dutySwitchRow} role="group" aria-label="Chuyển trạng thái trực">
              <button
                type="button"
                disabled={isSubmitting || isOffline}
                onClick={() =>
                  void handleTransitionDuty(StaffDutyStatus.AVAILABLE, 'Chuyển Sẵn sàng')
                }
                className={`${styles.dutySwitchBtn} ${
                  attendance.dutyStatus === StaffDutyStatus.AVAILABLE ? styles.dutySwitchBtnActive : ''
                }`.trim()}
              >
                <ShieldCheck size={16} aria-hidden="true" />
                <span>Sẵn sàng</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting || isOffline}
                onClick={() =>
                  void handleTransitionDuty(StaffDutyStatus.ON_DUTY, 'Chuyển Đang làm việc')
                }
                className={`${styles.dutySwitchBtn} ${
                  attendance.dutyStatus === StaffDutyStatus.ON_DUTY ? styles.dutySwitchBtnActive : ''
                }`.trim()}
              >
                <Clock size={16} aria-hidden="true" />
                <span>Đang làm</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting || isOffline}
                onClick={() =>
                  void handleTransitionDuty(StaffDutyStatus.BUSY, 'Chuyển Đang bận')
                }
                className={`${styles.dutySwitchBtn} ${
                  attendance.dutyStatus === StaffDutyStatus.BUSY ? styles.dutySwitchBtnActive : ''
                }`.trim()}
              >
                <CheckCircle2 size={16} aria-hidden="true" />
                <span>Bận</span>
              </button>
            </div>

            <Button
              variant="secondary"
              touchSize="field"
              className={styles.checkoutBtn}
              loading={isSubmitting}
              disabled={isOffline}
              onClick={() =>
                void handleTransitionDuty(StaffDutyStatus.OFF_DUTY, 'Check-out kết thúc ca')
              }
              icon={<LogOut size={17} aria-hidden="true" />}
            >
              Check-out kết thúc ca
            </Button>
          </div>
        )}
      </section>

      {error ? (
        <Alert type="error" showIcon closable onClose={clearError} message={error} />
      ) : null}

      {successMsg ? (
        <Alert
          type="success"
          showIcon
          closable
          onClose={() => setSuccessMsg(null)}
          message={successMsg}
        />
      ) : null}

      <section className={styles.checkinSection} aria-label="Nhật ký chấm công hôm nay">
        <div className={styles.sectionHeaderRow}>
          <h3 className={styles.sectionHeading}>
            Nhật ký chấm công hôm nay ({attendance.logs.length})
          </h3>
        </div>

        {attendance.logs.length === 0 ? (
          <div className={styles.attendanceLogEmpty}>
            Chưa có lượt chấm công nào trong hôm nay.
          </div>
        ) : (
          <div className={styles.attendanceLogList}>
            {attendance.logs.map((entry) => (
              <div key={entry.id} className={styles.attendanceLogRow}>
                <div className={styles.attendanceLogLeft}>
                  <span className={styles.attendanceLogTime}>{formatClock(entry.timestamp)}</span>
                  <span className={styles.attendanceLogAction}>{entry.action}</span>
                </div>
                {entry.coords ? (
                  <span className={styles.attendanceLogGps}>
                    {entry.coords.latitude.toFixed(4)}, {entry.coords.longitude.toFixed(4)}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      {activeOrAssignedJobs.length > 0 ? (
        <section className={styles.checkinSection} aria-label="Công việc cần chú ý">
          <div className={styles.sectionHeaderRow}>
            <h3 className={styles.sectionHeading}>
              Công việc trong ca ({activeOrAssignedJobs.length})
            </h3>
          </div>
          <div className={styles.jobListStack}>
            {activeOrAssignedJobs.slice(0, 3).map((job) => (
              <div key={job.id} className={styles.compactJobRow}>
                <div className={styles.compactJobInfo}>
                  <div className={styles.jobMetaLeft}>
                    <span className={styles.jobCode}>#{job.id.slice(0, 8)}</span>
                    <StatusBadge status={job.status} />
                  </div>
                  <span className={styles.attendanceLogGps}>
                    {formatJobSchedule(job.scheduledAt || job.booking?.preferredTime)}
                  </span>
                </div>
                <Button
                  variant="secondary"
                  touchSize="field"
                  onClick={() => onSelectJob(job.id)}
                >
                  Mở đơn
                </Button>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
};
