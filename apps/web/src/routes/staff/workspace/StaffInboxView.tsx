import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, Empty, Input, Select, Spin, Tag, message } from 'antd';
import { ArrowLeft, Bell, MessageSquare, Phone, Search } from 'lucide-react';
import {
  ChatRefType,
  ChatRoomType,
  ChatSenderType,
  NotificationType,
  isStaffChatAllowedForJobStatus,
  type ChatMessageDTO,
  type ChatReadReceiptEvent,
  type ChatRoomDTO,
  type CoordinatorInboxContactDTO,
  type JobModel,
  type NotificationDTO,
  type PresenceUpdatedEvent,
} from '@student-moving/shared';
import { Button, PullToRefresh } from '@/design-system';
import { chatService, connectRealtimeSocket } from '../../../features/chat/chat.service';
import { ChatRoomPanel } from '../../../features/chat/ChatRoomPanel';
import type { MentionableItem } from '../../../features/chat/MentionCardPicker';
import { notificationService } from '../../../features/notifications/notification.service';
import {
  patchStaffUiState,
  readStaffUiState,
  type StaffInboxRoleFilter,
} from './staffUiState';
import { StaffAvatar } from '../components/StaffAvatar';
import styles from './StaffWorkspace.module.css';

export interface StaffInboxViewProps {
  token: string;
  staffId: string;
  isOffline: boolean;
  jobs?: JobModel[];
  onUnreadCountChange?: (totalUnread: number) => void;
}

type ContactRoleFilter = StaffInboxRoleFilter;

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatCompactTime(iso?: string | null): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const isSameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (isSameDay) {
    return date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  }
  return date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
}

export const StaffInboxView: React.FC<StaffInboxViewProps> = ({
  token,
  staffId,
  isOffline,
  jobs = [],
  onUnreadCountChange,
}) => {
  const [contacts, setContacts] = useState<CoordinatorInboxContactDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState(() => readStaffUiState(staffId).inboxSearch);
  const [roleFilter, setRoleFilter] = useState<ContactRoleFilter>(
    () => readStaffUiState(staffId).inboxRoleFilter
  );

  const [selectedContactKey, setSelectedContactKey] = useState<string | null>(
    () => readStaffUiState(staffId).inboxSelectedContactKey
  );
  const [activeRoom, setActiveRoom] = useState<ChatRoomDTO | null>(null);
  const [openingRoom, setOpeningRoom] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<NotificationPermission>(() =>
    typeof window !== 'undefined' && 'Notification' in window
      ? window.Notification.permission
      : 'denied'
  );

  const handleRequestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const result = await window.Notification.requestPermission();
      setNotificationPermission(result);
      if (result === 'granted') {
        void notificationService.registerDevicePush(token);
        message.success('Đã bật thông báo đẩy cho tin nhắn mới.');
      }
    } catch {
      // Ignore permission request errors on unsupported browsers
    }
  };

  const loadContacts = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const [internalContacts, rooms] = await Promise.all([
        chatService.listStaffContacts(token),
        chatService.listRooms(token).catch(() => [] as ChatRoomDTO[]),
      ]);

      const customerContacts: CoordinatorInboxContactDTO[] = rooms
        .filter(
          (room): room is ChatRoomDTO & { customerId: string } =>
            room.roomType === ChatRoomType.CUSTOMER_SUPPORT && Boolean(room.customerId)
        )
        .map((room) => {
          const matchingJobs = jobs.filter((j) => j.booking?.customerId === room.customerId);
          const matchingJob =
            matchingJobs.find((j) => isStaffChatAllowedForJobStatus(j.status)) ?? matchingJobs[0];
          return {
            contactKey: `customer:${room.customerId}`,
            roomId: room.id,
            roomType: ChatRoomType.CUSTOMER_SUPPORT,
            actorType: 'CUSTOMER',
            actorId: room.customerId,
            displayName: room.customerName || room.peerName || 'Khách hàng',
            phone: room.customerPhone ?? null,
            isOnline: false,
            assignmentStatus: room.activeAssignment?.status ?? null,
            activeJobId: matchingJob?.id ?? null,
            activeJobStatus: matchingJob?.status ?? null,
            activeBookingId: matchingJob?.bookingId ?? null,
            activeBookingStatus: matchingJob?.booking?.status ?? null,
            activeRoomCount: null,
            workStatusLabel: matchingJob
              ? `Đơn #${matchingJob.id.slice(0, 8)}`
              : 'Hỗ trợ khách hàng',
            workPriorityTier: 2,
            lastMessagePreview: room.lastMessagePreview ?? null,
            lastMessageAt: room.lastMessageAt ?? room.updatedAt,
            unreadCount: room.unreadCount ?? 0,
            room,
          };
        });

      const mergedMap = new Map<string, CoordinatorInboxContactDTO>();
      for (const item of [...customerContacts, ...internalContacts]) {
        if (!mergedMap.has(item.contactKey)) {
          mergedMap.set(item.contactKey, item);
        }
      }
      setContacts(Array.from(mergedMap.values()));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách liên lạc.');
    } finally {
      setLoading(false);
    }
  }, [token, jobs]);

  useEffect(() => {
    void loadContacts();
  }, [loadContacts]);

  useEffect(() => {
    if (loading || !selectedContactKey) return;
    const target = contacts.find((c) => c.contactKey === selectedContactKey);
    if (!target) {
      setSelectedContactKey(null);
      setActiveRoom(null);
      patchStaffUiState(staffId, { inboxSelectedContactKey: null });
      return;
    }
    if (!activeRoom && !openingRoom) {
      if (target.room) {
        setActiveRoom(target.room);
      } else if (!isOffline) {
        void handleSelectContact(target);
      }
    }
  }, [loading, contacts, selectedContactKey, activeRoom, openingRoom, isOffline, staffId]);

  useEffect(() => {
    if (!onUnreadCountChange) return;
    const totalUnread = contacts.reduce((sum, item) => sum + (item.unreadCount ?? 0), 0);
    onUnreadCountChange(totalUnread);
  }, [contacts, onUnreadCountChange]);

  useEffect(() => {
    if (!token || isOffline) return;
    const socket = connectRealtimeSocket(token);

    const handleIncomingMessage = (msg: ChatMessageDTO) => {
      let matchedExistingRoom = false;
      setContacts((prev) => {
        matchedExistingRoom = prev.some((c) => c.roomId === msg.roomId);
        if (!matchedExistingRoom) {
          return prev;
        }
        return prev
          .map((contact) => {
            if (contact.roomId !== msg.roomId) return contact;
            const isCurrentRoom = activeRoom?.id === msg.roomId;
            return {
              ...contact,
              lastMessageAt: msg.createdAt,
              lastMessagePreview: msg.content,
              unreadCount:
                isCurrentRoom || msg.senderId === staffId
                  ? 0
                  : contact.unreadCount + 1,
              room: contact.room
                ? {
                    ...contact.room,
                    lastMessageAt: msg.createdAt,
                    lastMessagePreview: msg.content,
                  }
                : contact.room,
            };
          })
          .sort((a, b) => {
            const tA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
            const tB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
            if (tA !== tB) return tB - tA;
            if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
            return a.displayName.localeCompare(b.displayName, 'vi');
          });
      });

      if (!matchedExistingRoom) {
        void loadContacts();
      }
    };

    const handleNewNotification = (n: NotificationDTO) => {
      if (n.type !== NotificationType.NEW_MESSAGE) return;
      const roomId = typeof n.data?.roomId === 'string' ? n.data.roomId : null;
      if (!roomId) return;
      const hasRoom = contacts.some((c) => c.roomId === roomId);
      if (!hasRoom) {
        void loadContacts();
      }
    };

    const handlePresenceUpdated = (event: PresenceUpdatedEvent) => {
      if (
        event.actorType !== 'staff' &&
        event.actorType !== 'coordinator' &&
        event.actorType !== 'customer'
      ) {
        return;
      }
      setContacts((prev) =>
        prev.map((c) =>
          c.actorId === event.userId
            ? { ...c, isOnline: event.status === 'ONLINE' }
            : c
        )
      );
    };

    const handleRoomRead = (payload: ChatReadReceiptEvent) => {
      if (payload.readerId === staffId) {
        setContacts((prev) =>
          prev.map((c) => (c.roomId === payload.roomId ? { ...c, unreadCount: 0 } : c))
        );
        return;
      }
      setContacts((prev) =>
        prev.map((c) =>
          c.roomId === payload.roomId && c.room
            ? { ...c, room: { ...c.room, peerLastReadAt: payload.lastReadAt } }
            : c
        )
      );
      setActiveRoom((prev) =>
        prev && prev.id === payload.roomId
          ? { ...prev, peerLastReadAt: payload.lastReadAt }
          : prev
      );
    };

    const handleReconnect = () => {
      void loadContacts();
    };

    socket.on('chat:message', handleIncomingMessage);
    socket.on('chat:read', handleRoomRead);
    socket.on('notification:new', handleNewNotification);
    socket.on('presence:updated', handlePresenceUpdated);
    socket.on('connect', handleReconnect);
    return () => {
      socket.off('chat:message', handleIncomingMessage);
      socket.off('chat:read', handleRoomRead);
      socket.off('notification:new', handleNewNotification);
      socket.off('presence:updated', handlePresenceUpdated);
      socket.off('connect', handleReconnect);
    };
  }, [token, isOffline, staffId, activeRoom?.id, loadContacts, contacts]);

  const selectedContact = useMemo(
    () => contacts.find((c) => c.contactKey === selectedContactKey) ?? null,
    [contacts, selectedContactKey]
  );

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts
      .filter((c) => {
        if (roleFilter !== 'ALL' && c.actorType !== roleFilter) return false;
        if (!q) return true;
        return (
          c.displayName.toLowerCase().includes(q) ||
          (c.phone || '').includes(q) ||
          (c.lastMessagePreview || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const tA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
        const tB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
        if (tA !== tB) return tB - tA;
        if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
        return a.displayName.localeCompare(b.displayName, 'vi');
      });
  }, [contacts, roleFilter, search]);

  const roleCounts = useMemo(
    () => ({
      ALL: contacts.length,
      CUSTOMER: contacts.filter((c) => c.actorType === 'CUSTOMER').length,
      COORDINATOR: contacts.filter((c) => c.actorType === 'COORDINATOR').length,
      STAFF: contacts.filter((c) => c.actorType === 'STAFF').length,
    }),
    [contacts]
  );

  const mentionableItems: MentionableItem[] = useMemo(
    () =>
      jobs.map((job) => ({
        refType: ChatRefType.JOB,
        refId: job.id,
        title: `Đơn #${job.id.slice(0, 8)}`,
        subtitle: job.booking?.pickupAddress || 'Công việc hiện trường',
        status: job.status,
      })),
    [jobs]
  );

  const handleSearchChange = (value: string) => {
    setSearch(value);
    patchStaffUiState(staffId, { inboxSearch: value });
  };

  const handleRoleFilterChange = (value: ContactRoleFilter) => {
    setRoleFilter(value);
    patchStaffUiState(staffId, { inboxRoleFilter: value });
  };

  const handleSelectContact = async (contact: CoordinatorInboxContactDTO) => {
    setSelectedContactKey(contact.contactKey);
    patchStaffUiState(staffId, { inboxSelectedContactKey: contact.contactKey });
    if (contact.room) {
      setActiveRoom(contact.room);
      setContacts((prev) =>
        prev.map((c) => (c.contactKey === contact.contactKey ? { ...c, unreadCount: 0 } : c))
      );
      if (contact.unreadCount > 0 && !isOffline) {
        void chatService.markRoomAsRead(token, contact.room.id).catch(() => {});
      }
      return;
    }

    if (isOffline) {
      message.warning('Cần kết nối mạng để mở cuộc trò chuyện mới.');
      return;
    }

    setOpeningRoom(true);
    try {
      const room = await chatService.openDirectRoom(token, contact.actorId);
      setActiveRoom(room);
      setContacts((prev) =>
        prev.map((c) =>
          c.contactKey === contact.contactKey
            ? { ...c, roomId: room.id, room, unreadCount: 0 }
            : c
        )
      );
      if ((room.unreadCount ?? 0) > 0) {
        void chatService.markRoomAsRead(token, room.id).catch(() => {});
      }
    } catch (err) {
      message.error(err instanceof Error ? err.message : 'Không thể mở cuộc trò chuyện.');
    } finally {
      setOpeningRoom(false);
    }
  };

  return (
    <div className={styles.inboxShell} data-has-selection={Boolean(selectedContact)}>
      <aside className={styles.inboxListPane} aria-label="Danh sách liên lạc đồng nghiệp">
        <div className={styles.inboxToolbar}>
          <Input
            prefix={<Search size={15} className={styles.searchIcon} aria-hidden="true" />}
            placeholder="Tìm khách hàng, đồng nghiệp, SĐT..."
            aria-label="Tìm kiếm liên lạc"
            value={search}
            onChange={(e) => handleSearchChange(e.target.value)}
            allowClear
            size="middle"
            className={styles.searchInput}
          />
          <Select<ContactRoleFilter>
            value={roleFilter}
            onChange={handleRoleFilterChange}
            aria-label="Lọc vai trò liên lạc"
            size="middle"
            className={styles.compactFilterSelect}
            options={[
              { value: 'ALL', label: `Tất cả (${roleCounts.ALL})` },
              { value: 'CUSTOMER', label: `Khách hàng (${roleCounts.CUSTOMER})` },
              { value: 'COORDINATOR', label: `Điều phối (${roleCounts.COORDINATOR})` },
              { value: 'STAFF', label: `Nhân viên (${roleCounts.STAFF})` },
            ]}
          />
        </div>

        {notificationPermission === 'default' ? (
          <div className={styles.inboxNotifyBanner}>
            <span className={styles.inboxNotifyText}>Bật thông báo để nhận tin nhắn mới ngay lập tức</span>
            <button
              type="button"
              className={styles.inboxNotifyBtn}
              onClick={() => void handleRequestNotificationPermission()}
            >
              <Bell size={13} aria-hidden="true" />
              <span>Bật thông báo</span>
            </button>
          </div>
        ) : null}

        <PullToRefresh
          onRefresh={loadContacts}
          disabled={loading || isOffline}
          className={styles.inboxRoomList}
        >
          {loading ? (
            <div className={styles.inboxCenterState}>
              <Spin size="small" />
              <span>Đang tải danh sách liên lạc...</span>
            </div>
          ) : error ? (
            <div className={styles.inboxCenterState}>
              <Empty description={error} image={Empty.PRESENTED_IMAGE_SIMPLE} />
              <Button variant="secondary" onClick={() => void loadContacts()}>
                Thử lại
              </Button>
            </div>
          ) : filteredContacts.length === 0 ? (
            <div className={styles.inboxCenterState}>
              <Empty
                description={
                  search.trim()
                    ? 'Không tìm thấy liên hệ phù hợp'
                    : 'Chưa có cuộc trò chuyện nào khả dụng'
                }
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            </div>
          ) : (
            filteredContacts.map((contact) => {
              const isSelected = contact.contactKey === selectedContactKey;
              const isCustomer = contact.actorType === 'CUSTOMER';
              const isCoord = contact.actorType === 'COORDINATOR';
              const hasUnread = (contact.unreadCount ?? 0) > 0;

              return (
                <button
                  key={contact.contactKey}
                  type="button"
                  onClick={() => void handleSelectContact(contact)}
                  className={`${styles.inboxRoomItem} ${
                    isSelected ? styles.inboxRoomItemActive : ''
                  } ${hasUnread ? styles.inboxRoomItemUnread : ''}`.trim()}
                >
                  <span className={styles.inboxAvatar} aria-hidden="true">
                    {contact.actorType === 'CUSTOMER' ? (
                      getInitials(contact.displayName)
                    ) : (
                      <StaffAvatar
                        avatarKey={contact.avatarKey}
                        displayName={contact.displayName}
                        size={36}
                        roleVariant={contact.actorType === 'COORDINATOR' ? 'coordinator' : 'staff'}
                      />
                    )}
                    <span
                      className={`${styles.inboxPresenceDot} ${
                        contact.isOnline ? styles.inboxPresenceOnline : styles.inboxPresenceOffline
                      }`}
                    />
                  </span>

                  <div className={styles.inboxRoomMeta}>
                    <div className={styles.inboxRoomTop}>
                      <span className={styles.inboxRoomTitle}>{contact.displayName}</span>
                      <span className={styles.inboxRoomTime}>
                        {formatCompactTime(contact.lastMessageAt)}
                      </span>
                    </div>

                    <div className={styles.inboxRoomBottom}>
                      <span className={styles.inboxRoomPreview}>
                        {contact.lastMessagePreview || contact.workStatusLabel}
                      </span>
                      <div className={styles.inboxTagGroup}>
                        <Tag
                          color={isCustomer ? 'blue' : isCoord ? 'purple' : 'green'}
                          className={styles.inboxRoleTag}
                        >
                          {isCustomer ? 'Khách hàng' : isCoord ? 'Điều phối' : 'Nhân viên'}
                        </Tag>
                        {contact.unreadCount > 0 ? (
                          <Badge count={contact.unreadCount} size="small" />
                        ) : null}
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </PullToRefresh>
      </aside>

      <section className={styles.inboxChatPane} aria-label="Nội dung trò chuyện">
        {selectedContact ? (
          <>
            <div className={styles.inboxChatHeader}>
              <button
                type="button"
                className={styles.inboxBackBtn}
                onClick={() => {
                  setSelectedContactKey(null);
                  setActiveRoom(null);
                  patchStaffUiState(staffId, { inboxSelectedContactKey: null });
                }}
                aria-label="Quay lại danh sách liên lạc"
              >
                <ArrowLeft size={17} aria-hidden="true" />
              </button>
              <div className={styles.inboxChatHeaderInfo}>
                <span className={styles.inboxChatTitle}>{selectedContact.displayName}</span>
                <span className={styles.inboxChatSub}>
                  {selectedContact.actorType === 'CUSTOMER'
                    ? selectedContact.workStatusLabel || 'Khách hàng'
                    : `${selectedContact.isOnline ? 'Đang trực tuyến' : 'Ngoại tuyến'} · ${
                        selectedContact.actorType === 'COORDINATOR'
                          ? 'Điều phối viên'
                          : 'Nhân viên hiện trường'
                      }`}
                  {selectedContact.phone ? (
                    <>
                      {' · '}
                      <a
                        href={`tel:${selectedContact.phone}`}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: 'inherit' }}
                      >
                        <Phone size={11} aria-hidden="true" />
                        <span>{selectedContact.phone}</span>
                      </a>
                    </>
                  ) : null}
                </span>
              </div>
            </div>

            <div className={styles.inboxRoomPanelWrap}>
              {openingRoom || !activeRoom ? (
                <div className={styles.inboxCenterState}>
                  <Spin size="small" />
                  <span>Đang mở phòng trò chuyện...</span>
                </div>
              ) : (
                <ChatRoomPanel
                  token={token}
                  room={activeRoom}
                  currentUserId={staffId}
                  currentSenderType={ChatSenderType.STAFF}
                  isOffline={isOffline}
                  isPeerOnline={selectedContact.isOnline}
                  mentionableItems={mentionableItems}
                  hideRoomInfo
                />
              )}
            </div>
          </>
        ) : (
          <div className={styles.inboxEmptyChatPane}>
            <MessageSquare size={32} className={styles.detailIcon} aria-hidden="true" />
            <p className={styles.inboxEmptyTitle}>Chọn cuộc trò chuyện để nhắn tin</p>
            <p className={styles.inboxEmptyDesc}>
              Liên lạc với khách hàng theo công việc đang phụ trách, điều phối viên hoặc nhân viên hiện trường khác.
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
