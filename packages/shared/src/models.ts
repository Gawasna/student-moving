import {
  BookingActorRole,
  BookingCompleteness,
  BookingStatus,
  CustomerConfirmationMethod,
  DelayStatus,
  DisputeCategory,
  DisputeStatus,
  EndpointPresence,
  EvidenceReviewStatus,
  EvidenceType,
  InspectionCheckpoint,
  ItemCondition,
  ItemReconciliationStatus,
  ItemSource,
  JobIncidentStatus,
  JobStatus,
  PriceAdjustmentStatus,
  PricingSource,
  StaffRole,
  StaffStatus,
  SyncStatus
} from './enums.js';
import type {
  AdjustmentReporter,
  EconomyBulkyItemInput,
  EconomyBulkyItemType,
  EconomyCostCategory,
  EconomyLocationAccess,
  EconomyQuoteBreakdown,
  EconomySettlementSummary,
  EconomyVehicleTier,
} from './economy/economy.types.js';

export interface CustomerModel {
  id: string;
  phone: string;
  displayName: string;
  createdAt: string;
  updatedAt: string;
}

export interface StaffModel {
  id: string;
  phone: string;
  displayName: string;
  role?: StaffRole;
  status: StaffStatus;
  mustChangePassword?: boolean;
  avatarKey?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EndpointContact {
  name: string;
  phone: string;
}

export interface BookingModel {
  id: string;
  customerId: string;
  pickupAddress: string;
  dropoffAddress: string;
  pickupLat?: number | null;
  pickupLng?: number | null;
  dropoffLat?: number | null;
  dropoffLng?: number | null;
  approachDistanceKm?: number | null;
  transitDistanceKm?: number | null;
  approachPolyline?: string | null;
  transitPolyline?: string | null;
  estimatedDurationMinutes?: number | null;
  estimatedPrice?: number | null;
  finalPrice?: number | null;
  pricingSource?: PricingSource;
  pricingNote?: string | null;
  estimatedVolume: number;
  preferredTime: string;
  contactPhone?: string | null;
  pickupPresence?: EndpointPresence;
  dropoffPresence?: EndpointPresence;
  pickupContact?: EndpointContact | null;
  dropoffContact?: EndpointContact | null;
  rideAlong?: boolean;
  customerNote?: string | null;
  packageId?: string | null;
  vehicleTier?: EconomyVehicleTier | null;
  completeness?: BookingCompleteness;
  laborHelperCount?: number;
  bulkyItems?: EconomyBulkyItemInput[] | null;
  pickupAccess?: Partial<EconomyLocationAccess> | null;
  dropoffAccess?: Partial<EconomyLocationAccess> | null;
  pricingVersion?: string | null;
  isPreliminaryQuote?: boolean;
  quoteBreakdown?: EconomyQuoteBreakdown | null;
  createdByRole?: BookingActorRole;
  createdByCoordinatorId?: string | null;
  assignedCoordinatorId?: string | null;
  assignedCoordinatorName?: string | null;
  lastEditedByRole?: BookingActorRole;
  lastEditedAt?: string | null;
  customerConfirmedAt?: string | null;
  coordinatorConfirmedAt?: string | null;
  status: BookingStatus;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
  customer?: CustomerModel;
}

export interface ItemInspectionModel {
  id: string;
  itemId: string;
  inspectedByStaffId?: string | null;
  checkpoint: InspectionCheckpoint;
  quantity: number;
  condition: ItemCondition;
  note: string | null;
  inspectedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ItemModel {
  id: string;
  jobId: string;
  createdByStaffId?: string | null;
  name: string;
  quantity: number;
  source?: ItemSource;
  reconciliationStatus?: ItemReconciliationStatus;
  declaredQuantity?: number | null;
  bulkyItemType?: EconomyBulkyItemType | string | null;
  weightKg?: number | null;
  createdAt: string;
  updatedAt: string;
  inspections?: ItemInspectionModel[];
}

export interface PriceAdjustmentModel {
  id: string;
  jobId: string;
  bookingId: string;
  sourceItemId?: string | null;
  category: EconomyCostCategory;
  amountVnd: number;
  reason: string;
  isAutoSuggested: boolean;
  reportedBy: AdjustmentReporter;
  createdByStaffId: string | null;
  status: PriceAdjustmentStatus;
  customerConfirmedAt: string | null;
  customerConfirmationMethod: CustomerConfirmationMethod | string | null;
  customerNote: string | null;
  resolvedByCoordinatorId: string | null;
  resolvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EvidenceModel {
  id: string;
  jobId: string;
  itemId: string | null;
  capturedByStaffId?: string | null;
  type: EvidenceType;
  storageKey: string;
  mimeType: string;
  fileSize: number;
  capturedAt: string;
  latitude: number | null;
  longitude: number | null;
  reviewStatus?: EvidenceReviewStatus;
  reviewNote?: string | null;
  reviewedByCoordinatorId?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export type CustomerEvidenceModel = Omit<
  EvidenceModel,
  'reviewStatus' | 'reviewNote' | 'reviewedByCoordinatorId' | 'reviewedAt'
>;

export interface SignatureModel {
  id: string;
  receiptId: string;
  signerName: string;
  storageKey: string;
  mimeType: string;
  signedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface CompletionReceiptModel {
  id: string;
  jobId: string;
  confirmedByName: string;
  confirmedAt: string;
  note: string | null;
  createdAt: string;
  updatedAt: string;
  signature?: SignatureModel | null;
}

export interface JobIncidentModel {
  id: string;
  jobId: string;
  reportedByStaffId: string;
  reportedByStaffName?: string;
  reason: string;
  note?: string | null;
  status: JobIncidentStatus;
  resolvedByCoordinatorId?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface JobDisputeModel {
  id: string;
  jobId: string;
  reportedByCustomerId: string;
  reportedByCustomerName?: string;
  stageAtReport: JobStatus;
  category: DisputeCategory;
  itemId?: string | null;
  itemName?: string | null;
  evidenceIds: string[];
  title: string;
  description: string;
  claimedAmount: number;
  approvedCompensationAmount?: number | null;
  status: DisputeStatus;
  resolutionNote?: string | null;
  resolvedByCoordinatorId?: string | null;
  resolvedByCoordinatorName?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface JobModel {
  id: string;
  bookingId: string;
  assignedStaffId: string;
  assignedStaffIds?: string[];
  scheduledAt: string;
  status: JobStatus;
  version: number;
  pickupCheckinAt: string | null;
  deliveryAt: string | null;
  estimatedDurationMinutes?: number | null;
  etaAt?: string | null;
  actualArrivalAt?: string | null;
  delayStatus?: DelayStatus;
  delayDetectedAt?: string | null;
  staffDelayReason?: string | null;
  estimatedDelayMinutes?: number | null;
  staffDelayReportedAt?: string | null;
  coordinatorNotifiedCustomerAt?: string | null;
  customerDelayReportedAt?: string | null;
  abandonedReason: string | null;
  createdAt: string;
  updatedAt: string;
  booking?: BookingModel;
  assignedStaff?: StaffModel;
  assignedStaffList?: StaffModel[];
  items?: ItemModel[];
  evidences?: EvidenceModel[];
  completionReceipt?: CompletionReceiptModel | null;
  priceAdjustments?: PriceAdjustmentModel[];
  settlement?: EconomySettlementSummary | null;
  activeIncident?: JobIncidentModel | null;
  disputes?: JobDisputeModel[];
}

export interface OfflineJobRecord extends JobModel {
  localSyncStatus: SyncStatus;
  localUpdatedAt: string;
}

export interface LocalEvidenceRecord extends EvidenceModel {
  isUploaded: boolean;
  localUri?: string;
  localFileKey?: string;
  localSyncStatus: SyncStatus;
}

export interface LocalCompletionReceiptRecord extends CompletionReceiptModel {
  localSyncStatus: SyncStatus;
}

export interface LocalSignatureRecord extends SignatureModel {
  isUploaded: boolean;
  localUri?: string;
  localFileKey?: string;
  localSyncStatus: SyncStatus;
}
