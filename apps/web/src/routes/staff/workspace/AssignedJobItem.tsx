import React from 'react';
import {
  ArrowRight,
  Clock,
  Navigation,
  Package,
  Phone,
  User,
} from 'lucide-react';
import { JobModel, SyncStatus } from '@student-moving/shared';
import { Button, StatusBadge } from '@/design-system';
import {
  formatJobSchedule,
  getNextStepHint,
  getPrimaryDestination,
  isActiveJobStatus,
  isCompletedJobStatus,
} from './jobQuickHelpers';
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
  const customerPhone = job.booking?.customer?.phone || '';
  const itemCount = job.items?.length || 0;
  const scheduleText = formatJobSchedule(job.scheduledAt || job.booking?.preferredTime);
  const { directionsUrl } = getPrimaryDestination(job);

  const localSyncStatus =
    (job as JobModel & { localSyncStatus?: SyncStatus }).localSyncStatus ??
    (isOffline ? SyncStatus.LOCAL : SyncStatus.SYNCED);

  const showSyncBadge = localSyncStatus !== SyncStatus.SYNCED;
  const isActive = isActiveJobStatus(job.status);
  const isCompleted = isCompletedJobStatus(job.status);

  const ctaLabel = isActive
    ? 'Tiếp tục'
    : isCompleted
      ? 'Xem lại'
      : 'Thực hiện';

  return (
    <article
      className={`${styles.jobCard} ${isActive ? styles.jobCardActive : ''}`.trim()}
    >
      <div className={styles.cardHeader}>
        <div className={styles.jobMetaLeft}>
          <span className={styles.jobCode}>#{job.id.slice(0, 8)}</span>
          <StatusBadge status={job.status} />
          <span className={styles.stepHintInline}>{getNextStepHint(job.status)}</span>
        </div>

        {showSyncBadge ? (
          <div className={styles.cardBadges}>
            <StatusBadge status={localSyncStatus} />
          </div>
        ) : null}
      </div>

      <div className={styles.routeTimeline}>
        <div className={styles.routeStop}>
          <span className={`${styles.routeDot} ${styles.routeDotPickup}`} aria-hidden="true" />
          <span className={styles.pointLabel}>Đón</span>
          <span className={styles.pointAddress}>{pickupAddress}</span>
        </div>

        <div className={styles.routeStop}>
          <span className={`${styles.routeDot} ${styles.routeDotDropoff}`} aria-hidden="true" />
          <span className={styles.pointLabel}>Giao</span>
          <span className={styles.pointAddress}>{dropoffAddress}</span>
        </div>
      </div>

      <div className={styles.metaStrip}>
        <span className={styles.metaChip}>
          <Clock size={14} className={styles.detailIcon} aria-hidden="true" />
          <strong>{scheduleText}</strong>
        </span>

        <span className={styles.metaChip}>
          <User size={14} className={styles.detailIcon} aria-hidden="true" />
          <span>{customerName}</span>
        </span>

        <span className={styles.metaChip}>
          <Package size={14} className={styles.detailIcon} aria-hidden="true" />
          <span>{itemCount > 0 ? `${itemCount} món` : 'Chưa kiểm'}</span>
        </span>
      </div>

      <div className={styles.quickActionBar}>
        {customerPhone ? (
          <Button
            variant="secondary"
            touchSize="field"
            href={`tel:${customerPhone}`}
            className={styles.quickIconButton}
            icon={<Phone size={17} aria-hidden="true" />}
            aria-label={`Gọi khách hàng ${customerName} số ${customerPhone}`}
            title={`Gọi ${customerPhone}`}
          >
            <span className={styles.quickActionLabel}>Gọi</span>
          </Button>
        ) : null}

        {directionsUrl ? (
          <Button
            variant="secondary"
            touchSize="field"
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={styles.quickIconButton}
            icon={<Navigation size={17} aria-hidden="true" />}
            aria-label={`Mở chỉ đường cho đơn ${job.id.slice(0, 8)}`}
            title="Mở bản đồ chỉ đường"
          >
            <span className={styles.quickActionLabel}>Chỉ đường</span>
          </Button>
        ) : null}

        <Button
          variant={isActive ? 'accent' : 'primary'}
          touchSize="field"
          className={styles.executeButton}
          onClick={() => onSelectJob(job.id)}
          icon={<ArrowRight size={17} aria-hidden="true" />}
        >
          {ctaLabel}
        </Button>
      </div>
    </article>
  );
};
