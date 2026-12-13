import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  HardDrive,
  HelpCircle,
  type LucideIcon,
  PackageCheck,
  PlayCircle,
  RefreshCw,
  Truck,
  UploadCloud,
  UserCheck,
  UserX,
  XCircle,
} from 'lucide-react';
import {
  BookingStatus,
  ItemCondition,
  JobStatus,
  StaffStatus,
  SyncStatus,
} from '@student-moving/shared';
import styles from './StatusBadge.module.css';

export type DomainStatus =
  | JobStatus
  | BookingStatus
  | SyncStatus
  | ItemCondition
  | StaffStatus
  | 'CONFLICT'
  | string;

export interface StatusBadgeProps {
  status: DomainStatus;
  label?: string;
  showCode?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

type BadgeTone = 'neutral' | 'info' | 'warning' | 'success' | 'danger' | 'offline';

interface BadgeSpec {
  tone: BadgeTone;
  text: string;
  code: string;
  Icon: LucideIcon;
  spin?: boolean;
}

function resolveBadgeSpec(status: DomainStatus, customLabel?: string): BadgeSpec {
  switch (status) {
    // Job Statuses
    case JobStatus.ASSIGNED:
      return { tone: 'neutral', text: customLabel || 'Đã giao', code: 'Assigned', Icon: Clock };
    case JobStatus.IN_PROGRESS:
      return { tone: 'info', text: customLabel || 'Đang thực hiện', code: 'In Progress', Icon: PlayCircle };
    case JobStatus.PICKUP_COMPLETED:
      return { tone: 'info', text: customLabel || 'Đã lấy đồ', code: 'Pickup Done', Icon: PackageCheck };
    case JobStatus.IN_TRANSIT:
      return { tone: 'info', text: customLabel || 'Đang chuyển', code: 'In Transit', Icon: Truck };
    case JobStatus.DELIVERY_INSPECTION:
      return { tone: 'warning', text: customLabel || 'Đang bàn giao', code: 'Delivery', Icon: ClipboardCheck };
    case JobStatus.COMPLETED:
      return { tone: 'success', text: customLabel || 'Hoàn tất', code: 'Completed', Icon: CheckCircle2 };
    case JobStatus.DISPUTED:
      return { tone: 'danger', text: customLabel || 'Đang khiếu nại', code: 'Disputed', Icon: AlertTriangle };
    case JobStatus.CLIENT_CONFIRMED:
      return { tone: 'success', text: customLabel || 'Khách đã xác nhận', code: 'Client Confirmed', Icon: CheckCircle2 };
    case JobStatus.CLOSED:
      return { tone: 'neutral', text: customLabel || 'Đã chốt đóng', code: 'Closed', Icon: PackageCheck };
    case JobStatus.ABANDONED:
      return { tone: 'danger', text: customLabel || 'Đã hủy', code: 'Abandoned', Icon: XCircle };

    // Booking Statuses
    case BookingStatus.CREATED:
      return { tone: 'neutral', text: customLabel || 'Mới tạo', code: 'Created', Icon: Clock };
    case BookingStatus.PENDING_CUSTOMER_CONFIRM:
      return { tone: 'warning', text: customLabel || 'Chờ khách xác nhận', code: 'Pending Confirm', Icon: Clock };
    case BookingStatus.CONFIRMED:
      return { tone: 'info', text: customLabel || 'Đã xác nhận', code: 'Confirmed', Icon: CheckCircle2 };
    case BookingStatus.CANCELLED:
      return { tone: 'danger', text: customLabel || 'Đã hủy', code: 'Cancelled', Icon: XCircle };
    case BookingStatus.CONVERTED:
      return { tone: 'success', text: customLabel || 'Đã tạo Job', code: 'Converted', Icon: PackageCheck };

    // Sync Statuses
    case SyncStatus.LOCAL:
      return { tone: 'offline', text: customLabel || 'Lưu cục bộ', code: 'Local', Icon: HardDrive };
    case SyncStatus.PENDING_SYNC:
      return { tone: 'warning', text: customLabel || 'Chờ đồng bộ', code: 'Pending Sync', Icon: UploadCloud };
    case SyncStatus.SYNCING:
      return { tone: 'info', text: customLabel || 'Đang đồng bộ', code: 'Syncing', Icon: RefreshCw, spin: true };
    case SyncStatus.SYNCED:
      return { tone: 'success', text: customLabel || 'Đã đồng bộ', code: 'Synced', Icon: CheckCircle2 };
    case SyncStatus.FAILED:
      return { tone: 'danger', text: customLabel || 'Đồng bộ lỗi', code: 'Failed', Icon: XCircle };
    case SyncStatus.PENDING_RETRY:
      return { tone: 'warning', text: customLabel || 'Chờ thử lại', code: 'Retrying', Icon: RefreshCw };
    case SyncStatus.CONFLICT:
      return { tone: 'danger', text: customLabel || 'Xung đột dữ liệu', code: 'Conflict', Icon: AlertTriangle };

    // Item Condition
    case ItemCondition.GOOD:
      return { tone: 'success', text: customLabel || 'Tốt', code: 'Good', Icon: CheckCircle2 };
    case ItemCondition.MINOR_DAMAGE:
      return { tone: 'warning', text: customLabel || 'Trầy xước', code: 'Minor Damage', Icon: AlertTriangle };
    case ItemCondition.DAMAGED:
      return { tone: 'danger', text: customLabel || 'Hư hại', code: 'Damaged', Icon: XCircle };
    case ItemCondition.UNKNOWN:
      return { tone: 'neutral', text: customLabel || 'Chưa rõ', code: 'Unknown', Icon: HelpCircle };

    // Staff Status
    case StaffStatus.ACTIVE:
      return { tone: 'success', text: customLabel || 'Hoạt động', code: 'Active', Icon: UserCheck };
    case StaffStatus.INACTIVE:
      return { tone: 'neutral', text: customLabel || 'Nghỉ', code: 'Inactive', Icon: UserX };

    // Presence Status
    case 'ONLINE':
      return { tone: 'success', text: customLabel || 'Trực tuyến', code: 'Online', Icon: UserCheck };
    case 'AWAY':
      return { tone: 'warning', text: customLabel || 'Rời ứng dụng', code: 'Away', Icon: Clock };
    case 'OFFLINE':
      return { tone: 'offline', text: customLabel || 'Ngoại tuyến', code: 'Offline', Icon: UserX };

    default:
      return { tone: 'neutral', text: customLabel || String(status), code: String(status), Icon: HelpCircle };
  }
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  label,
  showCode = false,
  className = '',
  style,
}) => {
  const { tone, text, code, Icon, spin } = resolveBadgeSpec(status, label);
  const displayLabel = showCode && !label ? `${text} (${code})` : text;

  return (
    <span
      className={`${styles.badge} ${styles[tone]} ${className}`.trim()}
      style={style}
    >
      <Icon
        size={13}
        className={`${styles.icon} ${spin ? styles.spin : ''}`.trim()}
        aria-hidden={true}
      />
      <span>{displayLabel}</span>
    </span>
  );
};
