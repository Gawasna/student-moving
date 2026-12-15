import {
  BookingStatus,
  DelayStatus,
  DisputeCategory,
  DisputeStatus,
  EndpointPresence,
  EvidenceReviewStatus,
  EvidenceType,
  InspectionCheckpoint,
  ItemCondition,
  ItemReconciliationStatus,
  JobStatus,
  PriceAdjustmentStatus,
  PricingSource,
  StaffDutyStatus,
  StaffStatus
} from './enums.js';
import {
  GeoPoint,
  PricingConfig,
  RouteQuoteBreakdown,
} from './pricing.js';
import type {
  EconomyBulkyItemInput,
  EconomyCostCategory,
  EconomyLocationAccess,
  EconomySettlementSummary,
  EconomyVehicleTier,
} from './economy/economy.types.js';
import {
  BookingModel,
  EndpointContact,
  CompletionReceiptModel,
  CustomerModel,
  CustomerEvidenceModel,
  EvidenceModel,
  ItemInspectionModel,
  ItemModel,
  JobDisputeModel,
  JobModel,
  PriceAdjustmentModel,
  StaffModel
} from './models.js';
import {
  CustomerProfileDto,
  CustomerSignupDto,
  CustomerLoginDto,
  StaffLoginDto,
  StaffProfileDto
} from './auth.js';

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  meta?: {
    hasMore?: boolean;
    nextCursor?: string | null;
    [key: string]: unknown;
  };
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface HealthCheckResponse {
  status: 'ok' | 'degraded' | 'error';
  timestamp: string;
  uptime: number;
  application: 'healthy' | 'unhealthy';
  database: 'connected' | 'disconnected';
  storage: 'available' | 'unavailable';
  version: string;
  infrastructure?: {
    storageDriver?: string;
    storagePath?: string;
    storageEndpoint?: string;
  };
}

export interface AuthLoginRequest {
  phone: string;
  role?: 'customer' | 'staff' | 'coordinator';
  password?: string;
}

export interface AuthLoginResponse {
  token: string;
  refreshToken?: string;
  expiresAt?: string;
  user: CustomerModel | StaffModel;
  role: 'customer' | 'staff' | 'coordinator';
}

export interface AuthMeResponse {
  role: 'customer' | 'staff' | 'coordinator';
  user: CustomerModel | StaffModel;
}

export interface CustomerSignupRequest extends CustomerSignupDto {}

export interface CustomerSignupResponse {
  token: string;
  refreshToken?: string;
  expiresAt?: string;
  customer: CustomerProfileDto;
}

export interface CustomerLoginRequest extends CustomerLoginDto {}

export interface CustomerLoginResponse {
  token: string;
  refreshToken?: string;
  expiresAt?: string;
  customer: CustomerProfileDto;
}

export interface StaffLoginRequest extends StaffLoginDto {}

export interface StaffLoginResponse {
  token: string;
  refreshToken?: string;
  expiresAt?: string;
  role: 'staff' | 'coordinator';
  user: StaffProfileDto;
}

export interface AuthRefreshRequest {
  refreshToken: string;
}

export interface AuthRefreshResponse {
  token: string;
  refreshToken: string;
  expiresAt: string;
  role: 'customer' | 'staff' | 'coordinator';
}

export interface AuthLogoutRequest {
  refreshToken?: string;
  devicePushToken?: string;
}

export interface CreateBookingRequest {
  pickupAddress: string;
  dropoffAddress: string;
  pickupLat?: number | null;
  pickupLng?: number | null;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  estimatedVolume: number;
  preferredTime: string; // ISO 8601 string
  phone?: string;
  contactPhone?: string;
  pickupPresence?: EndpointPresence;
  dropoffPresence?: EndpointPresence;
  pickupContact?: EndpointContact | null;
  dropoffContact?: EndpointContact | null;
  rideAlong?: boolean;
  customerId?: string;
  customerNote?: string;
  packageId?: string;
  vehicleTier?: EconomyVehicleTier;
  laborHelperCount?: number;
  bulkyItems?: EconomyBulkyItemInput[];
  pickupAccess?: Partial<EconomyLocationAccess> | null;
  dropoffAccess?: Partial<EconomyLocationAccess> | null;
  serviceAreaConfirmed?: boolean;
  roomId?: string;
}

export interface UpdateBookingDocumentRequest {
  pickupAddress?: string;
  dropoffAddress?: string;
  pickupLat?: number | null;
  pickupLng?: number | null;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  estimatedVolume?: number;
  preferredTime?: string;
  contactPhone?: string | null;
  pickupPresence?: EndpointPresence;
  dropoffPresence?: EndpointPresence;
  pickupContact?: EndpointContact | null;
  dropoffContact?: EndpointContact | null;
  rideAlong?: boolean;
  customerNote?: string | null;
  packageId?: string | null;
  vehicleTier?: EconomyVehicleTier | null;
  laborHelperCount?: number;
  bulkyItems?: EconomyBulkyItemInput[] | null;
  pickupAccess?: Partial<EconomyLocationAccess> | null;
  dropoffAccess?: Partial<EconomyLocationAccess> | null;
  roomId?: string;
}

export interface ConfirmBookingRequest {
  roomId?: string;
}

export interface DispatchBookingRequest {
  staffId?: string;
  staffIds?: string[];
  scheduledAt?: string;
}

export interface AssignJobStaffRequest {
  staffId?: string;
  staffIds?: string[];
  expectedVersion?: number;
}

export interface AssignJobStaffResponse {
  assignedStaffId: string;
  assignedStaffIds: string[];
  version: number;
}

export interface DispatchBookingResponse {
  booking: BookingModel;
  job: JobModel;
}

export interface StaffCandidateDto {
  id: string;
  phone: string;
  displayName: string;
  status: StaffStatus;
  dutyStatus: StaffDutyStatus;
  activeJobCount: number;
  isOnline?: boolean;
}

export interface MapConfigResponse extends PricingConfig {
  maptilesKey?: string;
}

export interface GeocodeCandidate {
  displayName: string;
  latitude?: number;
  longitude?: number;
  placeId?: string;
}

export interface RoutePreviewRequest {
  pickup: GeoPoint;
  dropoff: GeoPoint;
}

export interface RoutePreviewResponse {
  quote: RouteQuoteBreakdown;
  estimatedDurationMinutes?: number;
  approachGeometry: [number, number][] | null; // [lat, lng] polyline
  transitGeometry: [number, number][]; // [lat, lng] polyline
  approachPolyline?: string | null;
  transitPolyline?: string | null;
}

export interface RouteAlternative {
  id: string;
  distanceKm: number;
  durationMinutes: number;
  summary?: string;
  geometry: [number, number][]; // [lat, lng] polyline
  encodedPolyline?: string | null;
}

export interface DirectionsRequest {
  origin: GeoPoint;
  destination: GeoPoint;
}

export interface DirectionsResponse {
  routes: RouteAlternative[];
  straightLineDistanceKm: number;
}

export type CoordinatorPricingMode = 'RECALCULATE' | 'MANUAL_OVERRIDE';

export interface UpdateBookingPricingRequest {
  mode: CoordinatorPricingMode;
  pickupLat?: number | null;
  pickupLng?: number | null;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  pickupAddress?: string;
  dropoffAddress?: string;
  finalPrice?: number;
  pricingNote?: string;
}

export interface CheckinJobRequest {
  pickupCheckinAt: string;
  latitude?: number;
  longitude?: number;
}

export interface CreateItemRequest {
  id?: string;
  name: string;
  quantity: number;
  weightKg?: number | null;
  bulkyItemType?: string | null;
}

export interface UpdateItemRequest {
  name?: string;
  quantity?: number;
  weightKg?: number | null;
  reconciliationStatus?: ItemReconciliationStatus;
  bulkyItemType?: string | null;
}

export interface CreatePriceAdjustmentRequest {
  category: EconomyCostCategory;
  amountVnd: number;
  reason: string;
  sourceItemId?: string | null;
  isAutoSuggested?: boolean;
  /** 'PENDING_CUSTOMER' (Nhánh 1 hoặc gửi khách) | 'PENDING_COORDINATOR' (khi cần Coor duyệt) | 'DRAFT' */
  targetStatus?: PriceAdjustmentStatus;
}

export interface UpdatePriceAdjustmentRequest {
  category?: EconomyCostCategory;
  amountVnd?: number;
  reason?: string;
  status?: PriceAdjustmentStatus;
}

export interface CustomerRespondAdjustmentRequest {
  action: 'CONFIRM' | 'DISPUTE';
  note?: string;
}

export interface StaffConfirmAdjustmentOnDeviceRequest {
  signerName?: string;
  note?: string;
}

export interface CoordinatorResolveAdjustmentRequest {
  action: 'APPROVE' | 'REJECT';
  amountVnd?: number;
  reason?: string;
}

export interface JobAdjustmentsResponse {
  adjustments: PriceAdjustmentModel[];
  settlement: EconomySettlementSummary | null;
}

export interface InspectItemRequest {
  checkpoint: InspectionCheckpoint;
  quantity: number;
  condition: ItemCondition;
  note?: string;
  inspectedAt: string;
  expectedUpdatedAt?: string | null;
  forceOverwrite?: boolean;
}

export interface AttachEvidenceRequest {
  id?: string;
  itemId?: string | null;
  type: EvidenceType;
  storageKey: string;
  mimeType: string;
  fileSize: number;
  capturedAt: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface ReviewEvidenceRequest {
  status: Extract<EvidenceReviewStatus, 'VERIFIED' | 'REJECTED'>;
  reviewNote?: string;
}

export interface ReviewEvidenceResponse {
  evidence: EvidenceModel;
}

export interface FileUploadResponse {
  storageKey: string;
  mimeType: string;
  fileSize: number;
}

export interface StaffAvatarUpdateResponse {
  avatarKey: string | null;
  mimeType: 'image/webp' | null;
  fileSize: number | null;
}

export interface CompleteJobRequest {
  confirmedByName: string;
  signerName?: string;
  confirmedAt: string;
  note?: string;
  signatureStorageKey?: string;
  signatureBase64?: string;
  expectedVersion?: number;
}

export interface CompleteJobResponse {
  job: JobModel;
  completionReceipt: CompletionReceiptModel;
}

export type CustomerBookingTrackingPhase =
  | 'CREATED'
  | 'PENDING_CUSTOMER_CONFIRM'
  | 'CONFIRMED'
  | 'IN_PROGRESS'
  | 'IN_TRANSIT'
  | 'COMPLETED'
  | 'CANCELLED';

export interface CustomerBookingTrackingReceiptDto {
  confirmedByName: string;
  confirmedAt: string;
  note: string | null;
  signerName: string | null;
  signedAt: string | null;
  signatureImageKey?: string | null;
}

export interface CustomerBookingTrackingDto {
  phase: CustomerBookingTrackingPhase;
  phaseLabel: string;
  jobId?: string | null;
  jobStatus: JobStatus | null;
  scheduledAt: string | null;
  pickupCheckinAt: string | null;
  deliveryAt: string | null;
  estimatedDurationMinutes?: number | null;
  etaAt?: string | null;
  actualArrivalAt?: string | null;
  delayStatus?: DelayStatus | null;
  staffDelayReason?: string | null;
  estimatedDelayMinutes?: number | null;
  coordinatorNotifiedCustomerAt?: string | null;
  customerDelayReportedAt?: string | null;
  assignedStaff: {
    displayName: string;
    phone: string;
  } | null;
  assignedStaffList?: Array<{
    id: string;
    displayName: string;
    phone: string;
  }>;
  completionReceipt: CustomerBookingTrackingReceiptDto | null;
}

export interface CustomerBookingChecklistStaffDto {
  id: string;
  displayName: string;
}

export interface CustomerBookingChecklistDto {
  items: ItemModel[];
  evidences: CustomerEvidenceModel[];
  assignedStaffList: CustomerBookingChecklistStaffDto[];
}

export interface CustomerBookingDetailDto extends BookingModel {
  tracking: CustomerBookingTrackingDto;
  checklist?: CustomerBookingChecklistDto | null;
  adjustments?: PriceAdjustmentModel[];
  settlement?: EconomySettlementSummary | null;
  disputes?: JobDisputeModel[];
}

export interface CancelBookingRequest {
  reason?: string;
  cancellationReason?: string;
}

export interface CancelBookingResponse {
  id: string;
  status: BookingStatus;
  cancellationReason: string | null;
  cancelledAt: string | null;
  updatedAt: string;
}

export type CustomerBookingsListResponse = CustomerBookingDetailDto[];
export type CustomerBookingDetailResponse = CustomerBookingDetailDto;

export interface StaffAttendanceLogDTO {
  id: string;
  staffId: string;
  dutyStatus: StaffDutyStatus;
  action: string;
  latitude: number | null;
  longitude: number | null;
  note: string | null;
  createdAt: string;
}

export interface StaffAttendanceSummaryDTO {
  staffId: string;
  dutyStatus: StaffDutyStatus;
  lastCheckinAt: string | null;
  lastCheckoutAt: string | null;
  logs: StaffAttendanceLogDTO[];
}

export interface UpdateStaffDutyStatusRequest {
  dutyStatus: StaffDutyStatus;
  action?: string;
  latitude?: number | null;
  longitude?: number | null;
  note?: string;
}

export interface StaffDutyUpdatedEvent {
  staffId: string;
  displayName: string;
  dutyStatus: StaffDutyStatus;
  lastCheckinAt: string | null;
  lastCheckoutAt: string | null;
  updatedAt: string;
}

export interface UpdateJobEtaRequest {
  latitude?: number;
  longitude?: number;
}

export interface UpdateJobEtaResponse {
  jobId: string;
  etaAt: string | null;
  estimatedDurationMinutes: number | null;
  source: 'GPS' | 'INTERPOLATED';
}

export interface StaffDelayExplanationRequest {
  reason: string;
  estimatedDelayMinutes: number;
}

export interface CoordinatorNotifyDelayRequest {
  message?: string;
  estimatedDelayMinutes?: number;
  etaAt?: string;
}

export interface CustomerReportDelayRequest {
  note?: string;
}

export interface CreateJobDisputeRequest {
  category: DisputeCategory;
  title: string;
  description: string;
  itemId?: string | null;
  evidenceIds?: string[];
  claimedAmount?: number;
}

export interface ResolveJobDisputeRequest {
  status: Extract<
    DisputeStatus,
    'UNDER_REVIEW' | 'RESOLVED_COMPENSATED' | 'RESOLVED_NO_COMPENSATION' | 'REJECTED'
  >;
  approvedCompensationAmount?: number | null;
  resolutionNote?: string;
}

export interface FinalizeDisputedJobRequest {
  targetStatus: Extract<JobStatus, 'CLIENT_CONFIRMED' | 'CLOSED' | 'IN_PROGRESS'>;
  note?: string;
}
