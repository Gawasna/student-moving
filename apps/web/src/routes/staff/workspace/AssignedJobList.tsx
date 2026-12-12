import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Clock,
  MapPin,
  Navigation,
  Phone,
  RefreshCw,
  Search,
} from 'lucide-react';
import { JobModel } from '@student-moving/shared';
import {
  Button,
  EmptyState,
  Input,
  LoadingState,
  StatusBadge,
} from '@/design-system';
import { AssignedJobItem } from './AssignedJobItem';
import {
  StaffJobFilterGroup,
  formatJobSchedule,
  getNextStepHint,
  getPrimaryDestination,
  isActiveJobStatus,
  matchesJobFilterGroup,
  pickPriorityJob,
} from './jobQuickHelpers';
import styles from './StaffWorkspace.module.css';

export interface AssignedJobListProps {
  jobs: JobModel[];
  isLoading?: boolean;
  isOffline: boolean;
  initialFilterGroup?: StaffJobFilterGroup;
  onSelectJob: (jobId: string) => void;
  onRefresh?: () => void;
}

const FILTER_OPTIONS: ReadonlyArray<{ key: StaffJobFilterGroup; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'ACTIVE', label: 'Đang chạy' },
  { key: 'ASSIGNED', label: 'Chờ đón' },
  { key: 'COMPLETED', label: 'Hoàn tất' },
  { key: 'ABANDONED', label: 'Đã hủy' },
];

export const AssignedJobList: React.FC<AssignedJobListProps> = ({
  jobs,
  isLoading = false,
  isOffline,
  initialFilterGroup = 'ALL',
  onSelectJob,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StaffJobFilterGroup>(initialFilterGroup);

  React.useEffect(() => {
    setStatusFilter(initialFilterGroup);
  }, [initialFilterGroup]);

  const countsByGroup = useMemo(() => {
    const counts: Record<StaffJobFilterGroup, number> = {
      ALL: jobs.length,
      ACTIVE: 0,
      ASSIGNED: 0,
      COMPLETED: 0,
      ABANDONED: 0,
    };
    for (const job of jobs) {
      if (matchesJobFilterGroup(job, 'ACTIVE')) counts.ACTIVE += 1;
      else if (matchesJobFilterGroup(job, 'ASSIGNED')) counts.ASSIGNED += 1;
      else if (matchesJobFilterGroup(job, 'COMPLETED')) counts.COMPLETED += 1;
      else if (matchesJobFilterGroup(job, 'ABANDONED')) counts.ABANDONED += 1;
    }
    return counts;
  }, [jobs]);

  const priorityJob = useMemo(() => pickPriorityJob(jobs), [jobs]);

  const filteredJobs = useMemo(() => {
    const s = search.trim().toLowerCase();
    return jobs.filter((job) => {
      const matchesSearch =
        !s ||
        job.id.toLowerCase().includes(s) ||
        (job.booking?.pickupAddress || '').toLowerCase().includes(s) ||
        (job.booking?.dropoffAddress || '').toLowerCase().includes(s) ||
        (job.booking?.customer?.displayName || '').toLowerCase().includes(s) ||
        (job.booking?.customer?.phone || '').includes(s);

      return matchesSearch && matchesJobFilterGroup(job, statusFilter);
    });
  }, [jobs, search, statusFilter]);

  const priorityIsActive = priorityJob ? isActiveJobStatus(priorityJob.status) : false;
  const priorityDestination = priorityJob ? getPrimaryDestination(priorityJob) : null;
  const priorityPhone = priorityJob?.booking?.customer?.phone || '';

  return (
    <div className={styles.assignedJobListRoot}>
      {!isLoading && priorityJob && !search.trim() && statusFilter === 'ALL' ? (
        <section
          className={`${styles.priorityCard} ${
            priorityIsActive ? styles.priorityCardActive : styles.priorityCardUpcoming
          }`.trim()}
          aria-label={priorityIsActive ? 'Công việc đang thực hiện' : 'Công việc tiếp theo'}
        >
          <div className={styles.priorityHeader}>
            <div className={styles.priorityTitleGroup}>
              <span className={styles.priorityEyebrow}>
                {priorityIsActive ? 'Đang thực hiện' : 'Chuyến tiếp theo'}
              </span>
              <span className={styles.jobCode}>#{priorityJob.id.slice(0, 8)}</span>
            </div>
            <StatusBadge status={priorityJob.status} />
          </div>

          <p className={styles.priorityHint}>{getNextStepHint(priorityJob.status)}</p>

          {priorityDestination ? (
            <div className={styles.priorityAddressRow}>
              <MapPin size={16} className={styles.priorityAddressIcon} aria-hidden="true" />
              <div className={styles.priorityAddressText}>
                <span className={styles.priorityAddressLabel}>{priorityDestination.label}:</span>{' '}
                <span>{priorityDestination.address}</span>
              </div>
            </div>
          ) : null}

          <div className={styles.priorityMetaRow}>
            <span className={styles.metaChip}>
              <Clock size={14} className={styles.detailIcon} aria-hidden="true" />
              <strong>{formatJobSchedule(priorityJob.scheduledAt || priorityJob.booking?.preferredTime)}</strong>
            </span>
            {priorityJob.booking?.customer?.displayName ? (
              <span className={styles.metaChip}>
                {priorityJob.booking.customer.displayName}
              </span>
            ) : null}
          </div>

          <div className={styles.quickActionBar}>
            {priorityPhone ? (
              <Button
                variant="secondary"
                touchSize="field"
                href={`tel:${priorityPhone}`}
                className={styles.quickIconButton}
                icon={<Phone size={17} aria-hidden="true" />}
                aria-label={`Gọi khách hàng ${priorityPhone}`}
              >
                <span className={styles.quickActionLabel}>Gọi</span>
              </Button>
            ) : null}

            {priorityDestination?.directionsUrl ? (
              <Button
                variant="secondary"
                touchSize="field"
                href={priorityDestination.directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.quickIconButton}
                icon={<Navigation size={17} aria-hidden="true" />}
                aria-label="Mở chỉ đường đến điểm hiện tại"
              >
                <span className={styles.quickActionLabel}>Chỉ đường</span>
              </Button>
            ) : null}

            <Button
              variant={priorityIsActive ? 'accent' : 'primary'}
              touchSize="field"
              className={styles.executeButton}
              onClick={() => onSelectJob(priorityJob.id)}
              icon={<ArrowRight size={17} aria-hidden="true" />}
            >
              {priorityIsActive ? 'Tiếp tục ngay' : 'Bắt đầu việc'}
            </Button>
          </div>
        </section>
      ) : null}

      <div className={styles.toolbarCard}>
        <div className={styles.searchRow}>
          <Input
            prefix={<Search size={16} className={styles.searchIcon} aria-hidden="true" />}
            placeholder="Tìm mã đơn, địa chỉ, SĐT..."
            aria-label="Tìm kiếm công việc"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            allowClear
            size="large"
            className={styles.searchInput}
          />

          {onRefresh ? (
            <Button
              variant="secondary"
              touchSize="field"
              className={styles.refreshButton}
              icon={<RefreshCw size={17} className={isLoading ? styles.spinIcon : undefined} aria-hidden="true" />}
              onClick={onRefresh}
              disabled={isLoading}
              aria-label="Làm mới danh sách công việc"
              title="Làm mới danh sách"
            >
              <span className={styles.refreshLabel}>Làm mới</span>
            </Button>
          ) : null}
        </div>

        <div className={styles.filterChipsRow} role="tablist" aria-label="Lọc nhanh trạng thái công việc">
          {FILTER_OPTIONS.map((option) => {
            const count = countsByGroup[option.key];
            if (option.key === 'ABANDONED' && count === 0 && statusFilter !== 'ABANDONED') {
              return null;
            }
            const isSelected = statusFilter === option.key;
            return (
              <button
                key={option.key}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setStatusFilter(option.key)}
                className={`${styles.filterChip} ${isSelected ? styles.filterChipActive : ''}`.trim()}
              >
                <span>{option.label}</span>
                <span className={styles.filterChipCount}>{count}</span>
              </button>
            );
          })}
        </div>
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
                ? 'Thử xóa từ khóa hoặc chuyển về bộ lọc Tất cả để xem toàn bộ danh sách.'
                : 'Các công việc do điều phối viên phân công sẽ xuất hiện tại đây.'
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
                  Xem tất cả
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
