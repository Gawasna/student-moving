import type {
  BookingCompleteness,
  BookingStatus,
  ChatMessageType,
  ChatRefType,
  ChatRoomStatus,
  ChatRoomType,
  ChatSenderType,
  CoordinatorAssignmentStatus,
  JobStatus,
  RoomMemberType,
  RoomMembershipStatus,
  StaffRole,
} from './enums.js';

export interface ChatRoomDTO {
  id: string;
  roomType: ChatRoomType;
  customerId: string | null;
  customerName?: string;
  customerPhone?: string | null;
  peerStaffId?: string | null;
  peerName?: string | null;
  peerRole?: StaffRole | null;
  peerAvatarKey?: string | null;
  status: ChatRoomStatus;
  createdAt: string;
  updatedAt: string;
  activeAssignment?: CoordinatorAssignmentDTO | null;
  myMembership?: RoomMembershipDTO | null;
  peerLastReadAt?: string | null;
  unreadCount?: number;
  lastMessagePreview?: string | null;
  lastMessageAt?: string | null;
}

export interface CoordinatorAssignmentDTO {
  id: string;
  roomId: string;
  coordinatorId: string | null;
  coordinatorName?: string | null;
  status: CoordinatorAssignmentStatus;
  priorityScore: number;
  claimedAt: string | null;
  releasedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChatAssignmentUpdatedEvent {
  roomId: string;
  activeAssignment: CoordinatorAssignmentDTO | null;
  waitingReason?: 'NO_COORDINATOR_ONLINE' | null;
}

export interface RoomMembershipDTO {
  id: string;
  roomId: string;
  memberType: RoomMemberType;
  memberId: string;
  jobId: string | null;
  status: RoomMembershipStatus;
  accessFromAt: string;
  accessFromMessageId: string | null;
  lastReadAt?: string | null;
  lastReadMessageId?: string | null;
  revokedAt: string | null;
}

export interface ChatContextCardSnapshot {
  refType: ChatRefType;
  refId: string;
  status: BookingStatus | JobStatus;
  completeness?: BookingCompleteness;
  pickupAddress?: string;
  dropoffAddress?: string;
  scheduledOrPreferredAt?: string;
  estimatedPrice?: number | null;
  finalPrice?: number | null;
}

export interface ChatMessageDTO {
  id: string;
  roomId: string;
  senderType: ChatSenderType;
  senderId: string | null;
  senderName?: string | null;
  messageType: ChatMessageType;
  content: string;
  refType: ChatRefType | null;
  refId: string | null;
  attachmentKey?: string | null;
  thumbnailKey?: string | null;
  attachmentMime?: string | null;
  attachmentSize?: number | null;
  attachmentWidth?: number | null;
  attachmentHeight?: number | null;
  attachmentPurgedAt?: string | null;
  contextSnapshot?: ChatContextCardSnapshot | null;
  createdAt: string;
}

export interface SendChatMessageRequest {
  messageType?: ChatMessageType;
  content: string;
  refType?: ChatRefType | null;
  refId?: string | null;
  attachmentKey?: string | null;
  thumbnailKey?: string | null;
  attachmentMime?: string | null;
  attachmentSize?: number | null;
  attachmentWidth?: number | null;
  attachmentHeight?: number | null;
}

export interface ChatAttachmentUploadResponse {
  storageKey: string;
  thumbnailKey: string;
  mimeType: string;
  fileSize: number;
  thumbnailSize: number;
  width: number;
  height: number;
}

export interface ChatMessagePageDTO {
  items: ChatMessageDTO[];
  hasMore: boolean;
  nextCursor: string | null;
}

export interface CoordinatorQueueItemDTO {
  assignmentId: string;
  roomId: string;
  customerId: string;
  customerName: string;
  priorityScore: number;
  lastMessagePreview: string | null;
  lastMessageAt: string | null;
  createdAt: string;
}

export interface ChatReadReceiptEvent {
  roomId: string;
  readerType: ChatSenderType;
  readerId: string;
  lastReadAt: string;
  lastReadMessageId: string | null;
}

export type InboxActorType = 'CUSTOMER' | 'STAFF' | 'COORDINATOR';

export type InboxWorkPriorityTier = 1 | 2 | 3 | 4 | 5;

export interface CoordinatorInboxContactDTO {
  contactKey: string;
  roomId: string | null;
  roomType: ChatRoomType;
  actorType: InboxActorType;
  actorId: string;
  displayName: string;
  phone: string | null;
  avatarKey?: string | null;
  isOnline: boolean;
  assignmentStatus: CoordinatorAssignmentStatus | null;
  activeJobId: string | null;
  activeJobStatus: JobStatus | null;
  activeBookingId: string | null;
  activeBookingStatus: BookingStatus | null;
  activeRoomCount: number | null;
  workStatusLabel: string;
  workPriorityTier: InboxWorkPriorityTier;
  lastMessagePreview: string | null;
  lastMessageAt: string | null;
  unreadCount: number;
  room: ChatRoomDTO | null;
}

export interface CreateDirectRoomRequest {
  targetStaffId: string;
}
