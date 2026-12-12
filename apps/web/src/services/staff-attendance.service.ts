import type {
  ApiResponse,
  StaffAttendanceSummaryDTO,
  StaffDutyUpdatedEvent,
  UpdateStaffDutyStatusRequest,
} from '@student-moving/shared';
import { authFetch } from './http';

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const json = (await res.json()) as ApiResponse<T>;
  if (!res.ok || !json.success || !json.data) {
    throw new Error(json.error?.message || `Request failed (${res.status})`);
  }
  return json.data;
}

export const staffAttendanceService = {
  async getMyAttendance(token: string): Promise<StaffAttendanceSummaryDTO> {
    const res = await authFetch('/api/staff/attendance/me', {
      actor: 'staff',
      fallbackToken: token,
    });
    return parseJsonResponse<StaffAttendanceSummaryDTO>(res);
  },

  async updateMyAttendance(
    token: string,
    payload: UpdateStaffDutyStatusRequest
  ): Promise<StaffAttendanceSummaryDTO> {
    const res = await authFetch('/api/staff/attendance/me', {
      actor: 'staff',
      fallbackToken: token,
      init: {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    });
    return parseJsonResponse<StaffAttendanceSummaryDTO>(res);
  },

  async listDutyStatuses(token: string): Promise<StaffDutyUpdatedEvent[]> {
    const res = await authFetch('/api/staff/duty-statuses', {
      actor: 'staff',
      fallbackToken: token,
    });
    return parseJsonResponse<StaffDutyUpdatedEvent[]>(res);
  },

  async updateStaffDutyStatus(
    token: string,
    staffId: string,
    payload: UpdateStaffDutyStatusRequest
  ): Promise<StaffAttendanceSummaryDTO> {
    const res = await authFetch(`/api/staff/${encodeURIComponent(staffId)}/duty-status`, {
      actor: 'staff',
      fallbackToken: token,
      init: {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
    });
    return parseJsonResponse<StaffAttendanceSummaryDTO>(res);
  },
};
