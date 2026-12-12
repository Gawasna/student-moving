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
  type StaffAttendanceSummaryDTO,
} from '@student-moving/shared';
import { Button, StatusBadge } from '@/design-system';
import { coordinatorMockService } from '../coordinator/coordinatorMockService';
import { mediaStorageService } from '../../../services/media-storage.service';
import { staffAttendanceService } from '../../../services/staff-attendance.service';
import { formatJobSchedule } from './jobQuickHelpers';
import styles from './StaffWorkspace.module.css';

export interface StaffCheckinViewProps {
  staffId: string;
  staffName: string;
  authToken?: string;
  jobs: JobModel[];
  isOffline: boolean;
  onSelectJob: (jobId: string) => void;
}

interface AttendanceLogEntry {
  id: string;
  action: string;
  status: StaffDutyStatus;
  timestamp: string;
  coords: { latitude: number; longitude: number } | null;
}

interface StoredAttendanceState {
  dateKey: string;
  dutyStatus: StaffDutyStatus;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  logs: AttendanceLogEntry[];
  pendingSync?: boolean;
}

function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getStorageKey(staffId: string): string {
  return `staff.attendance.${staffId}`;
}

function readAttendanceState(staffId: string): StoredAttendanceState {
  const today = getTodayKey();
  const fallback: StoredAttendanceState = {
    dateKey: today,
    dutyStatus: StaffDutyStatus.OFF_DUTY,
    checkedInAt: null,
    checkedOutAt: null,
    logs: [],
    pendingSync: false,
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(getStorageKey(staffId));
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as StoredAttendanceState;
    if (parsed.dateKey !== today) return fallback;
    return parsed;
  } catch {
    return fallback;
  }
}

function writeAttendanceState(staffId: string, state: StoredAttendanceState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(staffId), JSON.stringify(state));
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

function mapSummaryToStored(summary: StaffAttendanceSummaryDTO): StoredAttendanceState {
  return {
    dateKey: getTodayKey(),
    dutyStatus: summary.dutyStatus,
    checkedInAt: summary.lastCheckinAt,
    checkedOutAt: summary.lastCheckoutAt,
    pendingSync: false,
    logs: summary.logs.map((log) => ({
      id: log.id,
      action: log.action,
      status: log.dutyStatus,
      timestamp: log.createdAt,
      coords:
        typeof log.latitude === 'number' && typeof log.longitude === 'number'
          ? { latitude: log.latitude, longitude: log.longitude }
          : null,
    })),
  };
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
  staffId,
  staffName,
  authToken,
  jobs,
  isOffline,
  onSelectJob,
}) => {
  const [attendance, setAttendance] = useState<StoredAttendanceState>(() =>
    readAttendanceState(staffId)
  );
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'info' | 'warning'; text: string } | null>(
    null
  );

  useEffect(() => {
    setAttendance(readAttendanceState(staffId));
  }, [staffId]);

  const syncWithServer = useCallback(async () => {
    if (isOffline || !authToken) return;
    const cached = readAttendanceState(staffId);
    try {
      if (cached.pendingSync) {
        const latestLog = cached.logs[0];
        const pushed = await staffAttendanceService.updateMyAttendance(authToken, {
          dutyStatus: cached.dutyStatus,
          action: latestLog?.action,
          latitude: latestLog?.coords?.latitude ?? null,
          longitude: latestLog?.coords?.longitude ?? null,
        });
        const syncedState = mapSummaryToStored(pushed);
        setAttendance(syncedState);
        writeAttendanceState(staffId, syncedState);
        return;
      }

      const summary = await staffAttendanceService.getMyAttendance(authToken);
      const nextState = mapSummaryToStored(summary);
      setAttendance(nextState);
      writeAttendanceState(staffId, nextState);
    } catch {
      // Retain local cache if backend endpoint is temporarily unavailable
    }
  }, [authToken, isOffline, staffId]);

  useEffect(() => {
    void syncWithServer();
  }, [syncWithServer]);

  const refreshLocation = useCallback(async () => {
    setLocating(true);
    try {
      const nextCoords = await mediaStorageService.getCurrentCoordinates();
      setCoords(nextCoords);
      return nextCoords;
    } finally {
      setLocating(false);
    }
  }, []);

  useEffect(() => {
    void refreshLocation();
  }, [refreshLocation]);

  const syncWithCoordinatorMock = useCallback(
    async (nextStatus: StaffDutyStatus) => {
      try {
        await coordinatorMockService.updateStaffDutyStatus(staffId, nextStatus);
      } catch {
        // Staff ID from DB may not exist in coordinatorMockService; ignore safely
      }
    },
    [staffId]
  );

  const handleTransitionDuty = async (nextStatus: StaffDutyStatus, actionLabel: string) => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const latestCoords = coords ?? (await refreshLocation());
      const nowIso = new Date().toISOString();

      if (!isOffline && authToken) {
        try {
          const summary = await staffAttendanceService.updateMyAttendance(authToken, {
            dutyStatus: nextStatus,
            action: actionLabel,
            latitude: latestCoords?.latitude ?? null,
            longitude: latestCoords?.longitude ?? null,
          });
          const synced = mapSummaryToStored(summary);
          setAttendance(synced);
          writeAttendanceState(staffId, synced);
          await syncWithCoordinatorMock(nextStatus);
          setFeedback({
            type: 'success',
            text: `${actionLabel} lúc ${formatClock(nowIso)} (đã lưu lên hệ thống).`,
          });
          return;
        } catch {
          // Fall back to local persistence with pendingSync flag
        }
      }

      const entry: AttendanceLogEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        action: actionLabel,
        status: nextStatus,
        timestamp: nowIso,
        coords: latestCoords,
      };

      const nextState: StoredAttendanceState = {
        dateKey: getTodayKey(),
        dutyStatus: nextStatus,
        checkedInAt:
          nextStatus !== StaffDutyStatus.OFF_DUTY
            ? attendance.checkedInAt ?? nowIso
            : attendance.checkedInAt,
        checkedOutAt: nextStatus === StaffDutyStatus.OFF_DUTY ? nowIso : null,
        logs: [entry, ...attendance.logs].slice(0, 20),
        pendingSync: true,
      };

      setAttendance(nextState);
      writeAttendanceState(staffId, nextState);
      await syncWithCoordinatorMock(nextStatus);

      setFeedback({
        type: 'warning',
        text: `${actionLabel} lúc ${formatClock(nowIso)} (đã lưu cục bộ, sẽ tự đồng bộ khi có mạng).`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const isCheckedIn =
    attendance.dutyStatus !== StaffDutyStatus.OFF_DUTY &&
    attendance.dutyStatus !== StaffDutyStatus.ON_LEAVE;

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
            <span className={styles.attendanceEyebrow}>Chấm công ca trực · {getTodayKey()}</span>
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
                ? `GPS: ${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`
                : locating
                  ? 'Đang lấy tọa độ GPS...'
                  : 'Chưa có GPS (vẫn chấm công được)'}
            </span>
          </div>
          <button
            type="button"
            className={styles.gpsInlineBtn}
            onClick={() => void refreshLocation()}
            disabled={locating}
            aria-label="Cập nhật tọa độ GPS"
          >
            <RefreshCw size={14} className={locating ? styles.spinIcon : undefined} aria-hidden="true" />
            <span>Định vị</span>
          </button>
        </div>

        {!isCheckedIn ? (
          <Button
            variant="accent"
            touchSize="field"
            className={styles.attendancePrimaryCta}
            loading={submitting}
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
                disabled={submitting}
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
                disabled={submitting}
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
                disabled={submitting}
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
              loading={submitting}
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

      {feedback ? (
        <Alert
          type={feedback.type}
          showIcon
          closable
          onClose={() => setFeedback(null)}
          message={feedback.text}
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
