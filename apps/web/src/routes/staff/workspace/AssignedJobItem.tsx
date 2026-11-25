import React from 'react';
import {
  ArrowRight,
  Clock,
  MapPin,
  Package,
  Phone,
  User,
} from 'lucide-react';
import { JobModel, JobStatus, SyncStatus } from '@student-moving/shared';
import { Button, StatusBadge } from '@/design-system';
import styles from './StaffWorkspace.module.css';

export interface AssignedJobItemProps {
  job: JobModel;
  onSelectJob: (jobId: string) => void;
  isOffline: boolean;
}

export const AssignedJobItem: React.FC<AssignedJobItemProps> = ({
  job,
  onSelectJob,
  isOffline,
}) => {
  const pickupAddress = job.booking?.pickupAddress || 'Chưa cập nhật địa chỉ đón';
  const dropoffAddress = job.booking?.dropoffAddress || 'Chưa cập nhật địa chỉ giao';
  const customerName = job.booking?.customer?.displayName || 'Khách hàng sinh viên';
  const customerPhone = job.booking?.customer?.phone || '0901234567';
  const itemCount = job.items?.length || 0;

  const formatSchedule = (isoString?: string | null) => {
    if (!isoString) return 'Hôm nay';
    try {
      const date = new Date(isoString);
      const timePart = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      const datePart = date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
      return `${timePart} · ${datePart}`;
    } catch {
      return isoString;
    }
  };

  const scheduleText = formatSchedule(job.scheduledAt || job.booking?.preferredTime);

  return (
    <article className={styles.jobCard}>
      <div className={styles.cardHeader}>
        <div className={styles.jobMetaLeft}>
          <span className={styles.jobCode}>#{job.id.slice(0, 8)}</span>
          <StatusBadge status={job.status} />
        </div>
        <div className={styles.cardBadges}>
          <StatusBadge
            status={
              (job as JobModel & { localSyncStatus?: SyncStatus }).localSyncStatus ??
              (isOffline ? SyncStatus.LOCAL : SyncStatus.SYNCED)
            }
          />
        </div>
      </div>

      <div className={styles.routeSection}>
        <div className={`${styles.routePoint} ${styles.pickupPoint}`}>
          <MapPin size={16} className={styles.routePointIcon} aria-hidden="true" />
          <span className={styles.pointLabel}>Đón:</span>
          <span className={styles.pointAddress}>{pickupAddress}</span>
        </div>
        <div className={`${styles.routePoint} ${styles.dropoffPoint}`}>
          <MapPin size={16} className={styles.routePointIcon} aria-hidden="true" />
          <span className={styles.pointLabel}>Giao:</span>
          <span className={styles.pointAddress}>{dropoffAddress}</span>
        </div>
      </div>

      <div className={styles.detailsGrid}>
        <div className={styles.detailItem}>
          <Clock size={15} className={styles.detailIcon} aria-hidden="true" />
          <span>
            Thời gian: <strong>{scheduleText}</strong>
          </span>
        </div>

        <div className={styles.detailItem}>
          <Package size={15} className={styles.detailIcon} aria-hidden="true" />
          <span>
            Kiểm kê: <strong>{itemCount > 0 ? `${itemCount} món đồ` : 'Chưa kiểm đếm'}</strong>
          </span>
        </div>

        <div className={styles.detailItem}>
          <User size={15} className={styles.detailIcon} aria-hidden="true" />
          <span>
            <strong>{customerName}</strong> · {customerPhone}
          </span>
        </div>
      </div>

      <div className={styles.cardFooter}>
        <Button
          variant="secondary"
          touchSize="field"
          href={`tel:${customerPhone}`}
          className={styles.callButton}
          icon={<Phone size={17} aria-hidden="true" />}
          aria-label={`Gọi khách hàng ${customerName} số ${customerPhone}`}
        >
          Gọi {customerPhone}
        </Button>

        <Button
          variant="primary"
          touchSize="field"
          className={styles.executeButton}
          onClick={() => onSelectJob(job.id)}
          icon={<ArrowRight size={17} aria-hidden="true" />}
        >
          {job.status === JobStatus.IN_PROGRESS ? 'Tiếp tục thực hiện' : 'Thực hiện công việc'}
        </Button>
      </div>
    </article>
  );
};
