import React from 'react';
import { Drawer, List as AntdList } from 'antd';
import { SyncQueueItem } from '@student-moving/shared';
import { Button } from '../components/Button';
import { StatusBadge } from '../components/StatusBadge';
import { Text } from '../primitives/Text';
import { Stack } from '../primitives/Stack';
import { EmptyState } from './EmptyState';

export interface SyncQueueDrawerProps {
  open: boolean;
  onClose: () => void;
  queue: SyncQueueItem[];
  onRetrySync: () => void;
  isSyncing?: boolean;
}

export const SyncQueueDrawer: React.FC<SyncQueueDrawerProps> = ({
  open,
  onClose,
  queue,
  onRetrySync,
  isSyncing = false,
}) => {
  const getReadableOperationName = (type: string) => {
    switch (type) {
      case 'CHECK_IN':
        return 'Check-in điểm lấy đồ';
      case 'UPDATE_JOB_STATUS':
        return 'Cập nhật tiến độ công việc';
      case 'CREATE_ITEM':
        return 'Thêm đồ đạc kiểm kê';
      case 'UPDATE_ITEM':
        return 'Cập nhật thông tin đồ đạc';
      case 'DELETE_ITEM':
        return 'Xóa đồ đạc kiểm kê';
      case 'INSPECT_ITEM':
        return 'Ghi nhận kiểm định tình trạng';
      case 'ATTACH_EVIDENCE':
        return 'Lưu ảnh / bằng chứng hiện trường';
      case 'COMPLETE_JOB':
        return 'Xác nhận hoàn tất dịch vụ';
      default:
        return type;
    }
  };

  return (
    <Drawer
      title="Hàng đợi đồng bộ dữ liệu"
      placement="right"
      width={420}
      onClose={onClose}
      open={open}
      extra={
        <Button
          variant="primary"
          size="small"
          onClick={onRetrySync}
          loading={isSyncing}
          disabled={queue.length === 0}
        >
          Đồng bộ ngay
        </Button>
      }
    >
      <Stack gap="md">
        <Text variant="secondary" style={{ fontSize: 'var(--font-size-body-sm)' }}>
          Các thao tác được thực hiện ngoại tuyến sẽ tự động được gửi lên máy chủ khi kết nối mạng ổn định.
        </Text>

        {queue.length === 0 ? (
          <EmptyState
            title="Không có thay đổi tồn đọng"
            description="Tất cả các dữ liệu thực địa đã được lưu và đối chiếu thành công với máy chủ."
          />
        ) : (
          <AntdList
            dataSource={queue}
            renderItem={(item) => (
              <div
                key={item.operationId}
                style={{
                  padding: 'var(--space-3)',
                  borderBottom: 'var(--border-default)',
                  backgroundColor: 'var(--color-surface)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-1)' }}>
                  <Text weight="medium">{getReadableOperationName(item.type)}</Text>
                  <StatusBadge status={item.status} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text variant="caption">
                    Thời gian: {new Date(item.createdAt).toLocaleTimeString()}
                  </Text>
                  {item.retryCount > 0 && (
                    <Text variant="caption" style={{ color: 'var(--color-warning)' }}>
                      Đã thử lại {item.retryCount} lần
                    </Text>
                  )}
                </div>
                {item.errorMessage && (
                  <div style={{ marginTop: 'var(--space-1)', color: 'var(--color-danger)', fontSize: 'var(--font-size-caption)' }}>
                    {item.errorMessage}
                  </div>
                )}
              </div>
            )}
          />
        )}
      </Stack>
    </Drawer>
  );
};
