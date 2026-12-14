import { JobModel as SharedJobModel, JobStatus, StaffRole, SyncStatus } from '@student-moving/shared';

/**
 * Trạng thái trực vận hành của nhân sự thực địa
 */
export const StaffDutyStatus = {
  AVAILABLE: 'AVAILABLE', // Sẵn sàng nhận đơn mới
  ON_DUTY: 'ON_DUTY', // Đang trong ca trực / thực hiện công việc
  BUSY: 'BUSY', // Đang bận xử lý công việc cao điểm (tối đa công suất)
  OFF_DUTY: 'OFF_DUTY', // Ngoài ca trực / đã hết giờ làm việc
  ON_LEAVE: 'ON_LEAVE', // Nghỉ phép
} as const;
export type StaffDutyStatus = (typeof StaffDutyStatus)[keyof typeof StaffDutyStatus];

/**
 * Thẻ kỹ năng chuyên môn của nhân sự vận chuyển sinh viên
 */
export const StaffSkillTag = {
  HEAVY_LIFTING: 'HEAVY_LIFTING', // Bốc vác đồ nặng (tủ lạnh, máy giặt, đệm lớn, giá sách gỗ)
  FRAGILE_CARE: 'FRAGILE_CARE', // Đóng gói & bảo quản đồ dễ vỡ (màn hình máy tính, gương, đồ gốm sứ)
  DISASSEMBLY: 'DISASSEMBLY', // Tháo lắp giường tầng, tủ quần áo, bàn học sinh viên
  TRUCK_DRIVER: 'TRUCK_DRIVER', // Lái xe tải vận chuyển
  MOTORBIKE_EXPRESS: 'MOTORBIKE_EXPRESS', // Chở hàng xe máy / ba gác ngõ hẹp khu trọ sinh viên
  EXPEDITE: 'EXPEDITE', // Vận chuyển hỏa tốc / chuyển phòng gấp trong ngày
} as const;
export type StaffSkillTag = (typeof StaffSkillTag)[keyof typeof StaffSkillTag];

/**
 * Chỉ số tải công việc của nhân sự thực địa trong ngày
 */
export interface StaffWorkload {
  activeJobs: number; // Số đơn đang phụ trách đồng thời
  maxCapacity: number; // Ngưỡng năng lực tối đa cùng lúc (mặc định 2-3 đơn tuỳ ca)
  completedToday: number; // Số đơn đã hoàn thành thành công trong ngày
  incidentCount: number; // Số sự cố phát sinh liên quan trong ngày
  utilizationRate: number; // Tỷ lệ tải (%) = Math.round((activeJobs / maxCapacity) * 100)
}

/**
 * Hồ sơ chi tiết của nhân sự phục vụ phân công và điều phối
 */
export interface StaffProfile {
  id: string;
  displayName: string;
  phone: string;
  role: StaffRole;
  dutyStatus: StaffDutyStatus;
  isOnline?: boolean;
  skills: StaffSkillTag[];
  workload: StaffWorkload;
  rating?: number; // Điểm đánh giá chất lượng (1.0 - 5.0)
  vehicleType?: string; // Loại phương tiện ('Xe ba gác điện', 'Xe tải 1.25T', 'Xe máy', v.v.)
  activeArea?: string; // Khu vực hoạt động chính ('KTX Khu A', 'KTX Khu B', 'Quận 10', v.v.)
  activeJobIds: string[]; // Danh sách ID đơn hàng đang phụ trách
  createdAt: string;
  updatedAt: string;
}

/**
 * Mở rộng trạng thái đơn hàng trong phạm vi phân hệ Điều phối
 */
export const CoordinatorJobStatus = {
  ...JobStatus,
  PENDING: 'PENDING', // Đơn chờ phân công (chưa gán nhân sự)
  INCIDENT: 'INCIDENT', // Đơn đang phát sinh sự cố vận hành cần xử lý
} as const;
export type CoordinatorJobStatus =
  | JobStatus
  | 'PENDING'
  | 'INCIDENT';

/**
 * Mức độ nghiêm trọng của sự cố vận hành
 */
export const IncidentSeverity = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
  CRITICAL: 'CRITICAL',
} as const;
export type IncidentSeverity = (typeof IncidentSeverity)[keyof typeof IncidentSeverity];

/**
 * Trạng thái giải quyết sự cố
 */
export const IncidentStatus = {
  OPEN: 'OPEN',
  INVESTIGATING: 'INVESTIGATING',
  RESOLVED: 'RESOLVED',
} as const;
export type IncidentStatus = (typeof IncidentStatus)[keyof typeof IncidentStatus];

/**
 * Phân loại sự cố vận hành thực địa
 */
export const IncidentType = {
  DAMAGE: 'DAMAGE', // Hư hỏng đồ đạc của sinh viên
  DELAY: 'DELAY', // Trễ hẹn do kẹt xe hoặc thời tiết xấu
  VEHICLE_BREAKDOWN: 'VEHICLE_BREAKDOWN', // Hỏng hóc phương tiện vận chuyển
  CUSTOMER_ISSUE: 'CUSTOMER_ISSUE', // Khách hàng không liên lạc được hoặc thay đổi đột xuất
  ACCIDENT: 'ACCIDENT', // Va chạm giao thông trên đường vận chuyển
  OTHER: 'OTHER', // Các nguyên nhân khác
} as const;
export type IncidentType = (typeof IncidentType)[keyof typeof IncidentType];

/**
 * Bản ghi sự cố vận hành
 */
export interface OperationalIncident {
  id: string;
  jobId: string;
  staffId?: string;
  type: IncidentType;
  severity: IncidentSeverity;
  status: IncidentStatus;
  description: string;
  reportedAt: string;
  resolvedAt?: string | null;
  resolution?: string | null;
  reportedBy?: string;
}

/**
 * Mô hình Job cho giao diện và dịch vụ điều phối
 */
export interface CoordinatorJobModel extends Omit<SharedJobModel, 'status'> {
  status: CoordinatorJobStatus;
  incidents?: OperationalIncident[];
  notes?: string;
  priority?: 'NORMAL' | 'HIGH' | 'URGENT';
  localSyncStatus?: SyncStatus;
  hasSyncConflict?: boolean;
  serverVersion?: number;
  syncErrorMessage?: string;
}
export type JobModel = CoordinatorJobModel;

/**
 * Bộ lọc danh sách đơn cho điều phối viên
 */
export interface CoordinatorFilterState {
  search?: string;
  status?: string; // 'ALL' | CoordinatorJobStatus
  staffId?: string; // Lọc theo nhân sự được giao
  hasIncident?: boolean; // Chỉ lấy đơn có sự cố
  hasSyncConflict?: boolean; // Chỉ lấy đơn có xung đột/lỗi đồng bộ OCC
  priority?: 'NORMAL' | 'HIGH' | 'URGENT';
  area?: string; // Khu vực KTX / Quận
  dateFrom?: string; // ISO date string
  dateTo?: string; // ISO date string
}

/**
 * Bộ lọc danh sách nhân sự
 */
export interface StaffFilterState {
  search?: string;
  dutyStatus?: StaffDutyStatus | 'ALL';
  skill?: StaffSkillTag;
  hasCapacity?: boolean; // Chỉ lấy nhân sự còn nhận được việc (activeJobs < maxCapacity)
  area?: string;
}

/**
 * Tổng hợp chỉ số KPI điều phối thời gian thực
 */
export interface DispatchOverviewMetrics {
  totalJobs: number;
  pendingAssignment: number; // Số đơn chưa gán nhân sự (PENDING)
  assignedCount: number; // Số đơn đã gán (ASSIGNED)
  inProgressCount: number; // Số đơn đang triển khai (IN_PROGRESS, IN_TRANSIT, PICKUP_COMPLETED, DELIVERY_INSPECTION)
  incidentCount: number; // Số đơn đang có sự cố (INCIDENT hoặc sự cố OPEN/INVESTIGATING)
  completedToday: number; // Số đơn hoàn thành trong ngày
  totalStaff: number; // Tổng số nhân sự
  availableStaffCount: number; // Số nhân sự sẵn sàng nhận đơn (AVAILABLE và chưa đầy tải)
  onDutyStaffCount: number; // Số nhân sự trong ca trực (ON_DUTY hoặc BUSY)
  offDutyStaffCount: number; // Số nhân sự ngoài ca trực (OFF_DUTY hoặc ON_LEAVE)
  activeStaffCount: number; // Số nhân sự đang thực hiện đơn thực tế (activeJobs > 0)
}

/**
 * Yêu cầu phân công đơn hàng cho nhân sự
 */
export interface JobAssignmentRequest {
  jobId: string;
  staffId: string;
  staffIds?: string[];
  assignedBy?: string; // Tên hoặc ID điều phối viên thực hiện
  note?: string;
  scheduledAt?: string;
}

/**
 * Yêu cầu báo cáo sự cố mới
 */
export interface CreateIncidentRequest {
  jobId: string;
  staffId?: string;
  type: IncidentType;
  severity: IncidentSeverity;
  description: string;
  reportedBy?: string;
}
