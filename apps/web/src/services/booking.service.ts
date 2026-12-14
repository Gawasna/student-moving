import {
  ApiResponse,
  AssignJobStaffRequest,
  AssignJobStaffResponse,
  BookingModel,
  CancelBookingResponse,
  CoordinatorNotifyDelayRequest,
  CoordinatorResolveAdjustmentRequest,
  CreateBookingRequest,
  CreateJobDisputeRequest,
  CreatePriceAdjustmentRequest,
  CustomerBookingDetailDto,
  CustomerReportDelayRequest,
  CustomerRespondAdjustmentRequest,
  DispatchBookingRequest,
  DispatchBookingResponse,
  FinalizeDisputedJobRequest,
  JobAdjustmentsResponse,
  JobDisputeModel,
  JobIncidentModel,
  JobModel,
  JobStatus,
  PriceAdjustmentModel,
  ResolveJobDisputeRequest,
  ReviewEvidenceRequest,
  ReviewEvidenceResponse,
  StaffCandidateDto,
  StaffModel,
  StaffConfirmAdjustmentOnDeviceRequest,
  StaffDelayExplanationRequest,
  SuggestedBulkyAdjustment,
  UpdateBookingDocumentRequest,
  UpdateJobEtaRequest,
  UpdateJobEtaResponse,
  UpdatePriceAdjustmentRequest,
} from '@student-moving/shared';
import { authService } from './auth.service';
import { authFetch } from './http';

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

function checkOffline(): BookingServiceError | null {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      code: 'OFFLINE',
      message: 'Bạn đang ngoại tuyến. Vui lòng kết nối Internet và thử lại.',
    };
  }
  return null;
}

const UNAUTHORIZED_RESULT = {
  success: false,
  error: {
    code: 'AUTH_REQUIRED',
    message: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    unauthorized: true,
    statusCode: 401,
  },
};

class BookingService {
  async listMyBookings(statusFilter?: string): Promise<BookingServiceResult<CustomerBookingDetailDto[]>> {
    const offlineErr = checkOffline();
    if (offlineErr) return { success: false, error: offlineErr };

    try {
      const url = statusFilter
        ? `/api/bookings?status=${encodeURIComponent(statusFilter)}`
        : '/api/bookings';
      const res = await authFetch(url, {
        actor: 'customer',
        init: {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
        },
      });

      const json = (await res.json().catch(() => null)) as ApiResponse<CustomerBookingDetailDto[]> | null;

      if (res.status === 401) {
        return UNAUTHORIZED_RESULT;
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
      const res = await authFetch(`/api/bookings/${encodeURIComponent(id)}`, {
        actor: 'customer',
        init: {
          method: 'GET',
          headers: { 'Content-Type': 'application/json' },
        },
      });

      const json = (await res.json().catch(() => null)) as ApiResponse<CustomerBookingDetailDto> | null;

      if (res.status === 401) {
        return UNAUTHORIZED_RESULT;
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
      const res = await authFetch(`/api/bookings/${encodeURIComponent(id)}/cancel`, {
        actor: 'customer',
        init: {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: reason.trim() }),
        },
      });

      const json = (await res.json().catch(() => null)) as ApiResponse<CancelBookingResponse> | null;

      if (res.status === 401) {
        return UNAUTHORIZED_RESULT;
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

  async createBooking(
    payload: CreateBookingRequest,
    actor: 'customer' | 'staff' = 'customer',
  ): Promise<BookingServiceResult<BookingModel>> {
    const isAuthed =
      actor === 'staff' ? authService.isStaffAuthenticated() : authService.isAuthenticated();
    if (!isAuthed) {
      return {
        success: false,
        error: {
          code: 'AUTH_REQUIRED',
          message:
            actor === 'staff'
              ? 'Vui lòng đăng nhập tài khoản điều phối viên.'
              : 'Vui lòng đăng nhập tài khoản khách hàng để đặt dịch vụ.',
          unauthorized: true,
          statusCode: 401,
        },
      };
    }

    return this.requestBookingMutation<BookingModel>(
      '/api/bookings',
      actor,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'CREATE_BOOKING_FAILED',
      'Không thể tạo đơn đặt lịch. Vui lòng thử lại.',
    );
  }

  async getBookingForActor(
    id: string,
    actor: 'customer' | 'staff' = 'customer',
  ): Promise<BookingServiceResult<CustomerBookingDetailDto>> {
    return this.requestBookingMutation<CustomerBookingDetailDto>(
      `/api/bookings/${encodeURIComponent(id)}`,
      actor,
      {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      },
      'FETCH_BOOKING_FAILED',
      'Không thể tải chi tiết tờ đơn.',
    );
  }

  async updateBookingDocument(
    id: string,
    payload: UpdateBookingDocumentRequest,
    actor: 'customer' | 'staff' = 'customer',
  ): Promise<BookingServiceResult<BookingModel>> {
    return this.requestBookingMutation<BookingModel>(
      `/api/bookings/${encodeURIComponent(id)}/document`,
      actor,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'UPDATE_BOOKING_DOCUMENT_FAILED',
      'Không thể cập nhật tờ đơn. Vui lòng thử lại.',
    );
  }

  async updateDropoffPresence(
    id: string,
    payload: {
      dropoffPresence: BookingModel['dropoffPresence'];
      dropoffContact?: BookingModel['dropoffContact'];
    },
  ): Promise<BookingServiceResult<BookingModel>> {
    return this.requestBookingMutation<BookingModel>(
      `/api/bookings/${encodeURIComponent(id)}/dropoff-presence`,
      'staff',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'UPDATE_DROPOFF_PRESENCE_FAILED',
      'Không thể cập nhật trạng thái hiện diện điểm giao.',
    );
  }

  async confirmBookingDocument(
    id: string,
    roomId?: string,
    actor: 'customer' | 'staff' = 'customer',
  ): Promise<BookingServiceResult<BookingModel>> {
    return this.requestBookingMutation<BookingModel>(
      `/api/bookings/${encodeURIComponent(id)}/confirm`,
      actor,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(roomId ? { roomId } : {}),
      },
      'CONFIRM_BOOKING_FAILED',
      'Không thể xác nhận chốt đơn lúc này.',
    );
  }

  async claimBooking(
    id: string,
    actor: 'customer' | 'staff' = 'staff',
  ): Promise<BookingServiceResult<BookingModel>> {
    return this.requestBookingMutation<BookingModel>(
      `/api/bookings/${encodeURIComponent(id)}/claim`,
      actor,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      },
      'CLAIM_BOOKING_FAILED',
      'Không thể nhận xử lý đơn lúc này.',
    );
  }

  async listStaffCandidates(): Promise<BookingServiceResult<StaffCandidateDto[]>> {
    return this.requestBookingMutation<StaffCandidateDto[]>(
      '/api/jobs/staff-candidates',
      'staff',
      {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' },
      },
      'FETCH_STAFF_CANDIDATES_FAILED',
      'Không thể tải danh sách nhân sự thực địa.',
    );
  }

  async dispatchBooking(
    bookingId: string,
    payload: DispatchBookingRequest,
  ): Promise<BookingServiceResult<DispatchBookingResponse>> {
    return this.requestBookingMutation<DispatchBookingResponse>(
      `/api/bookings/${encodeURIComponent(bookingId)}/dispatch`,
      'staff',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'DISPATCH_BOOKING_FAILED',
      'Không thể điều phối đơn hàng lúc này.',
    );
  }

  async getJobById(jobId: string): Promise<BookingServiceResult<JobModel>> {
    return this.requestBookingMutation<JobModel>(
      `/api/jobs/${encodeURIComponent(jobId)}`,
      'staff',
      { method: 'GET' },
      'FETCH_JOB_FAILED',
      'Không thể tải thông tin mới nhất của chuyến.',
    );
  }

  async updateJobStatus(
    jobId: string,
    payload: {
      status: JobStatus;
      expectedVersion?: number;
      abandonedReason?: string;
    },
  ): Promise<BookingServiceResult<{ status: JobStatus; version: number }>> {
    return this.requestBookingMutation<{ status: JobStatus; version: number }>(
      `/api/jobs/${encodeURIComponent(jobId)}/status`,
      'staff',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'UPDATE_JOB_STATUS_FAILED',
      'Không thể cập nhật trạng thái chuyến.',
    );
  }

  async reassignJobStaff(
    jobId: string,
    payload: AssignJobStaffRequest,
  ): Promise<BookingServiceResult<AssignJobStaffResponse>> {
    return this.requestBookingMutation<AssignJobStaffResponse>(
      `/api/jobs/${encodeURIComponent(jobId)}/assign`,
      'staff',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'ASSIGN_STAFF_FAILED',
      'Không thể cập nhật phân công nhân sự.',
    );
  }

  async reportCustomerDelay(
    bookingId: string,
    payload: CustomerReportDelayRequest = {},
  ): Promise<BookingServiceResult<{ reportedAt: string }>> {
    return this.requestBookingMutation<{ reportedAt: string }>(
      `/api/bookings/${encodeURIComponent(bookingId)}/report-delay`,
      'customer',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'REPORT_DELAY_FAILED',
      'Không thể gửi báo trễ lúc này.',
    );
  }

  async updateJobEta(
    jobId: string,
    payload: UpdateJobEtaRequest = {},
  ): Promise<BookingServiceResult<UpdateJobEtaResponse>> {
    return this.requestBookingMutation<UpdateJobEtaResponse>(
      `/api/jobs/${encodeURIComponent(jobId)}/eta`,
      'staff',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'UPDATE_ETA_FAILED',
      'Không thể cập nhật ETA lúc này.',
    );
  }

  async submitStaffDelayExplanation(
    jobId: string,
    payload: StaffDelayExplanationRequest,
  ): Promise<
    BookingServiceResult<{
      etaAt: string | null;
      staffDelayReason: string | null;
      estimatedDelayMinutes: number | null;
    }>
  > {
    return this.requestBookingMutation(
      `/api/jobs/${encodeURIComponent(jobId)}/delay-explanation`,
      'staff',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'SUBMIT_DELAY_EXPLANATION_FAILED',
      'Không thể gửi giải trình trễ lúc này.',
    );
  }

  async notifyCustomerAboutDelay(
    jobId: string,
    payload: CoordinatorNotifyDelayRequest,
  ): Promise<
    BookingServiceResult<{
      etaAt: string | null;
      coordinatorNotifiedCustomerAt: string | null;
    }>
  > {
    return this.requestBookingMutation(
      `/api/jobs/${encodeURIComponent(jobId)}/delay-notify-customer`,
      'staff',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'NOTIFY_CUSTOMER_DELAY_FAILED',
      'Không thể gửi thông báo trễ cho khách hàng lúc này.',
    );
  }

  async getJobAdjustments(jobId: string): Promise<BookingServiceResult<JobAdjustmentsResponse>> {
    return this.requestBookingMutation(
      `/api/jobs/${encodeURIComponent(jobId)}/adjustments`,
      'staff',
      { method: 'GET' },
      'FETCH_ADJUSTMENTS_FAILED',
      'Không thể tải danh sách điều chỉnh giá.',
    );
  }

  async suggestJobAdjustments(
    jobId: string,
  ): Promise<BookingServiceResult<SuggestedBulkyAdjustment[]>> {
    return this.requestBookingMutation(
      `/api/jobs/${encodeURIComponent(jobId)}/adjustments/suggest`,
      'staff',
      { method: 'POST' },
      'SUGGEST_ADJUSTMENTS_FAILED',
      'Không thể tính gợi ý chênh lệch đồ.',
    );
  }

  async createJobAdjustment(
    jobId: string,
    payload: CreatePriceAdjustmentRequest,
  ): Promise<BookingServiceResult<JobAdjustmentsResponse>> {
    return this.requestBookingMutation(
      `/api/jobs/${encodeURIComponent(jobId)}/adjustments`,
      'staff',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'CREATE_ADJUSTMENT_FAILED',
      'Không thể tạo khoản điều chỉnh giá.',
    );
  }

  async updateJobAdjustment(
    jobId: string,
    adjId: string,
    payload: UpdatePriceAdjustmentRequest,
  ): Promise<BookingServiceResult<JobAdjustmentsResponse>> {
    return this.requestBookingMutation(
      `/api/jobs/${encodeURIComponent(jobId)}/adjustments/${encodeURIComponent(adjId)}`,
      'staff',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'UPDATE_ADJUSTMENT_FAILED',
      'Không thể cập nhật khoản điều chỉnh giá.',
    );
  }

  async staffConfirmAdjustmentOnDevice(
    jobId: string,
    adjId: string,
    payload: StaffConfirmAdjustmentOnDeviceRequest,
  ): Promise<BookingServiceResult<JobAdjustmentsResponse>> {
    return this.requestBookingMutation(
      `/api/jobs/${encodeURIComponent(jobId)}/adjustments/${encodeURIComponent(adjId)}/staff-confirm`,
      'staff',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'STAFF_CONFIRM_ADJUSTMENT_FAILED',
      'Không thể ghi nhận xác nhận của khách tại chỗ.',
    );
  }

  async customerRespondAdjustment(
    bookingId: string,
    adjId: string,
    payload: CustomerRespondAdjustmentRequest,
  ): Promise<BookingServiceResult<PriceAdjustmentModel>> {
    return this.requestBookingMutation(
      `/api/bookings/${encodeURIComponent(bookingId)}/adjustments/${encodeURIComponent(adjId)}/respond`,
      'customer',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'RESPOND_ADJUSTMENT_FAILED',
      'Không thể gửi phản hồi điều chỉnh giá.',
    );
  }

  async coordinatorResolveAdjustment(
    jobId: string,
    adjId: string,
    payload: CoordinatorResolveAdjustmentRequest,
  ): Promise<BookingServiceResult<JobAdjustmentsResponse>> {
    return this.requestBookingMutation(
      `/api/jobs/${encodeURIComponent(jobId)}/adjustments/${encodeURIComponent(adjId)}/resolve`,
      'staff',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'RESOLVE_ADJUSTMENT_FAILED',
      'Không thể chốt khoản điều chỉnh giá.',
    );
  }

  async reviewJobEvidence(
    jobId: string,
    evidenceId: string,
    payload: ReviewEvidenceRequest,
  ): Promise<BookingServiceResult<ReviewEvidenceResponse>> {
    return this.requestBookingMutation(
      `/api/jobs/${encodeURIComponent(jobId)}/evidences/${encodeURIComponent(evidenceId)}/review`,
      'staff',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'REVIEW_EVIDENCE_FAILED',
      'Không thể cập nhật trạng thái đối soát ảnh.',
    );
  }

  async deleteJobEvidence(
    jobId: string,
    evidenceId: string,
  ): Promise<BookingServiceResult<{ deleted: boolean; evidenceId: string }>> {
    return this.requestBookingMutation(
      `/api/jobs/${encodeURIComponent(jobId)}/evidences/${encodeURIComponent(evidenceId)}`,
      'staff',
      {
        method: 'DELETE',
      },
      'DELETE_EVIDENCE_FAILED',
      'Không thể xóa ảnh bằng chứng.',
    );
  }

  private async requestBookingMutation<T>(
    url: string,
    actor: 'customer' | 'staff',
    init: RequestInit,
    fallbackCode: string,
    fallbackMessage: string,
  ): Promise<BookingServiceResult<T>> {
    const offlineErr = checkOffline();
    if (offlineErr) return { success: false, error: offlineErr };

    try {
      const res = await authFetch(url, { actor, init });
      const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;

      if (res.status === 401) {
        return UNAUTHORIZED_RESULT;
      }

      if (res.ok && json?.success && json.data) {
        return { success: true, data: json.data };
      }

      return {
        success: false,
        error: {
          code: json?.error?.code || fallbackCode,
          message: json?.error?.message || fallbackMessage,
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

  async reportJobIncident(
    jobId: string,
    payload: { reason: string; note?: string | null },
  ): Promise<BookingServiceResult<JobIncidentModel>> {
    return this.requestBookingMutation<JobIncidentModel>(
      `/api/jobs/${encodeURIComponent(jobId)}/incidents`,
      'staff',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'REPORT_INCIDENT_FAILED',
      'Không thể gửi báo cáo sự cố lúc này.',
    );
  }

  async listJobIncidents(
    jobId: string,
  ): Promise<BookingServiceResult<JobIncidentModel[]>> {
    return this.requestBookingMutation<JobIncidentModel[]>(
      `/api/jobs/${encodeURIComponent(jobId)}/incidents`,
      'staff',
      { method: 'GET' },
      'FETCH_INCIDENTS_FAILED',
      'Không thể tải lịch sử sự cố của chuyến.',
    );
  }

  async listStaffIncidents(): Promise<BookingServiceResult<JobIncidentModel[]>> {
    return this.requestBookingMutation<JobIncidentModel[]>(
      '/api/staff/incidents',
      'staff',
      { method: 'GET' },
      'FETCH_STAFF_INCIDENTS_FAILED',
      'Không thể tải danh sách sự cố.',
    );
  }

  async createStaffAccount(payload: {
    phone: string;
    displayName: string;
    initialPassword: string;
  }): Promise<BookingServiceResult<StaffModel>> {
    return this.requestBookingMutation<StaffModel>(
      '/api/staff',
      'staff',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'STAFF_CREATE_FAILED',
      'Không thể tạo tài khoản nhân viên mới.',
    );
  }

  async confirmJobCompletion(
    jobId: string,
  ): Promise<BookingServiceResult<{ status: JobStatus; version: number }>> {
    return this.requestBookingMutation<{ status: JobStatus; version: number }>(
      `/api/jobs/${encodeURIComponent(jobId)}/confirm-completion`,
      'customer',
      { method: 'POST' },
      'CONFIRM_COMPLETION_FAILED',
      'Không thể xác nhận nghiệm thu lúc này.',
    );
  }

  async listJobDisputes(
    jobId: string,
    actorRole: 'customer' | 'staff' = 'staff',
  ): Promise<BookingServiceResult<JobDisputeModel[]>> {
    return this.requestBookingMutation<JobDisputeModel[]>(
      `/api/jobs/${encodeURIComponent(jobId)}/disputes`,
      actorRole,
      { method: 'GET' },
      'FETCH_DISPUTES_FAILED',
      'Không thể tải danh sách khiếu nại.',
    );
  }

  async createJobDispute(
    jobId: string,
    payload: CreateJobDisputeRequest,
  ): Promise<BookingServiceResult<{ dispute: JobDisputeModel; jobStatus: JobStatus; version: number }>> {
    return this.requestBookingMutation<{ dispute: JobDisputeModel; jobStatus: JobStatus; version: number }>(
      `/api/jobs/${encodeURIComponent(jobId)}/disputes`,
      'customer',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'CREATE_DISPUTE_FAILED',
      'Không thể gửi khiếu nại lúc này.',
    );
  }

  async resolveJobDispute(
    jobId: string,
    disputeId: string,
    payload: ResolveJobDisputeRequest,
  ): Promise<BookingServiceResult<JobDisputeModel>> {
    return this.requestBookingMutation<JobDisputeModel>(
      `/api/jobs/${encodeURIComponent(jobId)}/disputes/${encodeURIComponent(disputeId)}/resolve`,
      'staff',
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'RESOLVE_DISPUTE_FAILED',
      'Không thể cập nhật xử lý khiếu nại.',
    );
  }

  async finalizeDisputedJob(
    jobId: string,
    payload: FinalizeDisputedJobRequest,
  ): Promise<BookingServiceResult<{ status: JobStatus; version: number }>> {
    return this.requestBookingMutation<{ status: JobStatus; version: number }>(
      `/api/jobs/${encodeURIComponent(jobId)}/disputes/finalize`,
      'staff',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      },
      'FINALIZE_DISPUTE_FAILED',
      'Không thể chốt đơn khiếu nại.',
    );
  }
}

export const bookingService = new BookingService();
