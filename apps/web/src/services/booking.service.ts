import {
  ApiResponse,
  BookingModel,
  CancelBookingResponse,
  CreateBookingRequest,
  CustomerBookingDetailDto,
} from '@student-moving/shared';
import { authService } from './auth.service';

export interface BookingServiceError {
  code: string;
  message: string;
  details?: Array<{ field: string; message: string }>;
  unauthorized?: boolean;
  statusCode?: number;
}

export interface BookingServiceResult<T> {
  success: boolean;
  data?: T;
  error?: BookingServiceError;
}

function getAuthHeaders(): Record<string, string> {
  const session = authService.getSession();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (session?.token) {
    headers.Authorization = `Bearer ${session.token}`;
  }
  return headers;
}

function checkOffline(): BookingServiceError | null {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      code: 'OFFLINE',
      message: 'Bạn đang ngoại tuyến. Vui lòng kết nối Internet và thử lại.',
    };
  }
  return null;
}

function handleUnauthorized(status: number): boolean {
  if (status === 401) {
    authService.clearSession();
    return true;
  }
  return false;
}

class BookingService {
  async listMyBookings(statusFilter?: string): Promise<BookingServiceResult<CustomerBookingDetailDto[]>> {
    const offlineErr = checkOffline();
    if (offlineErr) return { success: false, error: offlineErr };

    try {
      const url = statusFilter
        ? `/api/bookings?status=${encodeURIComponent(statusFilter)}`
        : '/api/bookings';
      const res = await fetch(url, {
        method: 'GET',
        headers: getAuthHeaders(),
      });

      const json = (await res.json().catch(() => null)) as ApiResponse<CustomerBookingDetailDto[]> | null;

      if (handleUnauthorized(res.status)) {
        return {
          success: false,
          error: {
            code: 'AUTH_REQUIRED',
            message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
            unauthorized: true,
            statusCode: 401,
          },
        };
      }

      if (res.ok && json?.success && Array.isArray(json.data)) {
        return { success: true, data: json.data };
      }

      return {
        success: false,
        error: {
          code: json?.error?.code || 'FETCH_BOOKINGS_FAILED',
          message: json?.error?.message || 'Không thể tải danh sách đơn đặt lịch.',
          statusCode: res.status,
        },
      };
    } catch {
      return {
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: 'Không thể kết nối máy chủ để tải danh sách đơn.',
        },
      };
    }
  }

  async getBookingDetail(id: string): Promise<BookingServiceResult<CustomerBookingDetailDto>> {
    const offlineErr = checkOffline();
    if (offlineErr) return { success: false, error: offlineErr };

    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(id)}`, {
        method: 'GET',
        headers: getAuthHeaders(),
      });

      const json = (await res.json().catch(() => null)) as ApiResponse<CustomerBookingDetailDto> | null;

      if (handleUnauthorized(res.status)) {
        return {
          success: false,
          error: {
            code: 'AUTH_REQUIRED',
            message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
            unauthorized: true,
            statusCode: 401,
          },
        };
      }

      if (res.ok && json?.success && json.data) {
        return { success: true, data: json.data };
      }

      return {
        success: false,
        error: {
          code: json?.error?.code || (res.status === 403 ? 'FORBIDDEN' : res.status === 404 ? 'NOT_FOUND' : 'FETCH_BOOKING_FAILED'),
          message:
            json?.error?.message ||
            (res.status === 403
              ? 'Bạn không có quyền truy cập đơn đặt lịch này.'
              : res.status === 404
              ? 'Không tìm thấy đơn đặt lịch yêu cầu.'
              : 'Không thể tải chi tiết đơn đặt lịch.'),
          statusCode: res.status,
        },
      };
    } catch {
      return {
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: 'Không thể kết nối máy chủ để tải thông tin đơn.',
        },
      };
    }
  }

  async cancelBooking(id: string, reason: string): Promise<BookingServiceResult<CancelBookingResponse>> {
    const offlineErr = checkOffline();
    if (offlineErr) return { success: false, error: offlineErr };

    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ reason: reason.trim() }),
      });

      const json = (await res.json().catch(() => null)) as ApiResponse<CancelBookingResponse> | null;

      if (handleUnauthorized(res.status)) {
        return {
          success: false,
          error: {
            code: 'AUTH_REQUIRED',
            message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
            unauthorized: true,
            statusCode: 401,
          },
        };
      }

      if (res.ok && json?.success && json.data) {
        return { success: true, data: json.data };
      }

      return {
        success: false,
        error: {
          code: json?.error?.code || 'CANCEL_BOOKING_FAILED',
          message: json?.error?.message || 'Không thể hủy đơn đặt lịch. Vui lòng thử lại.',
          statusCode: res.status,
        },
      };
    } catch {
      return {
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: 'Lỗi kết nối máy chủ khi gửi yêu cầu hủy lịch.',
        },
      };
    }
  }

  async createBooking(payload: CreateBookingRequest): Promise<BookingServiceResult<BookingModel>> {
    if (!authService.isAuthenticated()) {
      return {
        success: false,
        error: {
          code: 'AUTH_REQUIRED',
          message: 'Vui lòng đăng nhập tài khoản khách hàng để đặt dịch vụ.',
          unauthorized: true,
          statusCode: 401,
        },
      };
    }

    const offlineErr = checkOffline();
    if (offlineErr) return { success: false, error: offlineErr };

    try {
      const res = await fetch('/api/bookings', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      });

      const json = (await res.json().catch(() => null)) as ApiResponse<BookingModel> | null;

      if (handleUnauthorized(res.status)) {
        return {
          success: false,
          error: {
            code: 'AUTH_REQUIRED',
            message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
            unauthorized: true,
            statusCode: 401,
          },
        };
      }

      if (res.ok && json?.success && json.data) {
        return { success: true, data: json.data };
      }

      return {
        success: false,
        error: {
          code: json?.error?.code || 'CREATE_BOOKING_FAILED',
          message: json?.error?.message || 'Không thể tạo đơn đặt lịch. Vui lòng thử lại.',
          details: Array.isArray(json?.error?.details)
            ? (json.error.details as Array<{ field: string; message: string }>)
            : undefined,
          statusCode: res.status,
        },
      };
    } catch {
      return {
        success: false,
        error: {
          code: 'NETWORK_ERROR',
          message: 'Lỗi kết nối máy chủ. Vui lòng kiểm tra mạng và thử lại.',
        },
      };
    }
  }
}

export const bookingService = new BookingService();
