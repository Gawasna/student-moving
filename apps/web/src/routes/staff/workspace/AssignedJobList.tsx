import React, { useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { JobModel, JobStatus } from '@student-moving/shared';
import {
  Button,
  EmptyState,
  Input,
  LoadingState,
  Select,
} from '@/design-system';
import { AssignedJobItem } from './AssignedJobItem';
import styles from './StaffWorkspace.module.css';

export interface AssignedJobListProps {
  jobs: JobModel[];
  isLoading?: boolean;
  isOffline: boolean;
  onSelectJob: (jobId: string) => void;
  onRefresh?: () => void;
}

export const AssignedJobList: React.FC<AssignedJobListProps> = ({
  jobs,
  isLoading = false,
  isOffline,
  onSelectJob,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const filteredJobs = jobs.filter((job) => {
    const s = search.trim().toLowerCase();
    const matchesSearch =
      !s ||
      job.id.toLowerCase().includes(s) ||
      (job.booking?.pickupAddress || '').toLowerCase().includes(s) ||
      (job.booking?.dropoffAddress || '').toLowerCase().includes(s) ||
      (job.booking?.customer?.displayName || '').toLowerCase().includes(s) ||
      (job.booking?.customer?.phone || '').includes(s);

    const matchesStatus = statusFilter === 'ALL' || job.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <div className={styles.assignedJobListRoot}>
      <div className={styles.toolbarCard}>
        <div className={styles.filterControls}>
          <Input
            prefix={<Search size={16} className={styles.searchIcon} aria-hidden="true" />}
            placeholder="Tìm theo mã job, địa chỉ, khách hàng..."
            aria-label="Tìm kiếm công việc"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            allowClear
            size="large"
            className={styles.searchInput}
          />

          <Select
            value={statusFilter}
            onChange={(val) => setStatusFilter(String(val))}
            size="large"
            aria-label="Lọc theo trạng thái công việc"
            className={styles.statusSelect}
            options={[
              { label: 'Tất cả trạng thái', value: 'ALL' },
              { label: 'Đã giao', value: JobStatus.ASSIGNED },
              { label: 'Đang thực hiện', value: JobStatus.IN_PROGRESS },
              { label: 'Hoàn tất', value: JobStatus.COMPLETED },
            ]}
          />

          {onRefresh ? (
            <Button
              variant="secondary"
              touchSize="field"
              className={styles.refreshButton}
              icon={<RefreshCw size={16} aria-hidden="true" />}
              onClick={onRefresh}
              disabled={isLoading}
            >
              Làm mới
            </Button>
          ) : null}
        </div>

        <span className={styles.summaryCount}>
          Hiển thị {filteredJobs.length} / {jobs.length} công việc
        </span>
      </div>

      {isLoading ? (
        <div className={styles.loadingStateCard}>
          <LoadingState
            variant="skeleton"
            rows={4}
            tip="Đang tải danh sách công việc..."
          />
        </div>
      ) : null}

      {!isLoading && filteredJobs.length === 0 ? (
        <div className={styles.emptyStateCard}>
          <EmptyState
            title={
              search || statusFilter !== 'ALL'
                ? 'Không tìm thấy công việc phù hợp'
                : 'Chưa có công việc được phân công'
            }
            description={
              search || statusFilter !== 'ALL'
                ? 'Vui lòng kiểm tra lại từ khóa tìm kiếm hoặc đặt lại bộ lọc trạng thái.'
                : 'Các công việc do điều phối viên phân công sẽ xuất hiện tại đây khi sẵn sàng.'
            }
            action={
              search || statusFilter !== 'ALL' ? (
                <Button
                  variant="secondary"
                  touchSize="field"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('ALL');
                  }}
                >
                  Đặt lại bộ lọc
                </Button>
              ) : onRefresh ? (
                <Button
                  variant="secondary"
                  touchSize="field"
                  icon={<RefreshCw size={16} aria-hidden="true" />}
                  onClick={onRefresh}
                >
                  Kiểm tra lại
                </Button>
              ) : undefined
            }
          />
        </div>
      ) : null}

      {!isLoading && filteredJobs.length > 0 ? (
        <div className={styles.jobListStack}>
          {filteredJobs.map((job) => (
            <AssignedJobItem
              key={job.id}
              job={job}
              isOffline={isOffline}
              onSelectJob={onSelectJob}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
};
