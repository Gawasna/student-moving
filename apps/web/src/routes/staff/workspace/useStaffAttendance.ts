import { useCallback, useEffect, useState } from 'react';
import {
  StaffDutyStatus,
  type StaffAttendanceSummaryDTO,
} from '@student-moving/shared';
import { coordinatorMockService } from '../coordinator/coordinatorMockService';
import { staffAttendanceService } from '../../../services/staff-attendance.service';

export interface AttendanceLogEntry {
  id: string;
  action: string;
  status: StaffDutyStatus;
  timestamp: string;
  coords: { latitude: number; longitude: number } | null;
}

export interface StoredAttendanceState {
  dateKey: string;
  dutyStatus: StaffDutyStatus;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  logs: AttendanceLogEntry[];
}

export function getAttendanceTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getStorageKey(staffId: string): string {
  return `staff.attendance.${staffId}`;
}

export function readStoredAttendanceState(staffId: string | null | undefined): StoredAttendanceState {
  const today = getAttendanceTodayKey();
  const fallback: StoredAttendanceState = {
    dateKey: today,
    dutyStatus: StaffDutyStatus.OFF_DUTY,
    checkedInAt: null,
    checkedOutAt: null,
    logs: [],
  };
  if (!staffId || typeof window === 'undefined') return fallback;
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

export function writeStoredAttendanceState(staffId: string, state: StoredAttendanceState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getStorageKey(staffId), JSON.stringify(state));
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

function mapSummaryToStored(summary: StaffAttendanceSummaryDTO): StoredAttendanceState {
  return {
    dateKey: getAttendanceTodayKey(),
    dutyStatus: summary.dutyStatus,
    checkedInAt: summary.lastCheckinAt,
    checkedOutAt: summary.lastCheckoutAt,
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

export function isCheckedInDutyStatus(dutyStatus: StaffDutyStatus): boolean {
  return (
    dutyStatus === StaffDutyStatus.AVAILABLE ||
    dutyStatus === StaffDutyStatus.ON_DUTY ||
    dutyStatus === StaffDutyStatus.BUSY
  );
}

export function shouldShowCheckinGate(params: {
  isStaffFieldRoute: boolean;
  dutyStatus: StaffDutyStatus;
}): boolean {
  if (!params.isStaffFieldRoute) return false;
  return !isCheckedInDutyStatus(params.dutyStatus);
}

export interface UseStaffAttendanceOptions {
  staffId: string | null | undefined;
  authToken: string | null | undefined;
  enabled: boolean;
  isOffline: boolean;
}

export interface StaffAttendanceController {
  attendance: StoredAttendanceState;
  isLoading: boolean;
  isSubmitting: boolean;
  error: string | null;
  clearError: () => void;
  refreshAttendance: () => Promise<void>;
  transitionDuty: (
    nextStatus: StaffDutyStatus,
    actionLabel: string,
    coords: { latitude: number; longitude: number } | null
  ) => Promise<boolean>;
}

export function useStaffAttendance({
  staffId,
  authToken,
  enabled,
  isOffline,
}: UseStaffAttendanceOptions): StaffAttendanceController {
  const [attendance, setAttendance] = useState<StoredAttendanceState>(() =>
    readStoredAttendanceState(staffId)
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setAttendance(readStoredAttendanceState(staffId));
    setError(null);
  }, [staffId]);

  const refreshAttendance = useCallback(async () => {
    if (!enabled || !staffId || !authToken || isOffline) return;
    setIsLoading(true);
    try {
      const summary = await staffAttendanceService.getMyAttendance(authToken);
      const next = mapSummaryToStored(summary);
      setAttendance(next);
      writeStoredAttendanceState(staffId, next);
      setError(null);
    } catch {
      // Keep cached attendance state if server is temporarily unreachable
    } finally {
      setIsLoading(false);
    }
  }, [enabled, staffId, authToken, isOffline]);

  useEffect(() => {
    void refreshAttendance();
  }, [refreshAttendance]);

  const transitionDuty = useCallback(
    async (
      nextStatus: StaffDutyStatus,
      actionLabel: string,
      coords: { latitude: number; longitude: number } | null
    ): Promise<boolean> => {
      if (!staffId || !authToken) {
        setError('Phiên đăng nhập không hợp lệ.');
        return false;
      }
      if (isOffline) {
        setError('Cần kết nối mạng để điểm danh và cập nhật trạng thái nhận ca.');
        return false;
      }
      if (isSubmitting) return false;

      setIsSubmitting(true);
      setError(null);
      try {
        const summary = await staffAttendanceService.updateMyAttendance(authToken, {
          dutyStatus: nextStatus,
          action: actionLabel,
          latitude: coords?.latitude ?? null,
          longitude: coords?.longitude ?? null,
        });
        const next = mapSummaryToStored(summary);
        setAttendance(next);
        writeStoredAttendanceState(staffId, next);

        try {
          await coordinatorMockService.updateStaffDutyStatus(staffId, nextStatus);
        } catch {
          // Ignore when DB staffId is not in coordinator mock list
        }
        return true;
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể cập nhật trạng thái ca trực. Vui lòng thử lại.'
        );
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [staffId, authToken, isOffline, isSubmitting]
  );

  return {
    attendance,
    isLoading,
    isSubmitting,
    error,
    clearError: () => setError(null),
    refreshAttendance,
    transitionDuty,
  };
}
