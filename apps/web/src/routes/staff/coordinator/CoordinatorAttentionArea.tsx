import React from 'react';
import { AlertOutlined } from '@ant-design/icons';
import { JobModel, JobStatus } from '@student-moving/shared';
import styles from './CoordinatorWorkspace.module.css';

export interface CoordinatorAttentionAreaProps {
  jobs: JobModel[];
  activeStatusFilter: string;
  onSelectFilter: (status: string) => void;
}

export const CoordinatorAttentionArea: React.FC<CoordinatorAttentionAreaProps> = ({
  jobs,
  activeStatusFilter,
  onSelectFilter,
}) => {
  const assignedCount = jobs.filter((j) => j.status === JobStatus.ASSIGNED).length;
  const inProgressCount = jobs.filter(
    (j) =>
      j.status === JobStatus.IN_PROGRESS ||
      j.status === JobStatus.PICKUP_COMPLETED ||
      j.status === JobStatus.IN_TRANSIT ||
      j.status === JobStatus.DELIVERY_INSPECTION
  ).length;
  const completedCount = jobs.filter((j) => j.status === JobStatus.COMPLETED).length;

  return (
    <section className={styles.attentionSection}>
      <div className={styles.attentionTitle}>
        <AlertOutlined />
        <span>Trọng tâm vận hành (Bấm để lọc danh sách)</span>
      </div>

      <div className={styles.attentionGrid}>
        {/* Condition 1: Chờ triển khai / Phân công */}
        <button
          type="button"
          className={`${styles.attentionCard} ${styles.attentionCardWarning} ${
            activeStatusFilter === JobStatus.ASSIGNED ? styles.attentionCardActive : ''
          }`}
          onClick={() =>
            onSelectFilter(activeStatusFilter === JobStatus.ASSIGNED ? 'ALL' : JobStatus.ASSIGNED)
          }
        >
          <div className={styles.attentionCardContent}>
            <span className={styles.attentionLabel}>Chờ triển khai / Gán việc</span>
            <span className={styles.attentionSub}>Công việc đã lên lịch phân công</span>
          </div>
          <span className={styles.attentionCount}>{assignedCount}</span>
        </button>

        {/* Condition 2: Đang thực hiện hiện trường */}
        <button
          type="button"
          className={`${styles.attentionCard} ${
            activeStatusFilter === JobStatus.IN_PROGRESS ? styles.attentionCardActive : ''
          }`}
          onClick={() =>
            onSelectFilter(activeStatusFilter === JobStatus.IN_PROGRESS ? 'ALL' : JobStatus.IN_PROGRESS)
          }
        >
          <div className={styles.attentionCardContent}>
            <span className={styles.attentionLabel}>Đang thực hiện thực địa</span>
            <span className={styles.attentionSub}>Nhân sự đang kiểm kê hoặc vận chuyển</span>
          </div>
          <span className={styles.attentionCount}>{inProgressCount}</span>
        </button>

        {/* Condition 3: Đã hoàn tất / Nghiệm thu */}
        <button
          type="button"
          className={`${styles.attentionCard} ${styles.attentionCardSuccess} ${
            activeStatusFilter === JobStatus.COMPLETED ? styles.attentionCardActive : ''
          }`}
          onClick={() =>
            onSelectFilter(activeStatusFilter === JobStatus.COMPLETED ? 'ALL' : JobStatus.COMPLETED)
          }
        >
          <div className={styles.attentionCardContent}>
            <span className={styles.attentionLabel}>Đã nghiệm thu hoàn tất</span>
            <span className={styles.attentionSub}>Hồ sơ biên bản & chữ ký số sẵn sàng</span>
          </div>
          <span className={styles.attentionCount}>{completedCount}</span>
        </button>
      </div>
    </section>
  );
};
