import type {
  BookingStatus,
  ChatMessageType,
  ChatRefType,
  ChatRoomStatus,
  ChatSenderType,
  CoordinatorAssignmentStatus,
  JobStatus,
  RoomMemberType,
  RoomMembershipStatus,
} from './enums.js';

export interface ChatRoomDTO {
  id: string;
  customerId: string;
  customerName?: string;
  status: ChatRoomStatus;
  createdAt: string;
  updatedAt: string;
  activeAssignment?: CoordinatorAssignmentDTO | null;
  myMembership?: RoomMembershipDTO | null;
  peerLastReadAt?: string | null;
  unreadCount?: number;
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
