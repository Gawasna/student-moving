import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Badge, Empty, Input, Spin } from 'antd';
import { ArrowLeft, MessageSquare, RefreshCw, Search } from 'lucide-react';
import {
  ChatRefType,
  ChatSenderType,
  type ChatMessageDTO,
  type ChatRoomDTO,
  type JobModel,
} from '@student-moving/shared';
import { Button } from '@/design-system';
import { chatService, connectRealtimeSocket } from '../../../features/chat/chat.service';
import { ChatRoomPanel } from '../../../features/chat/ChatRoomPanel';
import type { MentionableItem } from '../../../features/chat/MentionCardPicker';
import styles from './StaffWorkspace.module.css';

export interface StaffInboxViewProps {
  token: string;
  staffId: string;
  isOffline: boolean;
  jobs?: JobModel[];
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'HT';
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

function getRoomDisplayName(room: ChatRoomDTO, staffId: string): string {
  if (room.customerName) return room.customerName;
  const activeCoord = room.activeAssignment?.coordinatorName;
  if (activeCoord && room.activeAssignment?.coordinatorId !== staffId) {
    return activeCoord;
  }
  return room.roomType === 'INTERNAL_DIRECT' ? 'Điều phối viên' : `Phòng #${room.id.slice(0, 6)}`;
}

export const StaffInboxView: React.FC<StaffInboxViewProps> = ({
  token,
  staffId,
  isOffline,
  jobs = [],
}) => {
  const [rooms, setRooms] = useState<ChatRoomDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);

  const loadRooms = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const data = await chatService.listRooms(token);
      setRooms(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách hộp thư.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  useEffect(() => {
    if (!token || isOffline) return;
    const socket = connectRealtimeSocket(token);

    const handleIncomingMessage = (msg: ChatMessageDTO) => {
      setRooms((prev) => {
        const exists = prev.some((r) => r.id === msg.roomId);
        if (!exists) {
          void loadRooms();
          return prev;
        }
        return prev
          .map((r) =>
            r.id === msg.roomId
              ? {
                  ...r,
                  lastMessageAt: msg.createdAt,
                  lastMessagePreview: msg.content,
                  unreadCount:
                    selectedRoomId === r.id || msg.senderId === staffId
                      ? 0
                      : (r.unreadCount ?? 0) + 1,
                }
              : r
          )
          .sort((a, b) => {
            const tA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
            const tB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
            return tB - tA;
          });
      });
    };

    socket.on('chat:message', handleIncomingMessage);
    return () => {
      socket.off('chat:message', handleIncomingMessage);
    };
  }, [token, isOffline, staffId, selectedRoomId, loadRooms]);

  const selectedRoom = useMemo(
    () => rooms.find((r) => r.id === selectedRoomId) ?? null,
    [rooms, selectedRoomId]
  );

  const filteredRooms = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rooms;
    return rooms.filter((room) => {
      const title = getRoomDisplayName(room, staffId).toLowerCase();
      const preview = (room.lastMessagePreview || '').toLowerCase();
      return title.includes(q) || preview.includes(q) || room.id.toLowerCase().includes(q);
    });
  }, [rooms, search, staffId]);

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

  const handleSelectRoom = (roomId: string) => {
    setSelectedRoomId(roomId);
    setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, unreadCount: 0 } : r)));
  };

  return (
    <div className={styles.inboxShell} data-has-selection={Boolean(selectedRoom)}>
      <aside className={styles.inboxListPane} aria-label="Danh sách cuộc trò chuyện">
        <div className={styles.inboxToolbar}>
          <Input
            prefix={<Search size={15} className={styles.searchIcon} aria-hidden="true" />}
            placeholder="Tìm cuộc trò chuyện..."
            aria-label="Tìm kiếm hộp thư"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            allowClear
            size="middle"
            className={styles.searchInput}
          />
          <Button
            variant="secondary"
            touchSize="field"
            className={styles.inboxRefreshBtn}
            onClick={() => void loadRooms()}
            disabled={loading || isOffline}
            icon={<RefreshCw size={16} className={loading ? styles.spinIcon : undefined} aria-hidden="true" />}
            aria-label="Làm mới hộp thư"
          />
        </div>

        <div className={styles.inboxRoomList}>
          {loading ? (
            <div className={styles.inboxCenterState}>
              <Spin size="small" />
              <span>Đang tải hộp thư...</span>
            </div>
          ) : error ? (
            <div className={styles.inboxCenterState}>
              <Empty description={error} image={Empty.PRESENTED_IMAGE_SIMPLE} />
              <Button variant="secondary" onClick={() => void loadRooms()}>
                Thử lại
              </Button>
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className={styles.inboxCenterState}>
              <Empty
                description={
                  search.trim()
                    ? 'Không tìm thấy cuộc trò chuyện phù hợp'
                    : 'Chưa có cuộc trò chuyện nào'
                }
                image={Empty.PRESENTED_IMAGE_SIMPLE}
              />
            </div>
          ) : (
            filteredRooms.map((room) => {
              const title = getRoomDisplayName(room, staffId);
              const isSelected = room.id === selectedRoomId;
              const unread = room.unreadCount ?? 0;

              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => handleSelectRoom(room.id)}
                  className={`${styles.inboxRoomItem} ${
                    isSelected ? styles.inboxRoomItemActive : ''
                  }`.trim()}
                >
                  <span className={styles.inboxAvatar} aria-hidden="true">
                    {getInitials(title)}
                  </span>
                  <div className={styles.inboxRoomMeta}>
                    <div className={styles.inboxRoomTop}>
                      <span className={styles.inboxRoomTitle}>{title}</span>
                      <span className={styles.inboxRoomTime}>
                        {formatCompactTime(room.lastMessageAt)}
                      </span>
                    </div>
                    <div className={styles.inboxRoomBottom}>
                      <span className={styles.inboxRoomPreview}>
                        {room.lastMessagePreview || 'Bắt đầu trao đổi...'}
                      </span>
                      {unread > 0 ? <Badge count={unread} size="small" /> : null}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      <section className={styles.inboxChatPane} aria-label="Nội dung trò chuyện">
        {selectedRoom ? (
          <>
            <div className={styles.inboxChatHeader}>
              <button
                type="button"
                className={styles.inboxBackBtn}
                onClick={() => setSelectedRoomId(null)}
                aria-label="Quay lại danh sách hộp thư"
              >
                <ArrowLeft size={17} aria-hidden="true" />
              </button>
              <div className={styles.inboxChatHeaderInfo}>
                <span className={styles.inboxChatTitle}>
                  {getRoomDisplayName(selectedRoom, staffId)}
                </span>
                <span className={styles.inboxChatSub}>
                  {selectedRoom.roomType === 'INTERNAL_DIRECT'
                    ? 'Kênh liên lạc nội bộ'
                    : 'Hỗ trợ đơn hàng'}
                </span>
              </div>
            </div>

            <div className={styles.inboxRoomPanelWrap}>
              <ChatRoomPanel
                token={token}
                room={selectedRoom}
                currentUserId={staffId}
                currentSenderType={ChatSenderType.STAFF}
                isOffline={isOffline}
                mentionableItems={mentionableItems}
                hideRoomInfo
              />
            </div>
          </>
        ) : (
          <div className={styles.inboxEmptyChatPane}>
            <MessageSquare size={32} className={styles.detailIcon} aria-hidden="true" />
            <p className={styles.inboxEmptyTitle}>Chọn một cuộc trò chuyện</p>
            <p className={styles.inboxEmptyDesc}>
              Trao đổi trực tiếp với điều phối viên hoặc theo dõi thông tin đơn hàng.
            </p>
          </div>
        )}
      </section>
    </div>
  );
};
