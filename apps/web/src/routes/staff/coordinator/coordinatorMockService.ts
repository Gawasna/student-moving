import { JobStatus, StaffStatus } from '@student-moving/shared';
import {
  CoordinatorFilterState,
  CoordinatorJobModel,
  CoordinatorJobStatus,
  CreateIncidentRequest,
  DispatchOverviewMetrics,
  IncidentStatus,
  JobAssignmentRequest,
  OperationalIncident,
  StaffDutyStatus,
  StaffFilterState,
  StaffProfile,
  StaffWorkload,
} from './types';
import { initialIncidents, initialJobs, initialStaffProfiles } from './mockData';

/**
 * Service quản trị trạng thái in-memory cho Điều phối & Quản lý Nhân sự Coordinator
 */
export class CoordinatorMockService {
  private jobs: CoordinatorJobModel[] = [];
  private staff: StaffProfile[] = [];
  private incidents: OperationalIncident[] = [];

  constructor() {
    this.resetState();
  }

  /**
   * Khôi phục toàn bộ trạng thái in-memory về dữ liệu mẫu ban đầu
   */
  public resetState(): void {
    this.jobs = JSON.parse(JSON.stringify(initialJobs));
    this.staff = JSON.parse(JSON.stringify(initialStaffProfiles));
    this.incidents = JSON.parse(JSON.stringify(initialIncidents));
  }

  // ==========================================
  // 1. Quản lý Đơn hàng & Điều phối (Jobs)
  // ==========================================

  /**
   * Lấy danh sách đơn hàng theo tiêu chí lọc
   */
  public async getJobs(filter?: CoordinatorFilterState): Promise<CoordinatorJobModel[]> {
    let result = [...this.jobs];

    if (!filter) {
      return JSON.parse(JSON.stringify(result));
    }

    if (filter.search) {
      const q = filter.search.trim().toLowerCase();
      result = result.filter((job) => {
        const idMatch = job.id.toLowerCase().includes(q);
        const bookingIdMatch = job.bookingId.toLowerCase().includes(q);
        const pickupMatch = (job.booking?.pickupAddress || '').toLowerCase().includes(q);
        const dropoffMatch = (job.booking?.dropoffAddress || '').toLowerCase().includes(q);
        const customerNameMatch = (job.booking?.customer?.displayName || '').toLowerCase().includes(q);
        const customerPhoneMatch = (job.booking?.customer?.phone || '').includes(q);
        const staffNameMatch = (job.assignedStaff?.displayName || '').toLowerCase().includes(q);
        return (
          idMatch ||
          bookingIdMatch ||
          pickupMatch ||
          dropoffMatch ||
          customerNameMatch ||
          customerPhoneMatch ||
          staffNameMatch
        );
      });
    }

    if (filter.status && filter.status !== 'ALL') {
      result = result.filter((job) => job.status === filter.status);
    }

    if (filter.staffId) {
      result = result.filter((job) => job.assignedStaffId === filter.staffId);
    }

    if (filter.hasIncident !== undefined) {
      if (filter.hasIncident) {
        result = result.filter(
          (job) =>
            job.status === CoordinatorJobStatus.INCIDENT ||
            Boolean(job.incidents && job.incidents.some((i) => i.status !== IncidentStatus.RESOLVED))
        );
      } else {
        result = result.filter(
          (job) =>
            job.status !== CoordinatorJobStatus.INCIDENT &&
            (!job.incidents || job.incidents.every((i) => i.status === IncidentStatus.RESOLVED))
        );
      }
    }

    if (filter.hasSyncConflict !== undefined) {
      if (filter.hasSyncConflict) {
        result = result.filter(
          (job) =>
            Boolean(job.hasSyncConflict) ||
            (typeof job.serverVersion === 'number' && job.serverVersion !== job.version)
        );
      } else {
        result = result.filter(
          (job) =>
            !job.hasSyncConflict &&
            (typeof job.serverVersion !== 'number' || job.serverVersion === job.version)
        );
      }
    }

    if (filter.priority) {
      result = result.filter((job) => job.priority === filter.priority);
    }

    if (filter.area) {
      const area = filter.area.toLowerCase();
      result = result.filter(
        (job) =>
          (job.booking?.pickupAddress || '').toLowerCase().includes(area) ||
          (job.booking?.dropoffAddress || '').toLowerCase().includes(area)
      );
    }

    if (filter.dateFrom) {
      const from = new Date(filter.dateFrom).getTime();
      result = result.filter((job) => new Date(job.scheduledAt).getTime() >= from);
    }

    if (filter.dateTo) {
      const to = new Date(filter.dateTo).getTime();
      result = result.filter((job) => new Date(job.scheduledAt).getTime() <= to);
    }

    return JSON.parse(JSON.stringify(result));
  }

  /**
   * Lấy chi tiết đơn hàng theo ID
   */
  public async getJobById(id: string): Promise<CoordinatorJobModel | null> {
    const job = this.jobs.find((j) => j.id === id);
    return job ? JSON.parse(JSON.stringify(job)) : null;
  }

  /**
   * Phân công nhân sự cho một đơn hàng cụ thể
   */
  public async assignJob(request: JobAssignmentRequest): Promise<CoordinatorJobModel> {
    if (!request.jobId || !request.staffId) {
      throw new Error('Job ID and Staff ID are required for assignment');
    }

    const job = this.jobs.find((j) => j.id === request.jobId);
    if (!job) {
      throw new Error(`Job not found with ID: ${request.jobId}`);
    }

    if (job.status === JobStatus.COMPLETED || job.status === JobStatus.ABANDONED) {
      throw new Error(`Cannot assign job in terminal status: ${job.status}`);
    }

    const staff = this.staff.find((s) => s.id === request.staffId);
    if (!staff) {
      throw new Error(`Staff not found with ID: ${request.staffId}`);
    }

    // Kiểm tra tính khả dụng của nhân sự
    if (
      staff.dutyStatus === StaffDutyStatus.OFF_DUTY ||
      staff.dutyStatus === StaffDutyStatus.ON_LEAVE
    ) {
      throw new Error(
        `Staff is not available for assignment (current status: ${staff.dutyStatus})`
      );
    }

    if (staff.workload.activeJobs >= staff.workload.maxCapacity) {
      throw new Error(
        `Staff has reached maximum workload capacity (${staff.workload.activeJobs}/${staff.workload.maxCapacity})`
      );
    }

    // Nếu đơn đã gán cho nhân sự khác trước đó, giảm tải nhân sự cũ
    if (job.assignedStaffId && job.assignedStaffId !== staff.id) {
      const prevStaff = this.staff.find((s) => s.id === job.assignedStaffId);
      if (prevStaff) {
        prevStaff.activeJobIds = prevStaff.activeJobIds.filter((jid) => jid !== job.id);
        prevStaff.workload.activeJobs = Math.max(0, prevStaff.workload.activeJobs - 1);
        prevStaff.workload.utilizationRate = Math.round(
          (prevStaff.workload.activeJobs / prevStaff.workload.maxCapacity) * 100
        );
        if (
          prevStaff.dutyStatus === StaffDutyStatus.BUSY &&
          prevStaff.workload.activeJobs < prevStaff.workload.maxCapacity
        ) {
          prevStaff.dutyStatus = StaffDutyStatus.ON_DUTY;
        }
        prevStaff.updatedAt = new Date().toISOString();
      }
    }

    // Cập nhật tải và trạng thái của nhân sự mới
    if (!staff.activeJobIds.includes(job.id)) {
      staff.activeJobIds.push(job.id);
    }
    staff.workload.activeJobs += 1;
    staff.workload.utilizationRate = Math.min(
      100,
      Math.round((staff.workload.activeJobs / staff.workload.maxCapacity) * 100)
    );

    if (staff.workload.activeJobs >= staff.workload.maxCapacity) {
      staff.dutyStatus = StaffDutyStatus.BUSY;
    } else if (staff.dutyStatus === StaffDutyStatus.AVAILABLE) {
      staff.dutyStatus = StaffDutyStatus.ON_DUTY;
    }
    staff.updatedAt = new Date().toISOString();

    // Cập nhật trạng thái Job
    job.assignedStaffId = staff.id;
    job.assignedStaff = {
      id: staff.id,
      phone: staff.phone,
      displayName: staff.displayName,
      role: staff.role,
      status: StaffStatus.ACTIVE,
      createdAt: staff.createdAt,
      updatedAt: new Date().toISOString(),
    };
    job.status = CoordinatorJobStatus.ASSIGNED;
    if (request.scheduledAt) {
      job.scheduledAt = request.scheduledAt;
    }
    if (request.note) {
      job.notes = request.note;
    }
    job.version += 1;
    job.updatedAt = new Date().toISOString();

    return JSON.parse(JSON.stringify(job));
  }

  /**
   * Hủy phân công nhân sự khỏi đơn hàng (đưa đơn về PENDING)
   */
  public async unassignJob(jobId: string): Promise<CoordinatorJobModel> {
    const job = this.jobs.find((j) => j.id === jobId);
    if (!job) {
      throw new Error(`Job not found with ID: ${jobId}`);
    }

    if (job.assignedStaffId) {
      const staff = this.staff.find((s) => s.id === job.assignedStaffId);
      if (staff) {
        staff.activeJobIds = staff.activeJobIds.filter((jid) => jid !== jobId);
        staff.workload.activeJobs = Math.max(0, staff.workload.activeJobs - 1);
        staff.workload.utilizationRate = Math.round(
          (staff.workload.activeJobs / staff.workload.maxCapacity) * 100
        );

        if (staff.workload.activeJobs === 0 && staff.dutyStatus === StaffDutyStatus.ON_DUTY) {
          staff.dutyStatus = StaffDutyStatus.AVAILABLE;
        } else if (
          staff.dutyStatus === StaffDutyStatus.BUSY &&
          staff.workload.activeJobs < staff.workload.maxCapacity
        ) {
          staff.dutyStatus = StaffDutyStatus.ON_DUTY;
        }
        staff.updatedAt = new Date().toISOString();
      }
    }

    job.assignedStaffId = '';
    job.assignedStaff = undefined;
    job.status = CoordinatorJobStatus.PENDING;
    job.version += 1;
    job.updatedAt = new Date().toISOString();

    return JSON.parse(JSON.stringify(job));
  }

  // ==========================================
  // 2. Quản lý Đội ngũ Nhân sự (Staff)
  // ==========================================

  /**
   * Lấy danh sách nhân sự theo bộ lọc
   */
  public async getStaffList(filter?: StaffFilterState): Promise<StaffProfile[]> {
    let result = [...this.staff];

    if (!filter) {
      return JSON.parse(JSON.stringify(result));
    }

    if (filter.search) {
      const q = filter.search.trim().toLowerCase();
      result = result.filter(
        (s) =>
          s.displayName.toLowerCase().includes(q) ||
          s.phone.includes(q) ||
          (s.activeArea || '').toLowerCase().includes(q) ||
          (s.vehicleType || '').toLowerCase().includes(q)
      );
    }

    if (filter.dutyStatus && filter.dutyStatus !== 'ALL') {
      result = result.filter((s) => s.dutyStatus === filter.dutyStatus);
    }

    if (filter.skill) {
      result = result.filter((s) => s.skills.includes(filter.skill!));
    }

    if (filter.hasCapacity !== undefined) {
      if (filter.hasCapacity) {
        result = result.filter(
          (s) =>
            s.workload.activeJobs < s.workload.maxCapacity &&
            s.dutyStatus !== StaffDutyStatus.OFF_DUTY &&
            s.dutyStatus !== StaffDutyStatus.ON_LEAVE
        );
      } else {
        result = result.filter(
          (s) =>
            s.workload.activeJobs >= s.workload.maxCapacity ||
            s.dutyStatus === StaffDutyStatus.OFF_DUTY ||
            s.dutyStatus === StaffDutyStatus.ON_LEAVE
        );
      }
    }

    if (filter.area) {
      const area = filter.area.toLowerCase();
      result = result.filter((s) => (s.activeArea || '').toLowerCase().includes(area));
    }

    return JSON.parse(JSON.stringify(result));
  }

  /**
   * Lấy thông tin nhân sự theo ID
   */
  public async getStaffById(id: string): Promise<StaffProfile | null> {
    const staff = this.staff.find((s) => s.id === id);
    return staff ? JSON.parse(JSON.stringify(staff)) : null;
  }

  /**
   * Cập nhật trạng thái trực của nhân sự
   */
  public async updateStaffDutyStatus(
    staffId: string,
    status: StaffDutyStatus
  ): Promise<StaffProfile> {
    const staff = this.staff.find((s) => s.id === staffId);
    if (!staff) {
      throw new Error(`Staff not found with ID: ${staffId}`);
    }

    staff.dutyStatus = status;
    staff.updatedAt = new Date().toISOString();
    return JSON.parse(JSON.stringify(staff));
  }

  /**
   * Cập nhật chỉ số tải công việc của nhân sự
   */
  public async updateStaffWorkload(
    staffId: string,
    workloadUpdates: Partial<StaffWorkload>
  ): Promise<StaffProfile> {
    const staff = this.staff.find((s) => s.id === staffId);
    if (!staff) {
      throw new Error(`Staff not found with ID: ${staffId}`);
    }

    staff.workload = {
      ...staff.workload,
      ...workloadUpdates,
    };

    staff.workload.utilizationRate = Math.min(
      100,
      Math.round((staff.workload.activeJobs / staff.workload.maxCapacity) * 100)
    );

    staff.updatedAt = new Date().toISOString();
    return JSON.parse(JSON.stringify(staff));
  }

  // ==========================================
  // 3. Quản lý Sự cố Vận hành (Incidents)
  // ==========================================

  /**
   * Lấy danh sách sự cố vận hành
   */
  public async getIncidents(filter?: {
    jobId?: string;
    status?: IncidentStatus;
  }): Promise<OperationalIncident[]> {
    let result = [...this.incidents];

    if (filter?.jobId) {
      result = result.filter((inc) => inc.jobId === filter.jobId);
    }
    if (filter?.status) {
      result = result.filter((inc) => inc.status === filter.status);
    }

    return JSON.parse(JSON.stringify(result));
  }

  /**
   * Ghi nhận sự cố vận hành mới
   */
  public async reportIncident(request: CreateIncidentRequest): Promise<OperationalIncident> {
    const job = this.jobs.find((j) => j.id === request.jobId);
    if (!job) {
      throw new Error(`Job not found with ID: ${request.jobId}`);
    }

    const newIncident: OperationalIncident = {
      id: `inc-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      jobId: request.jobId,
      staffId: request.staffId || job.assignedStaffId,
      type: request.type,
      severity: request.severity,
      status: IncidentStatus.OPEN,
      description: request.description,
      reportedAt: new Date().toISOString(),
      reportedBy: request.reportedBy || 'Điều phối viên',
    };

    this.incidents.push(newIncident);

    // Cập nhật trạng thái job nếu chưa hoàn thành
    if (job.status !== CoordinatorJobStatus.COMPLETED) {
      job.status = CoordinatorJobStatus.INCIDENT;
      if (!job.incidents) {
        job.incidents = [];
      }
      job.incidents.push(newIncident);
      job.version += 1;
      job.updatedAt = new Date().toISOString();
    }

    // Tăng số lượng sự cố trong tải công việc của nhân sự
    if (newIncident.staffId) {
      const staff = this.staff.find((s) => s.id === newIncident.staffId);
      if (staff) {
        staff.workload.incidentCount += 1;
        staff.updatedAt = new Date().toISOString();
      }
    }

    return JSON.parse(JSON.stringify(newIncident));
  }

  /**
   * Giải quyết sự cố vận hành
   */
  public async resolveIncident(
    incidentId: string,
    resolution: string
  ): Promise<OperationalIncident> {
    const incident = this.incidents.find((i) => i.id === incidentId);
    if (!incident) {
      throw new Error(`Incident not found with ID: ${incidentId}`);
    }

    incident.status = IncidentStatus.RESOLVED;
    incident.resolution = resolution;
    incident.resolvedAt = new Date().toISOString();

    // Kiểm tra xem đơn hàng còn sự cố nào chưa giải quyết không
    const job = this.jobs.find((j) => j.id === incident.jobId);
    if (job) {
      if (job.incidents) {
        const targetInJob = job.incidents.find((i) => i.id === incidentId);
        if (targetInJob) {
          targetInJob.status = IncidentStatus.RESOLVED;
          targetInJob.resolution = resolution;
          targetInJob.resolvedAt = incident.resolvedAt;
        }
      }

      const hasActiveIncidents = this.incidents.some(
        (i) => i.jobId === job.id && i.status !== IncidentStatus.RESOLVED
      );

      // Nếu không còn sự cố đang mở, khôi phục trạng thái thích hợp cho job
      if (!hasActiveIncidents && job.status === CoordinatorJobStatus.INCIDENT) {
        job.status = job.pickupCheckinAt
          ? CoordinatorJobStatus.IN_PROGRESS
          : CoordinatorJobStatus.ASSIGNED;
        job.version += 1;
        job.updatedAt = new Date().toISOString();
      }
    }

    return JSON.parse(JSON.stringify(incident));
  }

  // ==========================================
  // 4. Chỉ số Thống kê Vận hành Thời gian thực (KPI Metrics)
  // ==========================================

  /**
   * Tính toán chỉ số tổng quan điều phối thời gian thực
   */
  public async getOverviewMetrics(): Promise<DispatchOverviewMetrics> {
    const totalJobs = this.jobs.length;

    const pendingAssignment = this.jobs.filter(
      (j) => j.status === CoordinatorJobStatus.PENDING || !j.assignedStaffId
    ).length;

    const assignedCount = this.jobs.filter(
      (j) => j.status === CoordinatorJobStatus.ASSIGNED
    ).length;

    const inProgressCount = this.jobs.filter(
      (j) =>
        j.status === CoordinatorJobStatus.IN_PROGRESS ||
        j.status === JobStatus.PICKUP_COMPLETED ||
        j.status === JobStatus.IN_TRANSIT ||
        j.status === JobStatus.DELIVERY_INSPECTION
    ).length;

    const incidentCount = this.jobs.filter(
      (j) =>
        j.status === CoordinatorJobStatus.INCIDENT ||
        Boolean(j.incidents && j.incidents.some((i) => i.status !== IncidentStatus.RESOLVED))
    ).length;

    const completedToday = this.jobs.filter(
      (j) => j.status === CoordinatorJobStatus.COMPLETED
    ).length;

    const totalStaff = this.staff.length;

    const availableStaffCount = this.staff.filter(
      (s) =>
        s.dutyStatus === StaffDutyStatus.AVAILABLE &&
        s.workload.activeJobs < s.workload.maxCapacity
    ).length;

    const onDutyStaffCount = this.staff.filter(
      (s) =>
        s.dutyStatus === StaffDutyStatus.ON_DUTY ||
        s.dutyStatus === StaffDutyStatus.BUSY
    ).length;

    const offDutyStaffCount = this.staff.filter(
      (s) =>
        s.dutyStatus === StaffDutyStatus.OFF_DUTY ||
        s.dutyStatus === StaffDutyStatus.ON_LEAVE
    ).length;

    const activeStaffCount = this.staff.filter((s) => s.workload.activeJobs > 0).length;

    return {
      totalJobs,
      pendingAssignment,
      assignedCount,
      inProgressCount,
      incidentCount,
      completedToday,
      totalStaff,
      availableStaffCount,
      onDutyStaffCount,
      offDutyStaffCount,
      activeStaffCount,
    };
  }
}

/**
 * Singleton instance của CoordinatorMockService dùng chung
 */
export const coordinatorMockService = new CoordinatorMockService();
