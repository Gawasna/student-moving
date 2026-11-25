import React from 'react';
import { Button } from 'antd';
import {
  EnvironmentOutlined,
  ClockCircleOutlined,
  UserOutlined,
  InboxOutlined,
  ArrowRightOutlined,
} from '@ant-design/icons';
import { JobModel, JobStatus, SyncStatus } from '@student-moving/shared';
import { StatusBadge } from '@/design-system';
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

  // Format scheduled time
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
      {/* Header Row: Job ID & Status Badges */}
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

      {/* Route: Điểm đón → Điểm giao (Primary Scanning Focus) */}
      <div className={styles.routeSection}>
        <div className={`${styles.routePoint} ${styles.pickupPoint}`}>
          <EnvironmentOutlined className={styles.routePointIcon} />
          <span className={styles.pointLabel}>Đón:</span>
          <span className={styles.pointAddress}>{pickupAddress}</span>
        </div>
        <div className={`${styles.routePoint} ${styles.dropoffPoint}`}>
          <EnvironmentOutlined className={styles.routePointIcon} />
          <span className={styles.pointLabel}>Giao:</span>
          <span className={styles.pointAddress}>{dropoffAddress}</span>
        </div>
      </div>

      {/* Metadata & Customer Block */}
      <div className={styles.detailsGrid}>
        <div className={styles.detailItem}>
          <ClockCircleOutlined />
          <span>Thời gian: <strong>{scheduleText}</strong></span>
        </div>

        <div className={styles.detailItem}>
          <InboxOutlined />
          <span>Kiểm kê: <strong>{itemCount > 0 ? `${itemCount} món đồ` : 'Chưa kiểm đếm'}</strong></span>
        </div>

        <div className={styles.detailItem}>
          <UserOutlined />
          <span>
            {customerName} ·{' '}
            <a href={`tel:${customerPhone}`} className={styles.phoneLink}>
              {customerPhone}
            </a>
          </span>
        </div>
      </div>

      {/* Action Footer: Touch Target >= 44px */}
      <div className={styles.cardFooter}>
        <Button
          type="primary"
          size="large"
          className={styles.executeButton}
          onClick={() => onSelectJob(job.id)}
          icon={<ArrowRightOutlined />}
        >
          {job.status === JobStatus.IN_PROGRESS ? 'Tiếp tục thực hiện' : 'Thực hiện công việc'}
        </Button>
      </div>
    </article>
  );
};
