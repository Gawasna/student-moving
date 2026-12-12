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
  PullToRefresh,
  Select,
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
import { patchStaffUiState, readStaffUiState } from './staffUiState';
import styles from './StaffWorkspace.module.css';

export interface AssignedJobListProps {
  staffId?: string;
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
  staffId,
  jobs,
  isLoading = false,
  isOffline,
  initialFilterGroup = 'ALL',
  onSelectJob,
  onRefresh,
}) => {
  const [search, setSearch] = useState(() => readStaffUiState(staffId).jobSearch);
  const [statusFilter, setStatusFilter] = useState<StaffJobFilterGroup>(() => {
    if (initialFilterGroup !== 'ALL') return initialFilterGroup;
    return readStaffUiState(staffId).jobFilterGroup;
  });

  const prevInitialGroupRef = React.useRef(initialFilterGroup);
  React.useEffect(() => {
    if (prevInitialGroupRef.current !== initialFilterGroup) {
      prevInitialGroupRef.current = initialFilterGroup;
      setStatusFilter(initialFilterGroup);
      patchStaffUiState(staffId, { jobFilterGroup: initialFilterGroup });
    }
  }, [initialFilterGroup, staffId]);

  const handleSearchChange = (value: string) => {
    setSearch(value);
    patchStaffUiState(staffId, { jobSearch: value });
  };

  const handleFilterChange = (group: StaffJobFilterGroup) => {
    setStatusFilter(group);
    patchStaffUiState(staffId, { jobFilterGroup: group });
  };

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
    <PullToRefresh
      onRefresh={onRefresh}
      disabled={isLoading}
      className={styles.assignedJobListRoot}
    >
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
            onChange={(e) => handleSearchChange(e.target.value)}
            allowClear
            size="large"
            className={styles.searchInput}
          />

          <Select
            value={statusFilter}
            onChange={(val) => handleFilterChange(val as StaffJobFilterGroup)}
            size="large"
            aria-label="Lọc trạng thái công việc"
            className={styles.jobFilterSelect}
            options={FILTER_OPTIONS.filter(
              (option) =>
                option.key !== 'ABANDONED' ||
                countsByGroup.ABANDONED > 0 ||
                statusFilter === 'ABANDONED'
            ).map((option) => ({
              value: option.key,
              label: `${option.label} (${countsByGroup[option.key]})`,
            }))}
          />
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
                    handleSearchChange('');
                    handleFilterChange('ALL');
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
    </PullToRefresh>
  );
};
