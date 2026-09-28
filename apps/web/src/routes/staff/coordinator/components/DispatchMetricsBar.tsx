import React from 'react';
import {
  AppstoreOutlined,
  ClockCircleOutlined,
  SyncOutlined,
  AlertOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { DispatchOverviewMetrics } from '../types';
import styles from '../styles/DispatchBoard.module.css';

export interface DispatchMetricsBarProps {
  metrics: DispatchOverviewMetrics;
  activeFilter?: string;
  onSelectMetric?: (key: 'ALL' | 'PENDING' | 'IN_PROGRESS' | 'INCIDENT' | 'DUTY_STAFF') => void;
  isLoading?: boolean;
}

export const DispatchMetricsBar: React.FC<DispatchMetricsBarProps> = ({
  metrics,
  activeFilter = 'ALL',
  onSelectMetric,
}) => {
  const staffRatioText = `${metrics.onDutyStaffCount}/${metrics.totalStaff}`;
  const staffPercentage =
    metrics.totalStaff > 0
      ? Math.round((metrics.onDutyStaffCount / metrics.totalStaff) * 100)
      : 0;

  return (
    <section className={styles.metricsBarWrapper} aria-label="Thanh số liệu điều phối nhanh">
      <div className={styles.metricsBarHeader}>
        <h3 className={styles.metricsBarTitle}>
          <AppstoreOutlined />
          Tổng quan chỉ số điều phối vận hành
        </h3>
      </div>

      <div className={styles.metricsGrid}>
        {/* Metric 1: Tổng đơn hàng */}
        <button
          type="button"
          data-testid="metric-total-jobs"
          className={`${styles.metricCard} ${
            activeFilter === 'ALL' ? styles.metricCardActive : ''
          }`}
          onClick={() => onSelectMetric?.('ALL')}
        >
          <div className={styles.metricLabel}>
            <span>Tổng đơn hàng</span>
            <AppstoreOutlined />
          </div>
          <div className={styles.metricValue}>{metrics.totalJobs}</div>
          <div className={styles.metricSub}>Tất cả đơn vận hành</div>
        </button>

        {/* Metric 2: Chờ phân công */}
        <button
          type="button"
          data-testid="metric-pending"
          className={`${styles.metricCard} ${styles.metricCardWarning} ${
            activeFilter === 'PENDING' ? styles.metricCardActive : ''
          }`}
          onClick={() => onSelectMetric?.('PENDING')}
        >
          <div className={styles.metricLabel}>
            <span>Chờ phân công</span>
            <ClockCircleOutlined />
          </div>
          <div className={styles.metricValue}>{metrics.pendingAssignment}</div>
          <div className={styles.metricSub}>Chưa gán nhân sự</div>
        </button>

        {/* Metric 3: Đang thực hiện */}
        <button
          type="button"
          data-testid="metric-in-progress"
          className={`${styles.metricCard} ${
            activeFilter === 'IN_PROGRESS' ? styles.metricCardActive : ''
          }`}
          onClick={() => onSelectMetric?.('IN_PROGRESS')}
        >
          <div className={styles.metricLabel}>
            <span>Đang thực hiện</span>
            <SyncOutlined spin={metrics.inProgressCount > 0} />
          </div>
          <div className={styles.metricValue}>{metrics.inProgressCount}</div>
          <div className={styles.metricSub}>Đang bốc xếp / di chuyển</div>
        </button>

        {/* Metric 4: Sự cố cảnh báo */}
        <button
          type="button"
          data-testid="metric-incident"
          className={`${styles.metricCard} ${styles.metricCardDanger} ${
            activeFilter === 'INCIDENT' ? styles.metricCardActive : ''
          }`}
          onClick={() => onSelectMetric?.('INCIDENT')}
        >
          <div className={styles.metricLabel}>
            <span>Sự cố cảnh báo</span>
            <AlertOutlined />
          </div>
          <div className={styles.metricValue}>{metrics.incidentCount}</div>
          <div className={styles.metricSub}>Cần can thiệp điều phối</div>
        </button>

        {/* Metric 5: Tỉ lệ nhân sự trực */}
        <button
          type="button"
          data-testid="metric-duty-staff"
          className={`${styles.metricCard} ${styles.metricCardSuccess} ${
            activeFilter === 'DUTY_STAFF' ? styles.metricCardActive : ''
          }`}
          onClick={() => onSelectMetric?.('DUTY_STAFF')}
        >
          <div className={styles.metricLabel}>
            <span>Tỉ lệ trực ca</span>
            <TeamOutlined />
          </div>
          <div className={styles.metricValue}>
            {staffRatioText}{' '}
            <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--color-text-secondary)' }}>
              ({staffPercentage}%)
            </span>
          </div>
          <div className={styles.metricSub}>
            {metrics.availableStaffCount} nhân sự sẵn sàng
          </div>
        </button>
      </div>
    </section>
  );
};
