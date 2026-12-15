import React, { useEffect, useRef, useState } from 'react';
import { Badge, Empty, Spin, message, notification } from 'antd';
import { Lock, MessageCircle, X } from 'lucide-react';
import {
  ChatRefType,
  ChatSenderType,
  NotificationType,
  type ChatAssignmentUpdatedEvent,
  type ChatMessageDTO,
  type ChatRoomDTO,
  type JobModel,
  type NotificationDTO,
} from '@student-moving/shared';
import { Button } from '@/design-system';
import { notificationService } from '../notifications/notification.service';
import { chatService, connectRealtimeSocket } from './chat.service';
import { ChatRoomPanel } from './ChatRoomPanel';
import type { MentionableItem } from './MentionCardPicker';
import styles from './FloatingChatAndNotifyDock.module.css';

interface FloatingChatAndNotifyDockProps {
  token: string;
  userId: string;
  role: 'customer' | 'staff' | 'coordinator';
  isOffline?: boolean;
  jobs?: JobModel[];
  onJobsRefresh?: () => void;
  openTrigger?: number;
}

export const FloatingChatAndNotifyDock: React.FC<FloatingChatAndNotifyDockProps> = ({
  token,
  userId,
  role,
  isOffline = false,
  jobs = [],
  openTrigger = 0,
}) => {
  const [dockOpen, setDockOpen] = useState(false);
  const [hasOpenedDock, setHasOpenedDock] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState<ChatRoomDTO | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notiApi, notiContextHolder] = notification.useNotification();

  const dockOpenRef = useRef(dockOpen);
  dockOpenRef.current = dockOpen;

  useEffect(() => {
    if (openTrigger > 0 && role === 'customer') {
      setDockOpen(true);
      setHasOpenedDock(true);
      setUnreadCount(0);
      void loadRooms(false);
    }
  }, [openTrigger, role]);
  const countedMessageIdsRef = useRef<Set<string>>(new Set());
  const baseTitleRef = useRef<string>(
    typeof document !== 'undefined'
      ? document.title.replace(/^\(\d+\+?\)\s*/, '')
      : 'Student Moving'
  );

  const loadRooms = async (syncUnread = false) => {
    setLoadingRooms(true);
    try {
      const myRoom = await chatService.getOrCreateMyRoom(token);
      setSelectedRoom(myRoom);
      const socket = connectRealtimeSocket(token);
      if (socket.connected) {
        socket.emit('chat:join', myRoom.id);
      }

      if (syncUnread && !dockOpenRef.current) {
        setUnreadCount(myRoom.unreadCount ?? 0);
      }
    } catch (err) {
      if (dockOpenRef.current) {
        message.error((err as Error).message);
      }
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (role !== 'customer') return;

    void loadRooms(true);
    void notificationService.registerDevicePush(token);

    const socket = connectRealtimeSocket(token);

    const notifyIncomingMessage = (msgId: string, senderLabel: string, preview: string) => {
      if (dockOpenRef.current) return;
      if (countedMessageIdsRef.current.has(msgId)) return;
      countedMessageIdsRef.current.add(msgId);
      setUnreadCount((prev) => prev + 1);

      notiApi.info({
        message: `Tin nhắn mới từ ${senderLabel}`,
        description: preview.slice(0, 100),
        placement: 'topRight',
        duration: 4,
        onClick: () => setDockOpen(true),
      });

      if (
        typeof window !== 'undefined' &&
        'Notification' in window &&
        window.Notification.permission === 'granted'
      ) {
        try {
          const osNoti = new window.Notification(`Tin nhắn mới từ ${senderLabel}`, {
            body: preview.slice(0, 120),
          });
          osNoti.onclick = () => {
            window.focus();
            setDockOpen(true);
            osNoti.close();
          };
        } catch {
          // Ignore browser Notification constructor errors
        }
      }
    };

    const handleNewMessage = (msg: ChatMessageDTO) => {
      if (msg.refType === ChatRefType.BOOKING && msg.refId && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('booking:updated', { detail: { bookingId: msg.refId } }));
      }
      if (msg.senderType === ChatSenderType.CUSTOMER) return;
      notifyIncomingMessage(msg.id, msg.senderName || 'Điều phối viên', msg.content);
    };

    const handleNewNotification = (n: NotificationDTO) => {
      if (
        typeof window !== 'undefined' &&
        (typeof n.data?.bookingId === 'string' || typeof n.data?.jobId === 'string')
      ) {
        window.dispatchEvent(
          new CustomEvent('booking:updated', {
            detail: { bookingId: n.data?.bookingId ?? null, jobId: n.data?.jobId ?? null },
          })
        );
      }
      if (n.type !== NotificationType.NEW_MESSAGE) return;
      const msgId = typeof n.data?.messageId === 'string' ? n.data.messageId : n.id;
      notifyIncomingMessage(msgId, n.title.replace(/^Tin nhắn mới từ\s*/i, '') || 'Điều phối viên', n.body);
    };

    const handleConnect = () => {
      if (!dockOpenRef.current) {
        void loadRooms(true);
      }
    };

    const handleAssignmentUpdated = (event: ChatAssignmentUpdatedEvent) => {
      setSelectedRoom((prev) =>
        prev && prev.id === event.roomId
          ? { ...prev, activeAssignment: event.activeAssignment }
          : prev
      );
    };

    socket.on('chat:message', handleNewMessage);
    socket.on('notification:new', handleNewNotification);
    socket.on('connect', handleConnect);
    socket.on('chat:assignment_updated', handleAssignmentUpdated);

    return () => {
      socket.off('chat:message', handleNewMessage);
      socket.off('notification:new', handleNewNotification);
      socket.off('connect', handleConnect);
      socket.off('chat:assignment_updated', handleAssignmentUpdated);
    };
  }, [role, token]);

  useEffect(() => {
    if (dockOpen && role === 'customer') {
      setHasOpenedDock(true);
      const hadUnread = unreadCount > 0;
      setUnreadCount(0);
      countedMessageIdsRef.current.clear();
      if (!selectedRoom) {
        void loadRooms(false);
      } else if (hadUnread) {
        void chatService.markRoomAsRead(token, selectedRoom.id).catch(() => {});
      }
    }
  }, [dockOpen, role, token]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const baseTitle = baseTitleRef.current;
    if (unreadCount <= 0) {
      document.title = baseTitle;
      return;
    }

    const alertTitle = 'Điều phối viên đã gửi tin nhắn cho bạn';
    let showAlert = true;
    document.title = alertTitle;

    const timer = window.setInterval(() => {
      showAlert = !showAlert;
      document.title = showAlert ? alertTitle : baseTitle;
    }, 1400);

    return () => {
      window.clearInterval(timer);
      document.title = baseTitle;
    };
  }, [unreadCount]);

  useEffect(() => {
    return () => {
      if (typeof document !== 'undefined') {
        document.title = baseTitleRef.current;
      }
    };
  }, []);

  useEffect(() => {
    if (!dockOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setDockOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dockOpen]);

  if (role !== 'customer') {
    return null;
  }

  const mentionableItems: MentionableItem[] = jobs
    .filter((j) => !selectedRoom || j.booking?.customerId === selectedRoom.customerId)
    .map((j) => ({
      refType: ChatRefType.JOB,
      refId: j.id,
      title: `Job #${j.id.slice(0, 8)}`,
      subtitle: j.booking
        ? `${j.booking.pickupAddress} -> ${j.booking.dropoffAddress}`
        : `Trạng thái: ${j.status}`,
      status: j.status,
    }));

  const dockTitle = 'Hỗ trợ trực tuyến';

  return (
    <>
      {notiContextHolder}
      {hasOpenedDock && (
        <section
          className={styles.dockPanel}
          role="dialog"
          aria-label={dockTitle}
          aria-hidden={!dockOpen}
          style={dockOpen ? undefined : { display: 'none' }}
        >
          <header className={styles.dockHeader}>
            <h2 className={styles.dockTitle}>
              <MessageCircle size={18} />
              <span>{dockTitle}</span>
            </h2>
            <Button
              variant="text"
              size="small"
              className={styles.dockCloseButton}
              onClick={() => setDockOpen(false)}
              aria-label="Đóng khung chat"
            >
              <X size={16} />
            </Button>
          </header>

          <div className={styles.dockBody}>
            {loadingRooms ? (
              <div className={styles.stateBox}>
                <Spin />
              </div>
            ) : selectedRoom ? (
              <div className={styles.chatFlexFill}>
                <ChatRoomPanel
                  token={token}
                  room={selectedRoom}
                  currentUserId={userId}
                  currentSenderType={ChatSenderType.CUSTOMER}
                  isOffline={isOffline}
                  mentionableItems={mentionableItems}
                />
              </div>
            ) : (
              <div className={styles.stateBox}>
                <Lock size={28} style={{ color: 'var(--ds-color-text-secondary)', marginBottom: 8 }} />
                <Empty description="Không thể khởi tạo phòng hỗ trợ." />
              </div>
            )}
          </div>
        </section>
      )}

      <div className={styles.triggerWrapper}>
        <Badge count={dockOpen ? 0 : unreadCount} overflowCount={99} offset={[-4, 4]}>
          <Button
            variant="primary"
            shape="circle"
            touchSize="field"
            className={styles.triggerButton}
            onClick={() => {
              if (
                typeof window !== 'undefined' &&
                'Notification' in window &&
                window.Notification.permission === 'default'
              ) {
                void window.Notification.requestPermission().catch(() => {});
              }
              setDockOpen((prev) => !prev);
            }}
            aria-label={
              dockOpen
                ? 'Đóng Chat hỗ trợ'
                : unreadCount > 0
                  ? `Mở Chat hỗ trợ (${unreadCount} tin nhắn mới)`
                  : 'Mở Chat hỗ trợ'
            }
            aria-expanded={dockOpen}
          >
            {dockOpen ? <X size={22} /> : <MessageCircle size={22} />}
          </Button>
        </Badge>
      </div>
    </>
  );
};
