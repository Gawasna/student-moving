import React, { useState } from 'react';
import { Input, Select, Button, Spin } from 'antd';
import { SearchOutlined, ReloadOutlined } from '@ant-design/icons';
import { JobModel, JobStatus } from '@student-moving/shared';
import { AssignedJobItem } from './AssignedJobItem';
import { EmptyState } from '@/design-system';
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
    const s = search.toLowerCase();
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
    <div>
      {/* Functional Toolbar: Search & Status Filters */}
      <div className={styles.toolbarCard}>
        <div className={styles.filterControls}>
          <Input
            prefix={<SearchOutlined style={{ color: 'var(--color-text-tertiary)' }} />}
            placeholder="Tìm theo mã job, địa chỉ, khách hàng..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            allowClear
            size="large"
            className={styles.searchInput}
          />

          <Select
            value={statusFilter}
            onChange={(val) => setStatusFilter(val)}
            size="large"
            className={styles.statusSelect}
            options={[
              { label: 'Tất cả trạng thái', value: 'ALL' },
              { label: 'Đã giao (Assigned)', value: JobStatus.ASSIGNED },
              { label: 'Đang thực hiện', value: JobStatus.IN_PROGRESS },
              { label: 'Hoàn tất', value: JobStatus.COMPLETED },
            ]}
          />

          {onRefresh && (
            <Button
              icon={<ReloadOutlined />}
              onClick={onRefresh}
              size="large"
              disabled={isLoading}
            >
              Làm mới
            </Button>
          )}
        </div>

        <span className={styles.summaryCount}>
          Hiển thị {filteredJobs.length} / {jobs.length} công việc
        </span>
      </div>

      {/* Loading State */}
      {isLoading && (
        <div style={{ textAlign: 'center', padding: '48px 0' }}>
          <Spin size="large" />
          <p style={{ marginTop: 16, color: 'var(--color-text-secondary)' }}>
            Đang tải danh sách công việc...
          </p>
        </div>
      )}

      {/* Empty State (Section 20: No Fake Statistics) */}
      {!isLoading && filteredJobs.length === 0 && (
        <div style={{ background: '#ffffff', border: '1px solid var(--color-border)', borderRadius: 4, padding: 32 }}>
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
              (search || statusFilter !== 'ALL') ? (
                <Button
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('ALL');
                  }}
                >
                  Đặt lại bộ lọc
                </Button>
              ) : onRefresh ? (
                <Button icon={<ReloadOutlined />} onClick={onRefresh}>
                  Kiểm tra lại
                </Button>
              ) : undefined
            }
          />
        </div>
      )}

      {/* Ready State: Functional Stack of Job Items */}
      {!isLoading && filteredJobs.length > 0 && (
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
      )}
    </div>
  );
};
