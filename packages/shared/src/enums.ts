export const StaffRole = {
  STAFF: 'STAFF',
  COORDINATOR: 'COORDINATOR',
} as const;
export type StaffRole = (typeof StaffRole)[keyof typeof StaffRole];

export const StaffStatus = {
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
} as const;
export type StaffStatus = (typeof StaffStatus)[keyof typeof StaffStatus];

export const StaffDutyStatus = {
  OFF_DUTY: 'OFF_DUTY',
  AVAILABLE: 'AVAILABLE',
  ON_DUTY: 'ON_DUTY',
  BUSY: 'BUSY',
  ON_LEAVE: 'ON_LEAVE',
} as const;
export type StaffDutyStatus = (typeof StaffDutyStatus)[keyof typeof StaffDutyStatus];

export const BookingStatus = {
  CREATED: 'CREATED',
  PENDING_CUSTOMER_CONFIRM: 'PENDING_CUSTOMER_CONFIRM',
  CONFIRMED: 'CONFIRMED',
  CANCELLED: 'CANCELLED',
  CONVERTED: 'CONVERTED',
} as const;
export type BookingStatus = (typeof BookingStatus)[keyof typeof BookingStatus];

export const BookingCompleteness = {
  INCOMPLETE: 'INCOMPLETE',
  COMPLETE: 'COMPLETE',
} as const;
export type BookingCompleteness = (typeof BookingCompleteness)[keyof typeof BookingCompleteness];

export const BookingActorRole = {
  CUSTOMER: 'CUSTOMER',
  COORDINATOR: 'COORDINATOR',
} as const;
export type BookingActorRole = (typeof BookingActorRole)[keyof typeof BookingActorRole];

export const JobStatus = {
  ASSIGNED: 'ASSIGNED',
  IN_PROGRESS: 'IN_PROGRESS',
  PICKUP_COMPLETED: 'PICKUP_COMPLETED',
  IN_TRANSIT: 'IN_TRANSIT',
  DELIVERY_INSPECTION: 'DELIVERY_INSPECTION',
  COMPLETED: 'COMPLETED',
  DISPUTED: 'DISPUTED',
  CLIENT_CONFIRMED: 'CLIENT_CONFIRMED',
  CLOSED: 'CLOSED',
  ABANDONED: 'ABANDONED',
} as const;
export type JobStatus = (typeof JobStatus)[keyof typeof JobStatus];

export const DisputeCategory = {
  DAMAGED_ITEM: 'DAMAGED_ITEM',
  MISSING_ITEM: 'MISSING_ITEM',
  PRICING_DISPUTE: 'PRICING_DISPUTE',
  SERVICE_QUALITY: 'SERVICE_QUALITY',
  OTHER: 'OTHER',
} as const;
export type DisputeCategory = (typeof DisputeCategory)[keyof typeof DisputeCategory];

export const DisputeStatus = {
  OPEN: 'OPEN',
  UNDER_REVIEW: 'UNDER_REVIEW',
  RESOLVED_COMPENSATED: 'RESOLVED_COMPENSATED',
  RESOLVED_NO_COMPENSATION: 'RESOLVED_NO_COMPENSATION',
  REJECTED: 'REJECTED',
} as const;
export type DisputeStatus = (typeof DisputeStatus)[keyof typeof DisputeStatus];

export const DelayStatus = {
  ON_TIME: 'ON_TIME',
  AT_RISK: 'AT_RISK',
  DELAYED: 'DELAYED',
} as const;
export type DelayStatus = (typeof DelayStatus)[keyof typeof DelayStatus];

export const JobIncidentStatus = {
  OPEN: 'OPEN',
  RESOLVED_REASSIGNED: 'RESOLVED_REASSIGNED',
  RESOLVED_ABANDONED: 'RESOLVED_ABANDONED',
} as const;
export type JobIncidentStatus = (typeof JobIncidentStatus)[keyof typeof JobIncidentStatus];

export const InspectionCheckpoint = {
  PICKUP: 'PICKUP',
  DELIVERY: 'DELIVERY',
} as const;
export type InspectionCheckpoint = (typeof InspectionCheckpoint)[keyof typeof InspectionCheckpoint];

export const ItemCondition = {
  GOOD: 'GOOD',
  MINOR_DAMAGE: 'MINOR_DAMAGE',
  DAMAGED: 'DAMAGED',
  UNKNOWN: 'UNKNOWN',
} as const;
export type ItemCondition = (typeof ItemCondition)[keyof typeof ItemCondition];

export const EvidenceType = {
  PICKUP: 'PICKUP',
  DELIVERY: 'DELIVERY',
  DAMAGE: 'DAMAGE',
  OTHER: 'OTHER',
} as const;
export type EvidenceType = (typeof EvidenceType)[keyof typeof EvidenceType];

export const EvidenceReviewStatus = {
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
  REJECTED: 'REJECTED',
} as const;
export type EvidenceReviewStatus =
  (typeof EvidenceReviewStatus)[keyof typeof EvidenceReviewStatus];

export const SyncStatus = {
  LOCAL: 'LOCAL',
  PENDING_SYNC: 'PENDING_SYNC',
  SYNCING: 'SYNCING',
  SYNCED: 'SYNCED',
  FAILED: 'FAILED',
  PENDING_RETRY: 'PENDING_RETRY',
  CONFLICT: 'CONFLICT',
} as const;
export type SyncStatus = (typeof SyncStatus)[keyof typeof SyncStatus];

export const PricingSource = {
  MAP_ESTIMATE: 'MAP_ESTIMATE',
  COORDINATOR_RECALCULATED: 'COORDINATOR_RECALCULATED',
  MANUAL_OVERRIDE: 'MANUAL_OVERRIDE',
  PENDING_MANUAL: 'PENDING_MANUAL',
} as const;
export type PricingSource = (typeof PricingSource)[keyof typeof PricingSource];

export const ChatRoomStatus = {
  OPEN: 'OPEN',
  ARCHIVED: 'ARCHIVED',
} as const;
export type ChatRoomStatus = (typeof ChatRoomStatus)[keyof typeof ChatRoomStatus];

export const CoordinatorAssignmentStatus = {
  PENDING_CLAIM: 'PENDING_CLAIM',
  ACTIVE: 'ACTIVE',
  RELEASED: 'RELEASED',
  COMPLETED: 'COMPLETED',
} as const;
export type CoordinatorAssignmentStatus =
  (typeof CoordinatorAssignmentStatus)[keyof typeof CoordinatorAssignmentStatus];

export const RoomMemberType = {
  CUSTOMER: 'CUSTOMER',
  COORDINATOR: 'COORDINATOR',
  STAFF: 'STAFF',
} as const;
export type RoomMemberType = (typeof RoomMemberType)[keyof typeof RoomMemberType];

export const RoomMembershipStatus = {
  ACTIVE: 'ACTIVE',
  LOCKED: 'LOCKED',
  REVOKED: 'REVOKED',
} as const;
export type RoomMembershipStatus =
  (typeof RoomMembershipStatus)[keyof typeof RoomMembershipStatus];

export const ChatSenderType = {
  CUSTOMER: 'CUSTOMER',
  COORDINATOR: 'COORDINATOR',
  STAFF: 'STAFF',
  SYSTEM: 'SYSTEM',
} as const;
export type ChatSenderType = (typeof ChatSenderType)[keyof typeof ChatSenderType];

export const ChatMessageType = {
  TEXT: 'TEXT',
  CONTEXT_CARD: 'CONTEXT_CARD',
  IMAGE: 'IMAGE',
  LOCATION: 'LOCATION',
  SYSTEM: 'SYSTEM',
} as const;
export type ChatMessageType = (typeof ChatMessageType)[keyof typeof ChatMessageType];

export const ChatRefType = {
  BOOKING: 'BOOKING',
  JOB: 'JOB',
} as const;
export type ChatRefType = (typeof ChatRefType)[keyof typeof ChatRefType];

export const NotificationRecipientType = {
  CUSTOMER: 'CUSTOMER',
  STAFF: 'STAFF',
} as const;
export type NotificationRecipientType =
  (typeof NotificationRecipientType)[keyof typeof NotificationRecipientType];

export const NotificationType = {
  NEW_MESSAGE: 'NEW_MESSAGE',
  ROOM_OFFER: 'ROOM_OFFER',
  ROOM_CLAIMED: 'ROOM_CLAIMED',
  JOB_AT_RISK: 'JOB_AT_RISK',
  JOB_DELAYED: 'JOB_DELAYED',
  JOB_DELAY_REPORTED: 'JOB_DELAY_REPORTED',
  JOB_INCIDENT_REPORTED: 'JOB_INCIDENT_REPORTED',
  JOB_DISPUTE_OPENED: 'JOB_DISPUTE_OPENED',
  JOB_DISPUTE_RESOLVED: 'JOB_DISPUTE_RESOLVED',
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

export const PushPlatform = {
  WEB_PUSH: 'WEB_PUSH',
  FCM_ANDROID: 'FCM_ANDROID',
} as const;
export type PushPlatform = (typeof PushPlatform)[keyof typeof PushPlatform];

export const ChatRoomType = {
  CUSTOMER_SUPPORT: 'CUSTOMER_SUPPORT',
  INTERNAL_DIRECT: 'INTERNAL_DIRECT',
} as const;
export type ChatRoomType = (typeof ChatRoomType)[keyof typeof ChatRoomType];

export const ItemSource = {
  BOOKING: 'BOOKING',
  STAFF_ADDED: 'STAFF_ADDED',
} as const;
export type ItemSource = (typeof ItemSource)[keyof typeof ItemSource];

export const ItemReconciliationStatus = {
  MATCHED: 'MATCHED',
  MISSING: 'MISSING',
  EXTRA: 'EXTRA',
  ADJUSTED: 'ADJUSTED',
} as const;
export type ItemReconciliationStatus =
  (typeof ItemReconciliationStatus)[keyof typeof ItemReconciliationStatus];

export const PriceAdjustmentStatus = {
  DRAFT: 'DRAFT',
  PENDING_CUSTOMER: 'PENDING_CUSTOMER',
  PENDING_COORDINATOR: 'PENDING_COORDINATOR',
  APPROVED: 'APPROVED',
  DISPUTED: 'DISPUTED',
  REJECTED: 'REJECTED',
} as const;
export type PriceAdjustmentStatus =
  (typeof PriceAdjustmentStatus)[keyof typeof PriceAdjustmentStatus];

export const CustomerConfirmationMethod = {
  CUSTOMER_APP: 'CUSTOMER_APP',
  STAFF_DEVICE_SIGN: 'STAFF_DEVICE_SIGN',
} as const;
export type CustomerConfirmationMethod =
  (typeof CustomerConfirmationMethod)[keyof typeof CustomerConfirmationMethod];

export const EndpointPresence = {
  CUSTOMER: 'CUSTOMER',
  REPRESENTATIVE: 'REPRESENTATIVE',
  UNATTENDED: 'UNATTENDED',
} as const;
export type EndpointPresence = (typeof EndpointPresence)[keyof typeof EndpointPresence];
