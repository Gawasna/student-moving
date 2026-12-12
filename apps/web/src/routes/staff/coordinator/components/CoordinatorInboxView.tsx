import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Dropdown, Empty, Input, Spin, Tag, message, type MenuProps } from 'antd';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  MessageSquare,
  Phone,
  RefreshCw,
  SlidersHorizontal,
  UserCheck,
  UserMinus,
} from 'lucide-react';
import {
  ChatRefType,
  ChatSenderType,
  CoordinatorAssignmentStatus,
  type ChatRoomDTO,
  type CoordinatorInboxContactDTO,
  type InboxWorkPriorityTier,
  type JobModel,
} from '@student-moving/shared';
import { Button } from '@/design-system';
import { chatService, connectRealtimeSocket } from '../../../../features/chat/chat.service';
import { ChatRoomPanel } from '../../../../features/chat/ChatRoomPanel';
import type { MentionableItem } from '../../../../features/chat/MentionCardPicker';
import {
  CoordinatorUtilityDrawer,
  CoordinatorUtilityDrawerHandle,
} from './utility-drawer/CoordinatorUtilityDrawer';
import {
  loadUtilityDrawerOpenState,
  saveUtilityDrawerOpenState,
} from './utility-drawer/utilityDrawerHelpers';
import { StaffAvatar } from '../../components/StaffAvatar';
import styles from './CoordinatorInboxView.module.css';

export type InboxSortMode = 'recent' | 'work_status';
export type InboxFilterChip = 'all' | 'pending' | 'customer' | 'internal';

export interface CoordinatorInboxViewProps {
  token: string;
  currentCoordinatorId: string;
  isOffline: boolean;
  jobs?: JobModel[];
}

const WORK_TIER_LABELS: Record<InboxWorkPriorityTier, string> = {
  1: 'Cần xử lý ngay',
  2: 'Đang thực hiện / Vận chuyển',
  3: 'Đã phân công / Chờ khởi hành',
  4: 'Nội bộ sẵn sàng',
  5: 'Hoàn tất / Đã đóng',
};

const ACTOR_TAG_META: Record<
  CoordinatorInboxContactDTO['actorType'],
  { label: string; color: string }
> = {
  CUSTOMER: { label: 'Khách hàng', color: 'blue' },
  STAFF: { label: 'Nhân viên', color: 'green' },
  COORDINATOR: { label: 'Điều phối', color: 'purple' },
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatCompactTime(iso: string | null): string {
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

function compareByRecent(a: CoordinatorInboxContactDTO, b: CoordinatorInboxContactDTO): number {
  const timeA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
  const timeB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
  if (timeA !== timeB) return timeB - timeA;
  if (a.isOnline !== b.isOnline) return a.isOnline ? -1 : 1;
  return a.displayName.localeCompare(b.displayName, 'vi');
}

export const CoordinatorInboxView: React.FC<CoordinatorInboxViewProps> = ({
  token,
  currentCoordinatorId,
  isOffline,
  jobs = [],
}) => {
  const [contacts, setContacts] = useState<CoordinatorInboxContactDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortMode, setSortMode] = useState<InboxSortMode>('recent');
  const [filterChip, setFilterChip] = useState<InboxFilterChip>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [pendingCollapsed, setPendingCollapsed] = useState(false);

  const [selectedContactKey, setSelectedContactKey] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<ChatRoomDTO | null>(null);
  const [openingRoom, setOpeningRoom] = useState(false);
  const [actingAssignment, setActingAssignment] = useState(false);
  const [utilityDrawerOpen, setUtilityDrawerOpen] = useState(() =>
    loadUtilityDrawerOpenState()
  );
  const utilityHandleRef = useRef<HTMLButtonElement>(null);

  const setDrawerOpenPersisted = useCallback(
    (updater: boolean | ((prev: boolean) => boolean)) => {
      setUtilityDrawerOpen((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        saveUtilityDrawerOpenState(next);
        return next;
      });
    },
    []
  );

  const loadInbox = useCallback(async () => {
    try {
      const list = await chatService.listCoordinatorInbox(token);
      setContacts(list);
    } catch (err) {
      message.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadInbox();
    const socket = connectRealtimeSocket(token);
    const refresh = () => {
      void loadInbox();
    };

    socket.on('chat:message', refresh);
    socket.on('chat:read', refresh);
    socket.on('coordinator:queue_updated', refresh);
    socket.on('presence:updated', refresh);

    return () => {
      socket.off('chat:message', refresh);
      socket.off('chat:read', refresh);
      socket.off('coordinator:queue_updated', refresh);
      socket.off('presence:updated', refresh);
    };
  }, [token, loadInbox]);

  const selectedContact = useMemo(
    () => contacts.find((c) => c.contactKey === selectedContactKey) ?? null,
    [contacts, selectedContactKey]
  );

  // Sync activeRoom metadata when contacts refresh
  useEffect(() => {
    if (!selectedContact) return;
    if (selectedContact.room && (!activeRoom || activeRoom.id === selectedContact.room.id)) {
      setActiveRoom(selectedContact.room);
    }
  }, [selectedContact, activeRoom]);

  const handleSelectContact = async (contact: CoordinatorInboxContactDTO) => {
    setSelectedContactKey(contact.contactKey);
    if (contact.room) {
      setActiveRoom(contact.room);
      return;
    }

    if (contact.actorType === 'STAFF' || contact.actorType === 'COORDINATOR') {
      setOpeningRoom(true);
      try {
        const room = await chatService.openDirectRoom(token, contact.actorId);
        setActiveRoom(room);
        await loadInbox();
      } catch (err) {
        message.error((err as Error).message);
      } finally {
        setOpeningRoom(false);
      }
    } else {
      setActiveRoom(null);
    }
  };

  const handleClaimPending = async (
    roomId: string,
    contactKey?: string,
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    setActingAssignment(true);
    try {
      await chatService.claimRoom(token, roomId);
      message.success('Đã tiếp nhận phòng hỗ trợ.');
      if (contactKey) {
        setSelectedContactKey(contactKey);
      }
      await loadInbox();
    } catch (err) {
      message.error((err as Error).message);
    } finally {
      setActingAssignment(false);
    }
  };

  const handleReleaseRoom = async (roomId: string) => {
    setActingAssignment(true);
    try {
      await chatService.releaseRoom(token, roomId);
      message.info('Đã trả phòng chat về hàng đợi.');
      setActiveRoom(null);
      await loadInbox();
    } catch (err) {
      message.error((err as Error).message);
    } finally {
      setActingAssignment(false);
    }
  };

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (filterChip === 'pending') {
        if (c.assignmentStatus !== CoordinatorAssignmentStatus.PENDING_CLAIM) return false;
      } else if (filterChip === 'customer') {
        if (c.actorType !== 'CUSTOMER') return false;
      } else if (filterChip === 'internal') {
        if (c.actorType === 'CUSTOMER') return false;
      }

      if (!q) return true;
      return (
        c.displayName.toLowerCase().includes(q) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.lastMessagePreview && c.lastMessagePreview.toLowerCase().includes(q)) ||
        c.workStatusLabel.toLowerCase().includes(q)
      );
    });
  }, [contacts, filterChip, searchQuery]);

  const pendingContacts = useMemo(
    () =>
      filteredContacts
        .filter((c) => c.assignmentStatus === CoordinatorAssignmentStatus.PENDING_CLAIM)
        .sort(compareByRecent),
    [filteredContacts]
  );

  const recentMainContacts = useMemo(
    () =>
      filteredContacts
        .filter((c) => c.assignmentStatus !== CoordinatorAssignmentStatus.PENDING_CLAIM)
        .sort(compareByRecent),
    [filteredContacts]
  );

  const groupedByWorkTier = useMemo(() => {
    const tiers: InboxWorkPriorityTier[] = [1, 2, 3, 4, 5];
    return tiers
      .map((tier) => ({
        tier,
        label: WORK_TIER_LABELS[tier],
        items: filteredContacts
          .filter((c) => c.workPriorityTier === tier)
          .sort(compareByRecent),
      }))
      .filter((group) => group.items.length > 0);
  }, [filteredContacts]);

  const totalPendingCount = useMemo(
    () =>
      contacts.filter((c) => c.assignmentStatus === CoordinatorAssignmentStatus.PENDING_CLAIM)
        .length,
    [contacts]
  );

  const mentionableItems = useMemo<MentionableItem[]>(() => {
    if (!selectedContact) return [];
    if (selectedContact.actorType === 'COORDINATOR') return [];

    const matchingJobs =
      selectedContact.actorType === 'CUSTOMER'
        ? jobs.filter((j) => j.bookingId && selectedContact.activeBookingId === j.bookingId)
        : jobs.filter((j) => j.assignedStaffId === selectedContact.actorId);

    const source = matchingJobs.length > 0 ? matchingJobs : jobs.slice(0, 10);
    return source.slice(0, 12).map((j) => ({
      refType: ChatRefType.JOB,
      refId: j.id,
      title: `Job ${j.id.slice(0, 8)}`,
      subtitle: j.scheduledAt
        ? `Lịch: ${new Date(j.scheduledAt).toLocaleString('vi-VN')}`
        : `Booking ${j.bookingId.slice(0, 8)}`,
      status: j.status,
    }));
  }, [selectedContact, jobs]);

  const renderContactRow = (contact: CoordinatorInboxContactDTO) => {
    const isActive = contact.contactKey === selectedContactKey;
    const isPending = contact.assignmentStatus === CoordinatorAssignmentStatus.PENDING_CLAIM;
    const actorMeta = ACTOR_TAG_META[contact.actorType];
    const avatarClass =
      contact.actorType === 'CUSTOMER'
        ? styles.avatarCustomer
        : contact.actorType === 'STAFF'
          ? styles.avatarStaff
          : styles.avatarCoordinator;

    return (
      <button
        key={contact.contactKey}
        type="button"
        onClick={() => void handleSelectContact(contact)}
        className={`${styles.contactRow} ${isActive ? styles.contactRowActive : ''}`.trim()}
      >
        <div className={`${styles.avatarWrap} ${avatarClass}`}>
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
            className={`${styles.onlineDot} ${!contact.isOnline ? styles.offlineDot : ''}`.trim()}
            aria-label={contact.isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}
          />
        </div>

        <div className={styles.contactBody}>
          <div className={styles.contactTopLine}>
            <span className={styles.contactName}>{contact.displayName}</span>
            <span className={styles.contactTime}>{formatCompactTime(contact.lastMessageAt)}</span>
          </div>

          <div className={styles.contactMetaLine}>
            <Tag color={actorMeta.color} style={{ marginInlineEnd: 0, fontSize: 11 }}>
              {actorMeta.label}
            </Tag>
            <Tag
              color={isPending ? 'gold' : contact.workPriorityTier === 1 ? 'red' : 'default'}
              style={{ marginInlineEnd: 0, fontSize: 11 }}
            >
              {contact.workStatusLabel}
            </Tag>
          </div>

          <div className={styles.contactPreviewLine}>
            <span
              className={`${styles.contactPreview} ${
                contact.unreadCount > 0 ? styles.contactPreviewUnread : ''
              }`.trim()}
            >
              {contact.lastMessagePreview ||
                (contact.roomId ? 'Chưa có tin nhắn' : 'Nhấn để bắt đầu trò chuyện')}
            </span>

            {isPending && contact.roomId ? (
              <Button
                size="small"
                variant="primary"
                disabled={actingAssignment}
                onClick={(e) => void handleClaimPending(contact.roomId!, contact.contactKey, e)}
              >
                Nhận
              </Button>
            ) : contact.unreadCount > 0 ? (
              <Badge count={contact.unreadCount} size="small" />
            ) : null}
          </div>
        </div>
      </button>
    );
  };

  const hasCustomFilter = sortMode !== 'recent' || filterChip !== 'all';

  const filterMenuItems: MenuProps['items'] = [
    {
      type: 'group',
      label: 'Sắp xếp',
      children: [
        {
          key: 'sort:recent',
          label: 'Tin nhắn mới nhất',
          icon: sortMode === 'recent' ? <Check size={14} aria-hidden="true" /> : <span className={styles.menuIconSpacer} />,
          onClick: () => setSortMode('recent'),
        },
        {
          key: 'sort:work_status',
          label: 'Theo công việc',
          icon: sortMode === 'work_status' ? <Check size={14} aria-hidden="true" /> : <span className={styles.menuIconSpacer} />,
          onClick: () => setSortMode('work_status'),
        },
      ],
    },
    {
      type: 'divider',
    },
    {
      type: 'group',
      label: 'Lọc liên lạc',
      children: (
        [
          { key: 'all', label: 'Tất cả' },
          {
            key: 'pending',
            label: totalPendingCount > 0 ? `Chờ nhận (${totalPendingCount})` : 'Chờ nhận',
          },
          { key: 'customer', label: 'Khách hàng' },
          { key: 'internal', label: 'Nội bộ' },
        ] as Array<{ key: InboxFilterChip; label: string }>
      ).map((chip) => ({
        key: `filter:${chip.key}`,
        label: chip.label,
        icon: filterChip === chip.key ? <Check size={14} aria-hidden="true" /> : <span className={styles.menuIconSpacer} />,
        onClick: () => setFilterChip(chip.key),
      })),
    },
  ];

  return (
    <div
      className={`${styles.inboxContainer} ${
        utilityDrawerOpen ? styles.inboxContainerDrawerOpen : ''
      }`.trim()}
      data-testid="coordinator-inbox-view"
    >
      {/* Left Sidebar: Contact List */}
      <aside
        className={`${styles.sidebarPane} ${selectedContact ? styles.mobileHidden : ''}`.trim()}
      >
        <div className={styles.sidebarHeader}>
          <div className={styles.sidebarTitleRow}>
            <h2 className={styles.sidebarTitle}>Hộp thư liên lạc</h2>
            <Button
              size="small"
              variant="secondary"
              onClick={() => void loadInbox()}
              disabled={loading}
              aria-label="Làm mới hộp thư"
            >
              <RefreshCw size={14} />
            </Button>
          </div>

          <div className={styles.searchFilterRow}>
            <Input.Search
              className={styles.searchInput}
              placeholder="Tìm khách hàng, nhân viên, trạng thái..."
              allowClear
              size="small"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />

            <Dropdown menu={{ items: filterMenuItems }} trigger={['click']} placement="bottomRight">
              <button
                type="button"
                className={`${styles.filterDropdownBtn} ${
                  hasCustomFilter ? styles.filterDropdownBtnActive : ''
                }`.trim()}
                aria-label="Bộ lọc và sắp xếp hộp thư"
                title="Bộ lọc & sắp xếp"
              >
                <SlidersHorizontal size={14} aria-hidden="true" />
                {hasCustomFilter ? <span className={styles.filterActiveDot} aria-hidden="true" /> : null}
              </button>
            </Dropdown>
          </div>
        </div>

        <div className={styles.contactListScroll}>
          {loading ? (
            <div style={{ padding: 32, textAlign: 'center' }}>
              <Spin tip="Đang tải hộp thư..." />
            </div>
          ) : filteredContacts.length === 0 ? (
            <div style={{ padding: 24 }}>
              <Empty description="Không tìm thấy liên lạc phù hợp" />
            </div>
          ) : sortMode === 'recent' ? (
            <>
              {pendingContacts.length > 0 && (
                <div>
                  <div className={styles.sectionHeader}>
                    <button
                      type="button"
                      className={styles.sectionHeaderButton}
                      onClick={() => setPendingCollapsed((prev) => !prev)}
                    >
                      <span>Chờ tiếp nhận ({pendingContacts.length})</span>
                      {pendingCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                    </button>
                  </div>
                  {!pendingCollapsed && pendingContacts.map(renderContactRow)}
                </div>
              )}

              {recentMainContacts.length > 0 && (
                <div>
                  {pendingContacts.length > 0 && (
                    <div className={styles.sectionHeader}>
                      <span>Hội thoại ({recentMainContacts.length})</span>
                    </div>
                  )}
                  {recentMainContacts.map(renderContactRow)}
                </div>
              )}
            </>
          ) : (
            groupedByWorkTier.map((group) => (
              <div key={group.tier}>
                <div className={styles.sectionHeader}>
                  <span>
                    {group.label} ({group.items.length})
                  </span>
                </div>
                {group.items.map(renderContactRow)}
              </div>
            ))
          )}
        </div>
      </aside>

      {/* Right Pane: Chat Conversation */}
      <section
        className={`${styles.chatPane} ${!selectedContact ? styles.mobileHidden : ''}`.trim()}
      >
        {!selectedContact ? (
          <div className={styles.chatContentRow}>
            <div className={styles.chatRoomMount}>
              <div className={styles.emptyPane}>
                <Empty
                  image={<MessageSquare size={40} color="#94a3b8" />}
                  description="Chọn một khách hàng, nhân viên hoặc điều phối viên để bắt đầu trò chuyện"
                />
              </div>
            </div>
            <CoordinatorUtilityDrawerHandle
              isOpen={utilityDrawerOpen}
              onToggle={() => setDrawerOpenPersisted((prev) => !prev)}
              onOpen={() => setDrawerOpenPersisted(true)}
              onClose={() => setDrawerOpenPersisted(false)}
              buttonRef={utilityHandleRef}
            />
          </div>
        ) : (
          <>
            <header className={styles.chatHeader}>
              <div className={styles.chatHeaderLeft}>
                <Button
                  size="small"
                  variant="secondary"
                  className={styles.backButtonMobile}
                  onClick={() => setSelectedContactKey(null)}
                  aria-label="Quay lại danh sách"
                >
                  <ArrowLeft size={16} />
                </Button>

                <div className={styles.chatHeaderInfo}>
                  <div className={styles.chatHeaderTitleRow}>
                    <span
                      className={`${styles.headerPresenceDot} ${
                        selectedContact.isOnline ? styles.headerPresenceOnline : styles.headerPresenceOffline
                      }`.trim()}
                      title={selectedContact.isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}
                      aria-label={selectedContact.isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}
                    />
                    <span className={styles.chatHeaderName}>{selectedContact.displayName}</span>
                    <Tag
                      color={ACTOR_TAG_META[selectedContact.actorType].color}
                      className={styles.chatHeaderDesktopTag}
                    >
                      {ACTOR_TAG_META[selectedContact.actorType].label}
                    </Tag>
                    <Tag
                      color={selectedContact.isOnline ? 'green' : 'default'}
                      className={styles.chatHeaderDesktopTag}
                    >
                      {selectedContact.isOnline ? 'Trực tuyến' : 'Ngoại tuyến'}
                    </Tag>
                  </div>

                  <div className={styles.chatHeaderSub}>
                    <span className={styles.chatHeaderMobileRole}>
                      {ACTOR_TAG_META[selectedContact.actorType].label}
                    </span>
                    {selectedContact.phone && (
                      <span className={styles.chatHeaderMetaItem}>
                        <Phone size={11} aria-hidden="true" /> {selectedContact.phone}
                      </span>
                    )}
                    <span className={`${styles.chatHeaderMetaItem} ${styles.chatHeaderStatusText}`}>
                      <Clock size={11} aria-hidden="true" /> {selectedContact.workStatusLabel}
                    </span>
                    {selectedContact.actorType === 'COORDINATOR' &&
                      selectedContact.activeRoomCount !== null && (
                        <span>• {selectedContact.activeRoomCount} phòng khách</span>
                      )}
                  </div>
                </div>
              </div>

              <div className={styles.chatHeaderActions}>
                {selectedContact.actorType === 'CUSTOMER' &&
                  selectedContact.assignmentStatus === CoordinatorAssignmentStatus.PENDING_CLAIM &&
                  selectedContact.roomId && (
                    <Button
                      size="small"
                      variant="primary"
                      disabled={actingAssignment}
                      onClick={() =>
                        void handleClaimPending(
                          selectedContact.roomId!,
                          selectedContact.contactKey
                        )
                      }
                    >
                      <UserCheck size={14} /> Nhận hỗ trợ
                    </Button>
                  )}

                {selectedContact.actorType === 'CUSTOMER' &&
                  selectedContact.assignmentStatus === CoordinatorAssignmentStatus.ACTIVE &&
                  selectedContact.roomId && (
                    <Button
                      size="small"
                      variant="secondary"
                      disabled={actingAssignment}
                      onClick={() => void handleReleaseRoom(selectedContact.roomId!)}
                    >
                      <UserMinus size={14} /> Nhả phòng
                    </Button>
                  )}
              </div>
            </header>

            <div className={styles.chatContentRow}>
              <div className={styles.chatRoomMount}>
                {openingRoom ? (
                <div className={styles.emptyPane}>
                  <Spin tip="Đang mở phòng trò chuyện..." />
                </div>
              ) : selectedContact.actorType === 'CUSTOMER' &&
                selectedContact.assignmentStatus === CoordinatorAssignmentStatus.PENDING_CLAIM ? (
                <div className={styles.emptyPane}>
                  <Empty
                    description={
                      selectedContact.lastMessagePreview
                        ? `Khách hàng đang chờ tiếp nhận: "${selectedContact.lastMessagePreview}"`
                        : 'Khách hàng đang chờ điều phối viên tiếp nhận.'
                    }
                  >
                    {selectedContact.roomId && (
                      <Button
                        variant="primary"
                        disabled={actingAssignment}
                        onClick={() =>
                          void handleClaimPending(
                            selectedContact.roomId!,
                            selectedContact.contactKey
                          )
                        }
                      >
                        <UserCheck size={16} /> Nhận hỗ trợ ngay
                      </Button>
                    )}
                  </Empty>
                </div>
              ) : activeRoom ? (
                <ChatRoomPanel
                  key={activeRoom.id}
                  token={token}
                  room={activeRoom}
                  currentUserId={currentCoordinatorId}
                  currentSenderType={ChatSenderType.COORDINATOR}
                  isOffline={isOffline}
                  mentionableItems={mentionableItems}
                  hideRoomInfo
                  onReleaseRoom={
                    selectedContact.actorType === 'CUSTOMER'
                      ? () => void handleReleaseRoom(activeRoom.id)
                      : undefined
                  }
                />
              ) : (
                  <div className={styles.emptyPane}>
                    <Empty description="Không thể tải phòng trò chuyện" />
                  </div>
                )}
              </div>
              <CoordinatorUtilityDrawerHandle
                isOpen={utilityDrawerOpen}
                onToggle={() => setDrawerOpenPersisted((prev) => !prev)}
                onOpen={() => setDrawerOpenPersisted(true)}
                onClose={() => setDrawerOpenPersisted(false)}
                buttonRef={utilityHandleRef}
              />
            </div>
          </>
        )}
      </section>

      <CoordinatorUtilityDrawer
        isOpen={utilityDrawerOpen}
        onClose={() => setDrawerOpenPersisted(false)}
        isOffline={isOffline}
        returnFocusRef={utilityHandleRef}
      />
    </div>
  );
};
