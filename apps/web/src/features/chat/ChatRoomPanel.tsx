import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Alert, Dropdown, Empty, Input, Spin, Tag, Typography, message } from 'antd';
import type { InputRef, MenuProps } from 'antd';
import {
  AlertCircle,
  Camera,
  Check,
  CheckCheck,
  Clock,
  FileText,
  ImagePlus,
  Lock,
  MapPin,
  MessageCircle,
  Paperclip,
  RefreshCw,
  Send,
  WifiOff,
  X,
} from 'lucide-react';
import {
  ChatMessageType,
  ChatSenderType,
  CoordinatorAssignmentStatus,
  type ChatAssignmentUpdatedEvent,
  type ChatMessageDTO,
  type ChatReadReceiptEvent,
  type ChatRoomDTO,
  type CoordinatorAssignmentDTO,
} from '@student-moving/shared';
import { Button } from '@/design-system';
import { chatService, connectRealtimeSocket } from './chat.service';
import { AuthorizedChatImage } from './AuthorizedChatImage';
import { BookingJobContextCard } from './BookingJobContextCard';
import { BookingDocumentSheet } from '../booking-document/BookingDocumentSheet';
import { ChatImageViewerModal, type ViewerImageItem } from './ChatImageViewerModal';
import { preprocessChatImageClient } from './imagePreprocess';
import { MentionCardPicker, type MentionableItem } from './MentionCardPicker';

const { Text } = Typography;

const MAX_CHAT_IMAGES = 4;

interface SelectedImageItem {
  id: string;
  file: File;
  previewUrl: string;
}

interface PendingLocalMessage {
  tempId: string;
  content: string;
  mention?: MentionableItem | null;
  imageFile?: File | null;
  messageType?: ChatMessageType;
  createdAt: string;
  status: 'sending' | 'failed';
  error?: string;
}

const ROOM_INFO_TTL_MS = 24 * 60 * 60 * 1000;
const MESSAGE_CLUSTER_WINDOW_MS = 3 * 60 * 1000;

function getDraftStorageKey(userId: string, roomId: string): string {
  return `chat.draft.${userId}.${roomId}`;
}

function readStoredDraft(userId: string, roomId: string): string {
  if (typeof window === 'undefined') return '';
  try {
    return window.localStorage.getItem(getDraftStorageKey(userId, roomId)) ?? '';
  } catch {
    return '';
  }
}

function writeStoredDraft(userId: string, roomId: string, value: string): void {
  if (typeof window === 'undefined') return;
  try {
    const key = getDraftStorageKey(userId, roomId);
    if (!value) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, value);
    }
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

function getRoomInfoStorageKey(roomId: string): string {
  return `chat_room_info_dismissed_${roomId}`;
}

function isRoomInfoDismissed(roomId: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(getRoomInfoStorageKey(roomId));
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { dismissedAt?: number };
    if (typeof parsed.dismissedAt !== 'number') return false;
    if (Date.now() - parsed.dismissedAt < ROOM_INFO_TTL_MS) {
      return true;
    }
    window.localStorage.removeItem(getRoomInfoStorageKey(roomId));
    return false;
  } catch {
    return false;
  }
}

function persistRoomInfoDismissed(roomId: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      getRoomInfoStorageKey(roomId),
      JSON.stringify({ dismissedAt: Date.now() })
    );
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

interface MessageCluster {
  key: string;
  senderId: string | null;
  senderType: ChatSenderType;
  senderName: string | null;
  isMine: boolean;
  startTimeMs: number;
  latestTimeIso: string;
  items: ChatMessageDTO[];
}

function groupMessagesIntoClusters(
  messages: ChatMessageDTO[],
  currentUserId: string,
  currentSenderType: ChatSenderType
): MessageCluster[] {
  const clusters: MessageCluster[] = [];
  for (const msg of messages) {
    const msgTimeMs = new Date(msg.createdAt).getTime();
    const isMine = msg.senderId === currentUserId && msg.senderType === currentSenderType;
    const lastCluster = clusters[clusters.length - 1];
    const canJoinLast =
      lastCluster &&
      lastCluster.senderId === msg.senderId &&
      lastCluster.senderType === msg.senderType &&
      msgTimeMs - lastCluster.startTimeMs <= MESSAGE_CLUSTER_WINDOW_MS;

    if (canJoinLast) {
      lastCluster.items.push(msg);
      lastCluster.latestTimeIso = msg.createdAt;
    } else {
      clusters.push({
        key: msg.id,
        senderId: msg.senderId,
        senderType: msg.senderType,
        senderName: msg.senderName ?? null,
        isMine,
        startTimeMs: msgTimeMs,
        latestTimeIso: msg.createdAt,
        items: [msg],
      });
    }
  }
  return clusters;
}

interface ChatRoomPanelProps {
  token: string;
  room: ChatRoomDTO;
  currentUserId: string;
  currentSenderType: ChatSenderType;
  isOffline?: boolean;
  isPeerOnline?: boolean;
  mentionableItems?: MentionableItem[];
  hideRoomInfo?: boolean;
  onReleaseRoom?: () => void;
}

export const ChatRoomPanel: React.FC<ChatRoomPanelProps> = ({
  token,
  room,
  currentUserId,
  currentSenderType,
  isOffline = false,
  isPeerOnline = false,
  mentionableItems = [],
  hideRoomInfo = false,
  onReleaseRoom,
}) => {
  const [messages, setMessages] = useState<ChatMessageDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);
  const [draft, setDraft] = useState(() => readStoredDraft(currentUserId, room.id));
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setDraft(readStoredDraft(currentUserId, room.id));
  }, [currentUserId, room.id]);

  const handleDraftChange = (value: string) => {
    setDraft(value);
    writeStoredDraft(currentUserId, room.id, value);
  };
  const [pendingLocal, setPendingLocal] = useState<PendingLocalMessage[]>([]);
  const [selectedMention, setSelectedMention] = useState<MentionableItem | null>(null);
  const [selectedImages, setSelectedImages] = useState<SelectedImageItem[]>([]);
  const [selectedLocationText, setSelectedLocationText] = useState<string | null>(null);
  const [embedMenuOpen, setEmbedMenuOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [bookingDocSheet, setBookingDocSheet] = useState<{
    open: boolean;
    bookingId?: string | null;
  }>({ open: false, bookingId: null });
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [showRoomInfo, setShowRoomInfo] = useState(() => !isRoomInfoDismissed(room.id));
  const [activeAssignment, setActiveAssignment] = useState<CoordinatorAssignmentDTO | null>(
    room.activeAssignment ?? null
  );
  const [waitingReason, setWaitingReason] = useState<'NO_COORDINATOR_ONLINE' | null>(null);
  const [peerLastReadAt, setPeerLastReadAt] = useState<string | null>(room.peerLastReadAt ?? null);
  const [hasMoreOlder, setHasMoreOlder] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const initialScrollDoneRef = useRef(false);
  const wasNearBottomRef = useRef(true);
  const justSentRef = useRef(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const messageInputRef = useRef<InputRef | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const selectedImagesRef = useRef<SelectedImageItem[]>([]);
  selectedImagesRef.current = selectedImages;

  useEffect(() => {
    setShowRoomInfo(!isRoomInfoDismissed(room.id));
    initialScrollDoneRef.current = false;
    wasNearBottomRef.current = true;
    justSentRef.current = false;
    setHasMoreOlder(false);
    setNextCursor(null);
  }, [room.id]);

  useEffect(() => {
    return () => {
      for (const item of selectedImagesRef.current) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

  useEffect(() => {
    setPeerLastReadAt(room.peerLastReadAt ?? null);
  }, [room.id, room.peerLastReadAt]);

  useEffect(() => {
    setActiveAssignment(room.activeAssignment ?? null);
    setWaitingReason(null);
  }, [room.id, room.activeAssignment]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setAccessDeniedMessage(null);

    chatService
      .listMessagesPage(token, room.id, 50)
      .then((page) => {
        if (!active) return;
        setMessages(page.items);
        setHasMoreOlder(page.hasMore);
        setNextCursor(page.nextCursor);
        if (page.items.some((m) => m.senderId !== currentUserId || m.senderType !== currentSenderType)) {
          void chatService.markRoomAsRead(token, room.id).catch(() => {});
        }
      })
      .catch((err: Error) => {
        if (!active) return;
        setAccessDeniedMessage(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const socket = connectRealtimeSocket(token);
    if (socket.connected) {
      socket.emit('chat:join', room.id);
    }

    const handleConnect = () => {
      socket.emit('chat:join', room.id);
      void chatService
        .listMessagesPage(token, room.id, 50)
        .then((page) => {
          if (!active) return;
          setMessages((prev) => {
            if (prev.length === 0) return page.items;
            const byId = new Map(prev.map((m) => [m.id, m]));
            for (const m of page.items) {
              byId.set(m.id, m);
            }
            return Array.from(byId.values()).sort(
              (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
            );
          });
          if (page.items.some((m) => m.senderId !== currentUserId || m.senderType !== currentSenderType)) {
            void chatService.markRoomAsRead(token, room.id).catch(() => {});
          }
        })
        .catch(() => {});
    };

    const handleNewMessage = (msg: ChatMessageDTO) => {
      if (msg.roomId !== room.id) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      if (msg.senderId !== currentUserId || msg.senderType !== currentSenderType) {
        void chatService.markRoomAsRead(token, room.id).catch(() => {});
      }
    };

    const handleRoomRead = (payload: ChatReadReceiptEvent) => {
      if (payload.roomId !== room.id) return;
      if (payload.readerId !== currentUserId || payload.readerType !== currentSenderType) {
        setPeerLastReadAt(payload.lastReadAt);
      }
    };

    const handleAccessRevoked = (payload: { roomId: string }) => {
      if (payload.roomId === room.id) {
        setAccessDeniedMessage('Quyền trò chuyện trong phòng này đã bị khóa.');
      }
    };

    const handleAssignmentUpdated = (payload: ChatAssignmentUpdatedEvent) => {
      if (payload.roomId === room.id) {
        setActiveAssignment(payload.activeAssignment);
        setWaitingReason(payload.waitingReason ?? null);
      }
    };

    socket.on('connect', handleConnect);
    socket.on('chat:message', handleNewMessage);
    socket.on('chat:read', handleRoomRead);
    socket.on('chat:access_revoked', handleAccessRevoked);
    socket.on('chat:assignment_updated', handleAssignmentUpdated);

    return () => {
      active = false;
      socket.off('connect', handleConnect);
      socket.off('chat:message', handleNewMessage);
      socket.off('chat:read', handleRoomRead);
      socket.off('chat:access_revoked', handleAccessRevoked);
      socket.off('chat:assignment_updated', handleAssignmentUpdated);
    };
  }, [room.id, token, currentSenderType]);

  useLayoutEffect(() => {
    if (loading) return;
    const el = scrollContainerRef.current;
    if (!el) return;

    if (!initialScrollDoneRef.current) {
      el.scrollTop = el.scrollHeight;
      initialScrollDoneRef.current = true;
      wasNearBottomRef.current = true;
      return;
    }

    if (justSentRef.current || wasNearBottomRef.current || pendingLocal.length > 0) {
      el.scrollTop = el.scrollHeight;
      wasNearBottomRef.current = true;
      if (pendingLocal.length === 0) {
        justSentRef.current = false;
      }
    }
  }, [loading, messages.length, pendingLocal.length]);

  useEffect(() => {
    if (loading) return;
    const container = scrollContainerRef.current;
    const content = contentRef.current;
    if (!container || !content || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver(() => {
      if (justSentRef.current || wasNearBottomRef.current) {
        container.scrollTop = container.scrollHeight;
      }
    });
    observer.observe(content);
    return () => observer.disconnect();
  }, [loading, room.id]);

  const sendPayload = async (
    content: string,
    mention?: MentionableItem | null,
    existingTempId?: string,
    imageFile?: File | null,
    overrideMessageType?: ChatMessageType
  ) => {
    justSentRef.current = true;
    const tempId = existingTempId ?? `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    if (!existingTempId) {
      setPendingLocal((prev) => [
        ...prev,
        {
          tempId,
          content,
          mention,
          imageFile,
          messageType: overrideMessageType,
          createdAt: nowIso,
          status: 'sending',
        },
      ]);
    } else {
      setPendingLocal((prev) =>
        prev.map((p) => (p.tempId === tempId ? { ...p, status: 'sending', error: undefined } : p))
      );
    }

    setSending(true);
    try {
      let attachmentKey: string | null = null;
      let thumbnailKey: string | null = null;
      let attachmentMime: string | null = null;
      let attachmentSize: number | null = null;
      let attachmentWidth: number | null = null;
      let attachmentHeight: number | null = null;

      if (imageFile) {
        const preprocessed = await preprocessChatImageClient(imageFile);
        const uploaded = await chatService.uploadAttachment(token, room.id, preprocessed);
        attachmentKey = uploaded.storageKey;
        thumbnailKey = uploaded.thumbnailKey;
        attachmentMime = uploaded.mimeType;
        attachmentSize = uploaded.fileSize;
        attachmentWidth = uploaded.width;
        attachmentHeight = uploaded.height;
      }

      const resolvedType =
        overrideMessageType ??
        (attachmentKey
          ? ChatMessageType.IMAGE
          : mention
            ? ChatMessageType.CONTEXT_CARD
            : ChatMessageType.TEXT);

      const sent = await chatService.sendMessage(token, room.id, {
        messageType: resolvedType,
        content,
        refType: mention?.refType ?? null,
        refId: mention?.refId ?? null,
        attachmentKey,
        thumbnailKey,
        attachmentMime,
        attachmentSize,
        attachmentWidth,
        attachmentHeight,
      });
      setMessages((prev) => (prev.some((m) => m.id === sent.id) ? prev : [...prev, sent]));
      setPendingLocal((prev) => prev.filter((p) => p.tempId !== tempId));
    } catch (err) {
      const errorMsg = (err as Error).message || 'Gửi tin nhắn thất bại';
      setPendingLocal((prev) =>
        prev.map((p) => (p.tempId === tempId ? { ...p, status: 'failed', error: errorMsg } : p))
      );
    } finally {
      setSending(false);
    }
  };

  const removeSelectedImage = (id: string) => {
    setSelectedImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleImagePicked = (event: React.ChangeEvent<HTMLInputElement>) => {
    const pickedFiles = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (pickedFiles.length === 0) return;

    const remainingSlots = MAX_CHAT_IMAGES - selectedImages.length;
    if (remainingSlots <= 0) {
      message.warning(`Chỉ được gửi tối đa ${MAX_CHAT_IMAGES} ảnh mỗi lần.`);
      return;
    }

    const validItems: SelectedImageItem[] = [];
    for (const file of pickedFiles) {
      if (validItems.length >= remainingSlots) {
        message.warning(`Đã đạt giới hạn tối đa ${MAX_CHAT_IMAGES} ảnh mỗi lần gửi.`);
        break;
      }
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        message.warning(`Bỏ qua "${file.name}": chỉ hỗ trợ JPG, PNG hoặc WebP.`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        message.warning(`Bỏ qua "${file.name}": vượt quá giới hạn 10MB.`);
        continue;
      }
      validItems.push({
        id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (validItems.length > 0) {
      setSelectedImages((prev) => [...prev, ...validItems]);
    }
  };

  const handleSend = async () => {
    const trimmed = draft.trim();
    if (!trimmed && !selectedMention && selectedImages.length === 0 && !selectedLocationText) return;

    const imagesToSend = [...selectedImages];
    const mention = selectedMention;
    const locationText = selectedLocationText;

    const parts: string[] = [];
    if (trimmed) parts.push(trimmed);
    if (locationText) parts.push(locationText);
    const textContent = parts.join('\n');

    setDraft('');
    writeStoredDraft(currentUserId, room.id, '');
    setSelectedMention(null);
    setSelectedLocationText(null);
    setSelectedImages([]);
    for (const item of imagesToSend) {
      URL.revokeObjectURL(item.previewUrl);
    }

    if (typeof window !== 'undefined') {
      window.requestAnimationFrame(() => {
        messageInputRef.current?.focus();
      });
    }

    if (imagesToSend.length > 0) {
      if (textContent || mention) {
        await sendPayload(
          textContent || `Đính kèm ${mention?.title ?? ''}`.trim(),
          mention,
          undefined,
          undefined,
          locationText && !mention ? ChatMessageType.LOCATION : undefined
        );
      }
      for (const item of imagesToSend) {
        await sendPayload('Đã gửi hình ảnh', null, undefined, item.file, ChatMessageType.IMAGE);
      }
      return;
    }

    const content = textContent || `Đính kèm ${mention?.title ?? ''}`.trim();
    await sendPayload(
      content,
      mention,
      undefined,
      undefined,
      locationText && !mention ? ChatMessageType.LOCATION : undefined
    );
  };

  const handleLoadOlder = async () => {
    if (!nextCursor || loadingOlder) return;
    const el = scrollContainerRef.current;
    const prevScrollHeight = el?.scrollHeight ?? 0;
    setLoadingOlder(true);
    try {
      const page = await chatService.listMessagesPage(token, room.id, 50, nextCursor);
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const older = page.items.filter((m) => !existingIds.has(m.id));
        return [...older, ...prev];
      });
      setHasMoreOlder(page.hasMore);
      setNextCursor(page.nextCursor);
      requestAnimationFrame(() => {
        if (el) {
          el.scrollTop += el.scrollHeight - prevScrollHeight;
        }
      });
    } catch (err) {
      message.error((err as Error).message);
    } finally {
      setLoadingOlder(false);
    }
  };

  const viewerImages: ViewerImageItem[] = messages
    .filter((m) => Boolean(m.attachmentKey))
    .map((m) => ({
      id: m.id,
      fullKey: m.attachmentKey as string,
      caption: m.content !== 'Đã gửi hình ảnh' ? m.content : undefined,
    }));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}>
      {!hideRoomInfo && showRoomInfo && (
        <div
          style={{
            padding: '10px 14px',
            borderBottom: '1px solid var(--ds-color-border)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
            backgroundColor: 'var(--ds-color-bg-canvas)',
            flexShrink: 0,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <Text strong>{room.customerName || 'Phòng hỗ trợ khách hàng'}</Text>
            <div style={{ fontSize: 12, color: 'var(--ds-color-text-secondary)' }}>
              {activeAssignment?.status === CoordinatorAssignmentStatus.ACTIVE &&
              activeAssignment.coordinatorName
                ? `Bạn đang chat với "${activeAssignment.coordinatorName}"`
                : waitingReason === 'NO_COORDINATOR_ONLINE'
                  ? 'Hiện tại đang chưa có điều phối viên tiếp nhận, vui lòng chờ'
                  : activeAssignment?.status === CoordinatorAssignmentStatus.PENDING_CLAIM ||
                      messages.length > 0 ||
                      pendingLocal.length > 0
                    ? 'Đang chờ điều phối viên tiếp nhận'
                    : 'Trao đổi trực tiếp với bộ phận tư vấn'}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            {onReleaseRoom && (
              <Button size="small" variant="secondary" onClick={onReleaseRoom}>
                Nhả phòng
              </Button>
            )}
            <Button
              size="small"
              variant="text"
              onClick={() => {
                setShowRoomInfo(false);
                persistRoomInfoDismissed(room.id);
              }}
              aria-label="Đóng thông tin điều phối viên"
              style={{ minWidth: 28, minHeight: 28, padding: 0 }}
            >
              <X size={14} />
            </Button>
          </div>
        </div>
      )}

      {isOffline && (
        <Alert
          type="warning"
          showIcon
          icon={<WifiOff size={14} />}
          message="Đang mất kết nối mạng. Chat hoạt động trực tuyến — tin nhắn lỗi có thể bấm thử lại khi có mạng."
          style={{ borderRadius: 0 }}
        />
      )}

      {accessDeniedMessage && (
        <Alert
          type="error"
          showIcon
          icon={<Lock size={14} />}
          message={accessDeniedMessage}
          style={{ borderRadius: 0 }}
        />
      )}

      <div
        ref={scrollContainerRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          wasNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
        }}
        style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column' }}
      >
        <div
          ref={contentRef}
          style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 10 }}
        >
        {loading ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Spin />
          </div>
        ) : messages.length === 0 && pendingLocal.length === 0 ? (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {currentSenderType === ChatSenderType.CUSTOMER ? (
              <div
                style={{
                  maxWidth: 320,
                  textAlign: 'center',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 12,
                  padding: '20px 16px',
                  borderRadius: 12,
                  border: '1px solid var(--ds-color-border)',
                  backgroundColor: 'var(--ds-color-bg-canvas)',
                }}
              >
                <MessageCircle size={28} color="var(--ds-color-primary)" />
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <Text strong>Trao đổi trực tiếp với bộ phận tư vấn</Text>
                  <Text type="secondary" style={{ fontSize: 13 }}>
                    Gửi lời chào mở đầu để kết nối với điều phối viên hỗ trợ.
                  </Text>
                </div>
                <Button
                  variant="primary"
                  size="medium"
                  disabled={sending || Boolean(accessDeniedMessage)}
                  onClick={() => void sendPayload('Yêu cầu tư vấn dịch vụ')}
                >
                  Yêu cầu tư vấn dịch vụ
                </Button>
              </div>
            ) : (
              <Empty description="Chưa có tin nhắn nào trong phiên này" />
            )}
          </div>
        ) : (
          <>
            {hasMoreOlder && (
              <div style={{ textAlign: 'center', paddingBottom: 4 }}>
                <Button
                  size="small"
                  variant="text"
                  loading={loadingOlder}
                  onClick={() => void handleLoadOlder()}
                >
                  Xem thêm tin nhắn cũ
                </Button>
              </div>
            )}
            {groupMessagesIntoClusters(
              messages,
              currentUserId,
              currentSenderType
            ).map((cluster, idx, allClusters) => {
            const prevCluster = idx > 0 ? allClusters[idx - 1] : null;
            const showSenderName =
              !cluster.isMine &&
              (!prevCluster ||
                prevCluster.senderId !== cluster.senderId ||
                prevCluster.senderType !== cluster.senderType);
            const isLastMineCluster =
              cluster.isMine &&
              pendingLocal.length === 0 &&
              !allClusters.slice(idx + 1).some((c) => c.isMine);
            const formattedTime = new Date(cluster.latestTimeIso).toLocaleTimeString('vi-VN', {
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div
                key={cluster.key}
                style={{
                  alignSelf: cluster.isMine ? 'flex-end' : 'flex-start',
                  maxWidth: '78%',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: cluster.isMine ? 'flex-end' : 'flex-start',
                  gap: 3,
                }}
              >
                {showSenderName && (
                  <div style={{ fontSize: 11, color: 'var(--ds-color-text-secondary)', paddingLeft: 4 }}>
                    {cluster.senderName || cluster.senderType}
                  </div>
                )}

                {cluster.items.map((msg) => {
                  const hasImage = Boolean(msg.attachmentKey);
                  const hasText = Boolean(msg.content && (!hasImage || msg.content !== 'Đã gửi hình ảnh'));
                  const isPureImage = hasImage && !hasText && !msg.contextSnapshot;
                  const openViewer = () => {
                    const idx = viewerImages.findIndex((vi) => vi.id === msg.id);
                    if (idx >= 0) {
                      setViewerIndex(idx);
                    }
                  };

                  if (isPureImage && msg.attachmentKey) {
                    return (
                      <div key={msg.id} style={{ maxWidth: '100%' }}>
                        <AuthorizedChatImage
                          token={token}
                          storageKey={msg.thumbnailKey || msg.attachmentKey}
                          alt={msg.content}
                          width={msg.attachmentWidth}
                          height={msg.attachmentHeight}
                          onClick={openViewer}
                        />
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      style={{
                        padding: '8px 12px',
                        borderRadius: 12,
                        border: cluster.isMine ? 'none' : '1px solid var(--ds-color-border)',
                        backgroundColor: cluster.isMine ? 'var(--ds-color-primary)' : 'var(--ds-color-bg-subtle)',
                        color: cluster.isMine ? 'var(--ds-color-text-inverse)' : 'var(--ds-color-text)',
                        width: 'fit-content',
                        maxWidth: '100%',
                      }}
                    >
                      {msg.attachmentKey && (
                        <div style={{ marginBottom: hasText ? 6 : 0 }}>
                          <AuthorizedChatImage
                            token={token}
                            storageKey={msg.thumbnailKey || msg.attachmentKey}
                            alt={msg.content}
                            width={msg.attachmentWidth}
                            height={msg.attachmentHeight}
                            onClick={openViewer}
                          />
                        </div>
                      )}
                      {hasText && (
                        <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{msg.content}</div>
                      )}
                      {msg.contextSnapshot && (
                        <BookingJobContextCard
                          snapshot={msg.contextSnapshot}
                          onOpenBookingDocument={
                            currentSenderType === ChatSenderType.CUSTOMER ||
                            currentSenderType === ChatSenderType.COORDINATOR
                              ? (id) => setBookingDocSheet({ open: true, bookingId: id })
                              : undefined
                          }
                        />
                      )}
                    </div>
                  );
                })}

                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--ds-color-text-secondary)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '0 4px',
                  }}
                >
                  <span>{formattedTime}</span>
                  {isLastMineCluster &&
                    (() => {
                      const isSeenByPeer = Boolean(
                        peerLastReadAt &&
                          new Date(cluster.latestTimeIso).getTime() <=
                            new Date(peerLastReadAt).getTime()
                      );
                      return isSeenByPeer ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 3,
                            color: 'var(--ds-color-primary)',
                          }}
                        >
                          <CheckCheck size={12} />
                          <span>Đã xem</span>
                        </span>
                      ) : isPeerOnline ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <CheckCheck size={12} />
                          <span>Đã nhận</span>
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                          <Check size={12} />
                          <span>Đã gửi</span>
                        </span>
                      );
                    })()}
                </div>
              </div>
            );
          })}
          </>
        )}

        {pendingLocal.map((item) => (
          <div
            key={item.tempId}
            style={{
              alignSelf: 'flex-end',
              maxWidth: '78%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
              gap: 3,
            }}
          >
            <div
              style={{
                padding: '8px 12px',
                borderRadius: 12,
                border: item.status === 'failed' ? '1px dashed var(--ds-color-border)' : 'none',
                backgroundColor:
                  item.status === 'failed' ? 'var(--ds-color-bg-canvas)' : 'var(--ds-color-primary)',
                color:
                  item.status === 'failed' ? 'var(--ds-color-text)' : 'var(--ds-color-text-inverse)',
                opacity: item.status === 'sending' ? 0.85 : 1,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {item.content}
            </div>
            <div
              style={{
                fontSize: 11,
                color:
                  item.status === 'failed'
                    ? 'var(--ds-color-danger, #dc2626)'
                    : 'var(--ds-color-text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                padding: '0 4px',
              }}
            >
              <span>
                {new Date(item.createdAt).toLocaleTimeString('vi-VN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              {item.status === 'sending' ? (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                  <Clock size={12} />
                  <span>Đang gửi</span>
                </span>
              ) : (
                <>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
                    <AlertCircle size={12} />
                    <span>Gửi lỗi</span>
                  </span>
                  <Button
                    size="small"
                    variant="secondary"
                    onClick={() =>
                      void sendPayload(
                        item.content,
                        item.mention,
                        item.tempId,
                        item.imageFile,
                        item.messageType
                      )
                    }
                  >
                    <RefreshCw size={12} /> Thử lại
                  </Button>
                </>
              )}
            </div>
          </div>
        ))}
        <div ref={bottomRef} />
        </div>
      </div>

      {!accessDeniedMessage && (
        <div style={{ padding: 10, borderTop: '1px solid var(--ds-color-border)', backgroundColor: 'var(--ds-color-bg-surface)' }}>
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            style={{ display: 'none' }}
            onChange={handleImagePicked}
          />
          <input
            ref={galleryInputRef}
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            style={{ display: 'none' }}
            onChange={handleImagePicked}
          />

          {(selectedMention || selectedImages.length > 0 || selectedLocationText) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8, alignItems: 'center' }}>
              {selectedImages.map((imgItem) => (
                <div
                  key={imgItem.id}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '4px 8px',
                    borderRadius: 8,
                    border: '1px solid var(--ds-color-border)',
                    backgroundColor: 'var(--ds-color-bg-canvas)',
                  }}
                >
                  <img
                    src={imgItem.previewUrl}
                    alt={imgItem.file.name}
                    style={{ width: 32, height: 32, objectFit: 'cover', borderRadius: 4 }}
                  />
                  <span style={{ fontSize: 12, maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {imgItem.file.name}
                  </span>
                  <Button
                    size="small"
                    variant="text"
                    onClick={() => removeSelectedImage(imgItem.id)}
                    aria-label="Xóa ảnh đính kèm"
                    style={{ minWidth: 22, minHeight: 22, padding: 0 }}
                  >
                    <X size={12} />
                  </Button>
                </div>
              ))}
              {selectedLocationText && (
                <Tag
                  closable
                  closeIcon={<X size={12} />}
                  onClose={() => setSelectedLocationText(null)}
                  color="green"
                >
                  Vị trí (mock)
                </Tag>
              )}
              {selectedMention && (
                <Tag
                  closable
                  closeIcon={<X size={12} />}
                  onClose={() => setSelectedMention(null)}
                  color="blue"
                >
                  Đính kèm {selectedMention.refType}: {selectedMention.title}
                </Tag>
              )}
            </div>
          )}

          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Dropdown
              open={embedMenuOpen}
              onOpenChange={setEmbedMenuOpen}
              trigger={['click']}
              placement="topLeft"
              menu={{
                items: [
                  {
                    key: 'camera',
                    icon: <Camera size={15} />,
                    label: 'Chụp ảnh',
                  },
                  {
                    key: 'gallery',
                    icon: <ImagePlus size={15} />,
                    label: 'Tải ảnh lên',
                  },
                  {
                    key: 'location',
                    icon: <MapPin size={15} />,
                    label: 'Vị trí (mock)',
                  },
                  {
                    key: 'order',
                    icon: <Paperclip size={15} />,
                    label: 'Đính kèm đơn',
                  },
                  ...(currentSenderType === ChatSenderType.COORDINATOR && room.customerId
                    ? [
                        {
                          key: 'create-booking-doc',
                          icon: <FileText size={15} />,
                          label: 'Tạo tờ đơn cho khách',
                        },
                      ]
                    : []),
                ] satisfies MenuProps['items'],
                onClick: ({ key }) => {
                  setEmbedMenuOpen(false);
                  if (key === 'camera') {
                    cameraInputRef.current?.click();
                  } else if (key === 'gallery') {
                    galleryInputRef.current?.click();
                  } else if (key === 'location') {
                    setSelectedLocationText(
                      'Vị trí (mock): KTX Khu A, ĐHQG TP.HCM (10.870012, 106.803054)'
                    );
                  } else if (key === 'order') {
                    if (mentionableItems.length > 0) {
                      setPickerOpen(true);
                    } else {
                      setSelectedLocationText(
                        'Đơn mẫu (mock): #MOCK-1024 — KTX Khu A -> Quận 9'
                      );
                    }
                  } else if (key === 'create-booking-doc') {
                    setBookingDocSheet({ open: true, bookingId: null });
                  }
                },
              }}
            >
              <Button
                variant="text"
                aria-label="Mở tùy chọn nhúng"
                aria-expanded={embedMenuOpen}
                style={{
                  width: 34,
                  height: 34,
                  minWidth: 34,
                  padding: 0,
                  background: 'transparent',
                  border: 'none',
                  boxShadow: 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Paperclip size={16} />
              </Button>
            </Dropdown>

            <Input
              ref={messageInputRef}
              value={draft}
              onChange={(e) => handleDraftChange(e.target.value)}
              onPressEnter={(e) => {
                e.preventDefault();
                void handleSend();
              }}
              placeholder="Nhập tin nhắn..."
              disabled={Boolean(accessDeniedMessage)}
            />
            <Button
              variant="primary"
              onClick={() => void handleSend()}
              disabled={
                sending ||
                (!draft.trim() && !selectedMention && selectedImages.length === 0 && !selectedLocationText)
              }
              aria-label="Gửi tin nhắn"
            >
              <Send size={16} />
            </Button>
          </div>
        </div>
      )}

      <MentionCardPicker
        open={pickerOpen}
        items={mentionableItems}
        onSelect={(item) => setSelectedMention(item)}
        onClose={() => setPickerOpen(false)}
      />

      <ChatImageViewerModal
        open={viewerIndex !== null}
        token={token}
        images={viewerImages}
        initialIndex={viewerIndex ?? 0}
        onClose={() => setViewerIndex(null)}
      />

      {(currentSenderType === ChatSenderType.CUSTOMER ||
        currentSenderType === ChatSenderType.COORDINATOR) && (
        <BookingDocumentSheet
          open={bookingDocSheet.open}
          actorRole={currentSenderType === ChatSenderType.COORDINATOR ? 'coordinator' : 'customer'}
          bookingId={bookingDocSheet.bookingId}
          customerId={room.customerId}
          roomId={room.id}
          onClose={() => setBookingDocSheet({ open: false, bookingId: null })}
        />
      )}
    </div>
  );
};
