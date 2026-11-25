import React from 'react';
import {
  AlertTriangle,
  Clock,
  LayoutGrid,
  RefreshCw,
  Users,
} from 'lucide-react';
import { Button } from '@/design-system';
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
          <LayoutGrid size={15} aria-hidden="true" />
          <span>Tổng quan chỉ số điều phối vận hành</span>
        </h3>
      </div>

      <div className={styles.metricsGrid}>
        {/* Metric 1: Tổng đơn hàng */}
        <Button
          variant="ghost"
          aria-pressed={activeFilter === 'ALL'}
          data-testid="metric-total-jobs"
          className={`${styles.metricCard} ${
            activeFilter === 'ALL' ? styles.metricCardActive : ''
          }`.trim()}
          onClick={() => onSelectMetric?.('ALL')}
        >
          <div className={styles.metricLabel}>
            <span>Tổng đơn hàng</span>
            <LayoutGrid size={14} aria-hidden="true" />
          </div>
          <div className={styles.metricValue}>{metrics.totalJobs}</div>
          <div className={styles.metricSub}>Tất cả đơn vận hành</div>
        </Button>

        {/* Metric 2: Chờ phân công */}
        <Button
          variant="ghost"
          aria-pressed={activeFilter === 'PENDING'}
          data-testid="metric-pending"
          className={`${styles.metricCard} ${styles.metricCardWarning} ${
            activeFilter === 'PENDING' ? styles.metricCardActive : ''
          }`.trim()}
          onClick={() => onSelectMetric?.('PENDING')}
        >
          <div className={styles.metricLabel}>
            <span>Chờ phân công</span>
            <Clock size={14} aria-hidden="true" />
          </div>
          <div className={styles.metricValue}>{metrics.pendingAssignment}</div>
          <div className={styles.metricSub}>Chưa gán nhân sự</div>
        </Button>

        {/* Metric 3: Đang thực hiện */}
        <Button
          variant="ghost"
          aria-pressed={activeFilter === 'IN_PROGRESS'}
          data-testid="metric-in-progress"
          className={`${styles.metricCard} ${
            activeFilter === 'IN_PROGRESS' ? styles.metricCardActive : ''
          }`.trim()}
          onClick={() => onSelectMetric?.('IN_PROGRESS')}
        >
          <div className={styles.metricLabel}>
            <span>Đang thực hiện</span>
            <RefreshCw
              size={14}
              className={metrics.inProgressCount > 0 ? styles.metricIconSpin : undefined}
              aria-hidden="true"
            />
          </div>
          <div className={styles.metricValue}>{metrics.inProgressCount}</div>
          <div className={styles.metricSub}>Đang bốc xếp / di chuyển</div>
        </Button>

        {/* Metric 4: Sự cố cảnh báo */}
        <Button
          variant="ghost"
          aria-pressed={activeFilter === 'INCIDENT'}
          data-testid="metric-incident"
          className={`${styles.metricCard} ${styles.metricCardDanger} ${
            activeFilter === 'INCIDENT' ? styles.metricCardActive : ''
          }`.trim()}
          onClick={() => onSelectMetric?.('INCIDENT')}
        >
          <div className={styles.metricLabel}>
            <span>Sự cố cảnh báo</span>
            <AlertTriangle size={14} aria-hidden="true" />
          </div>
          <div className={styles.metricValue}>{metrics.incidentCount}</div>
          <div className={styles.metricSub}>Cần can thiệp điều phối</div>
        </Button>

        {/* Metric 5: Tỉ lệ nhân sự trực */}
        <Button
          variant="ghost"
          aria-pressed={activeFilter === 'DUTY_STAFF'}
          data-testid="metric-duty-staff"
          className={`${styles.metricCard} ${styles.metricCardSuccess} ${
            activeFilter === 'DUTY_STAFF' ? styles.metricCardActive : ''
          }`.trim()}
          onClick={() => onSelectMetric?.('DUTY_STAFF')}
        >
          <div className={styles.metricLabel}>
            <span>Tỉ lệ trực ca</span>
            <Users size={14} aria-hidden="true" />
          </div>
          <div className={styles.metricValue}>
            {staffRatioText}{' '}
            <span className={styles.metricPercentSuffix}>({staffPercentage}%)</span>
          </div>
          <div className={styles.metricSub}>
            {metrics.availableStaffCount} nhân sự sẵn sàng
          </div>
        </Button>
      </div>
    </section>
  );
};
