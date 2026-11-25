import React from 'react';
import { Tag } from 'antd';
import {
  BookingStatus,
  JobStatus,
  SyncStatus,
  ItemCondition,
  StaffStatus,
} from '@student-moving/shared';

export type DomainStatus =
  | JobStatus
  | BookingStatus
  | SyncStatus
  | ItemCondition
  | StaffStatus
  | string;

export interface StatusBadgeProps {
  status: DomainStatus;
  label?: string;
  style?: React.CSSProperties;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status, label, style }) => {
  const getBadgeConfig = () => {
    switch (status) {
      // Job Statuses
      case JobStatus.ASSIGNED:
        return { color: 'default', text: label || 'Đã giao (Assigned)' };
      case JobStatus.IN_PROGRESS:
        return { color: 'processing', text: label || 'Đang thực hiện (In Progress)' };
      case JobStatus.PICKUP_COMPLETED:
        return { color: 'blue', text: label || 'Đã lấy đồ (Pickup Done)' };
      case JobStatus.IN_TRANSIT:
        return { color: 'cyan', text: label || 'Đang chuyển (In Transit)' };
      case JobStatus.DELIVERY_INSPECTION:
        return { color: 'warning', text: label || 'Đang bàn giao (Delivery)' };
      case JobStatus.COMPLETED:
        return { color: 'success', text: label || 'Hoàn tất (Completed)' };
      case JobStatus.ABANDONED:
        return { color: 'error', text: label || 'Đã hủy (Abandoned)' };

      // Booking Statuses
      case BookingStatus.CREATED:
        return { color: 'default', text: label || 'Mới tạo (Created)' };
      case BookingStatus.CONFIRMED:
        return { color: 'processing', text: label || 'Đã xác nhận (Confirmed)' };
      case BookingStatus.CANCELLED:
        return { color: 'error', text: label || 'Đã hủy (Cancelled)' };
      case BookingStatus.CONVERTED:
        return { color: 'success', text: label || 'Đã tạo Job (Converted)' };

      // Sync Statuses
      case SyncStatus.LOCAL:
        return { color: 'default', text: label || 'Lưu cục bộ (Local)' };
      case SyncStatus.PENDING_SYNC:
        return { color: 'warning', text: label || 'Chờ đồng bộ (Pending Sync)' };
      case SyncStatus.SYNCING:
        return { color: 'processing', text: label || 'Đang đồng bộ (Syncing)' };
      case SyncStatus.SYNCED:
        return { color: 'success', text: label || 'Đã đồng bộ (Synced)' };
      case SyncStatus.FAILED:
        return { color: 'error', text: label || 'Đồng bộ lỗi (Failed)' };
      case SyncStatus.PENDING_RETRY:
        return { color: 'warning', text: label || 'Chờ thử lại (Retrying)' };
      case SyncStatus.CONFLICT:
        return { color: 'magenta', text: label || 'Xung đột dữ liệu (Conflict)' };

      // Item Condition
      case ItemCondition.GOOD:
        return { color: 'success', text: label || 'Tốt (Good)' };
      case ItemCondition.MINOR_DAMAGE:
        return { color: 'warning', text: label || 'Trầy xước (Minor Damage)' };
      case ItemCondition.DAMAGED:
        return { color: 'error', text: label || 'Hư hại (Damaged)' };
      case ItemCondition.UNKNOWN:
        return { color: 'default', text: label || 'Chưa rõ (Unknown)' };

      // Staff Status
      case StaffStatus.ACTIVE:
        return { color: 'success', text: label || 'Hoạt động (Active)' };
      case StaffStatus.INACTIVE:
        return { color: 'default', text: label || 'Nghỉ (Inactive)' };

      default:
        return { color: 'default', text: label || String(status) };
    }
  };

  const { color, text } = getBadgeConfig();

  return (
    <Tag
      color={color}
      style={{
        borderRadius: 'var(--radius-sm)',
        fontSize: 'var(--font-size-caption)',
        fontWeight: 'var(--font-weight-medium)',
        padding: '0 6px',
        margin: 0,
        ...style,
      }}
    >
      {text}
    </Tag>
  );
};
