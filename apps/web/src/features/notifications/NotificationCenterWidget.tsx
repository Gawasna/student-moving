import React, { useEffect, useState } from 'react';
import { Badge, Drawer, Empty, List, Tag, Typography } from 'antd';
import { Bell, CheckCheck } from 'lucide-react';
import type { NotificationDTO } from '@student-moving/shared';
import { Button } from '@/design-system';
import { connectRealtimeSocket } from '../chat/chat.service';
import { notificationService } from './notification.service';

const { Text } = Typography;

interface NotificationCenterWidgetProps {
  token: string;
}

export const NotificationCenterWidget: React.FC<NotificationCenterWidgetProps> = ({ token }) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationDTO[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadNotifications = async () => {
    try {
      const data = await notificationService.list(token, 30);
      setItems(data.items);
      setUnreadCount(data.unreadCount);
    } catch {
      // Ignore transient network failures
    }
  };

  useEffect(() => {
    void loadNotifications();
    void notificationService.registerDevicePush(token);

    const socket = connectRealtimeSocket(token);
    const onNewNotification = (n: NotificationDTO) => {
      setItems((prev) => [n, ...prev]);
      setUnreadCount((c) => c + 1);
    };
    socket.on('notification:new', onNewNotification);
    return () => {
      socket.off('notification:new', onNewNotification);
    };
  }, [token]);

  const handleMarkRead = async (id: string) => {
    await notificationService.markAsRead(token, id);
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, isRead: true } : item)));
    setUnreadCount((c) => Math.max(0, c - 1));
  };

  const handleMarkAllRead = async () => {
    await notificationService.markAllAsRead(token);
    setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
    setUnreadCount(0);
  };

  return (
    <>
      <Badge count={unreadCount} size="small">
        <Button
          variant="secondary"
          size="small"
          onClick={() => {
            setOpen(true);
            void loadNotifications();
          }}
          aria-label="Thông báo"
        >
          <Bell size={16} />
        </Button>
      </Badge>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        title="Thông báo"
        size={380}
        extra={
          unreadCount > 0 && (
            <Button size="small" variant="secondary" onClick={() => void handleMarkAllRead()}>
              <CheckCheck size={14} /> Đọc tất cả
            </Button>
          )
        }
      >
        {items.length === 0 ? (
          <Empty description="Chưa có thông báo nào" />
        ) : (
          <List
            dataSource={items}
            renderItem={(item) => (
              <List.Item
                onClick={() => {
                  if (!item.isRead) void handleMarkRead(item.id);
                }}
                style={{
                  cursor: 'pointer',
                  backgroundColor: item.isRead ? 'transparent' : 'var(--ds-color-bg-canvas)',
                  padding: '10px 12px',
                  borderRadius: 8,
                  marginBottom: 8,
                }}
              >
                <List.Item.Meta
                  title={
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <Text strong={!item.isRead}>{item.title}</Text>
                      {!item.isRead && <Tag color="blue">Mới</Tag>}
                    </div>
                  }
                  description={
                    <div>
                      <div>{item.body}</div>
                      <div style={{ fontSize: 11, color: 'var(--ds-color-text-secondary)', marginTop: 4 }}>
                        {new Date(item.createdAt).toLocaleString('vi-VN')}
                      </div>
                    </div>
                  }
                />
              </List.Item>
            )}
          />
        )}
      </Drawer>
    </>
  );
};
