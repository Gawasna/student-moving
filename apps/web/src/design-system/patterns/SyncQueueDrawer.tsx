import React from 'react';
import { Drawer } from 'antd';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { MAX_SYNC_RETRIES, SyncQueueItem, SyncStatus } from '@student-moving/shared';
import { Button } from '../components/Button';
import { StatusBadge } from '../components/StatusBadge';
import { Text } from '../primitives/Text';
import { Stack } from '../primitives/Stack';
import { EmptyState } from './EmptyState';
import { OfflineBanner } from './OfflineBanner';
import styles from './SyncQueueDrawer.module.css';

export interface SyncQueueDrawerProps {
  open: boolean;
  onClose: () => void;
  queue: SyncQueueItem[];
  onRetrySync: () => void;
  isSyncing?: boolean;
  isOffline?: boolean;
}

function getReadableOperationName(type: string): string {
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
}

function isConflictError(item: SyncQueueItem): boolean {
  if (item.status === SyncStatus.CONFLICT) return true;
  const msg = (item.errorMessage || '').toLowerCase();
  return msg.includes('conflict') || msg.includes('version') || msg.includes('xung đột');
}

export const SyncQueueDrawer: React.FC<SyncQueueDrawerProps> = ({
  open,
  onClose,
  queue,
  onRetrySync,
  isSyncing = false,
  isOffline = false,
}) => {
  const pendingCount = queue.filter(
    (item) =>
      item.status === SyncStatus.PENDING_SYNC ||
      item.status === SyncStatus.PENDING_RETRY ||
      item.status === SyncStatus.LOCAL
  ).length;
  const failedCount = queue.filter(
    (item) => item.status === SyncStatus.FAILED || item.status === SyncStatus.CONFLICT
  ).length;
  const retryableCount = queue.filter(
    (item) =>
      item.status === SyncStatus.PENDING_SYNC ||
      item.status === SyncStatus.PENDING_RETRY ||
      item.status === SyncStatus.FAILED
  ).length;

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
          disabled={isOffline || retryableCount === 0}
          icon={<RefreshCw size={14} aria-hidden="true" />}
        >
          Đồng bộ ngay
        </Button>
      }
    >
      <Stack gap="md">
        <OfflineBanner
          isOffline={isOffline}
          message="Thiết bị đang ngoại tuyến. Dữ liệu vẫn được giữ an toàn trong hàng đợi và sẽ thử gửi lại khi có mạng."
        />

        <Text variant="secondary" className={styles.introText}>
          Các thao tác thực hiện tại hiện trường được lưu cục bộ trước và gửi theo thứ tự lên máy chủ.
        </Text>

        {queue.length > 0 ? (
          <div className={styles.summaryBar}>
            <span>Chờ gửi: <strong>{pendingCount}</strong></span>
            <span>Lỗi / Cần xử lý: <strong>{failedCount}</strong></span>
          </div>
        ) : null}

        {queue.length === 0 ? (
          <EmptyState
            title="Không có thay đổi tồn đọng"
            description="Tất cả các dữ liệu thực địa đã được lưu và đối chiếu thành công với máy chủ."
          />
        ) : (
          <ul className={styles.list} aria-label="Danh sách tác vụ chờ đồng bộ">
            {queue.map((item) => {
              const conflict = isConflictError(item);
              const badgeStatus = conflict ? SyncStatus.CONFLICT : item.status;

              return (
                <li key={item.operationId} className={styles.item}>
                  <div className={styles.itemHeader}>
                    <Text weight="medium">{getReadableOperationName(item.type)}</Text>
                    <StatusBadge status={badgeStatus} />
                  </div>

                  <div className={styles.itemMeta}>
                    <Text variant="caption">
                      Lúc {new Date(item.createdAt).toLocaleTimeString('vi-VN')}
                    </Text>
                    {item.retryCount > 0 ? (
                      <Text variant="caption" className={styles.retryText}>
                        Đã thử lại {item.retryCount}/{MAX_SYNC_RETRIES} lần
                      </Text>
                    ) : null}
                  </div>

                  {item.errorMessage ? (
                    <div className={styles.errorBox} role="alert">
                      <AlertTriangle size={14} className={styles.errorIcon} aria-hidden="true" />
                      <span>{item.errorMessage}</span>
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </Stack>
    </Drawer>
  );
};
