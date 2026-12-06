import React, { useEffect, useState } from 'react';
import { Card, Empty, List, Tag, Typography, message } from 'antd';
import { MessageSquare, RefreshCw, UserCheck } from 'lucide-react';
import type { ChatRoomDTO, CoordinatorQueueItemDTO } from '@student-moving/shared';
import { Button } from '@/design-system';
import { chatService, connectRealtimeSocket } from './chat.service';

const { Text } = Typography;

interface CoordinatorQueuePanelProps {
  token: string;
  onSelectRoom: (room: ChatRoomDTO) => void;
}

export const CoordinatorQueuePanel: React.FC<CoordinatorQueuePanelProps> = ({
  token,
  onSelectRoom,
}) => {
  const [queue, setQueue] = useState<CoordinatorQueueItemDTO[]>([]);
  const [activeRooms, setActiveRooms] = useState<ChatRoomDTO[]>([]);
  const [loading, setLoading] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const [q, rooms] = await Promise.all([
        chatService.listCoordinatorQueue(token),
        chatService.listRooms(token),
      ]);
      setQueue(q);
      setActiveRooms(rooms);
    } catch (err) {
      message.error((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    const socket = connectRealtimeSocket(token);
    const onQueueUpdate = () => {
      void loadData();
    };
    socket.on('coordinator:queue_updated', onQueueUpdate);
    return () => {
      socket.off('coordinator:queue_updated', onQueueUpdate);
    };
  }, [token]);

  const handleClaim = async (roomId: string) => {
    setClaimingId(roomId);
    try {
      await chatService.claimRoom(token, roomId);
      message.success('Đã tiếp nhận phòng chat.');
      await loadData();
    } catch (err) {
      message.error((err as Error).message);
    } finally {
      setClaimingId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card
        size="small"
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <UserCheck size={16} /> Hàng đợi chờ Claim ({queue.length})
          </span>
        }
        extra={
          <Button size="small" variant="secondary" onClick={() => void loadData()} disabled={loading}>
            <RefreshCw size={14} /> Làm mới
          </Button>
        }
      >
        {queue.length === 0 ? (
          <Empty description="Không có khách hàng nào đang chờ tiếp nhận" />
        ) : (
          <List
            dataSource={queue}
            renderItem={(item) => (
              <List.Item
                actions={[
                  <Button
                    key="claim"
                    size="small"
                    variant="primary"
                    disabled={claimingId === item.roomId}
                    onClick={() => void handleClaim(item.roomId)}
                  >
                    Nhận phòng
                  </Button>,
                ]}
              >
                <List.Item.Meta
                  title={
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <Text strong>{item.customerName}</Text>
                      <Tag color="gold">Ưu tiên: {item.priorityScore}</Tag>
                    </span>
                  }
                  description={item.lastMessagePreview || 'Khách vừa mở phòng hỗ trợ'}
                />
              </List.Item>
            )}
          />
        )}
      </Card>

      <Card
        size="small"
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <MessageSquare size={16} /> Phòng đang phụ trách ({activeRooms.length})
          </span>
        }
      >
        {activeRooms.length === 0 ? (
          <Empty description="Bạn chưa phụ trách phòng chat nào" />
        ) : (
          <List
            dataSource={activeRooms}
            renderItem={(room) => (
              <List.Item
                actions={[
                  <Button
                    key="open"
                    size="small"
                    variant="secondary"
                    onClick={() => onSelectRoom(room)}
                  >
                    Mở chat
                  </Button>,
                ]}
              >
                <List.Item.Meta
                  title={room.customerName || room.customerId}
                  description={`Cập nhật: ${new Date(room.updatedAt).toLocaleString('vi-VN')}`}
                />
              </List.Item>
            )}
          />
        )}
      </Card>
    </div>
  );
};
