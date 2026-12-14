import React, { useState } from 'react';
import { Filter, RefreshCw, Search, SlidersHorizontal } from 'lucide-react';
import { Button, Input, Select } from '@/design-system';
import { CoordinatorFilterState, CoordinatorJobStatus, StaffProfile } from '../types';
import styles from '../styles/DispatchBoard.module.css';

export interface DispatchFiltersProps {
  filterState: CoordinatorFilterState;
  staffList?: StaffProfile[];
  areas?: string[];
  onChange: (newFilter: CoordinatorFilterState) => void;
  onReset?: () => void;
  onRefresh?: () => void;
  isLoading?: boolean;
}

const DEFAULT_AREAS = [
  'Hải Châu',
  'Thanh Khê',
  'Sơn Trà',
  'Ngũ Hành Sơn',
  'Liên Chiểu',
  'Cẩm Lệ',
];

const SYNC_CONFLICT_TAB = 'SYNC_CONFLICT';

const STATUS_OPTIONS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: CoordinatorJobStatus.PENDING, label: 'Chờ phân công' },
  { key: CoordinatorJobStatus.ASSIGNED, label: 'Đã phân công' },
  { key: CoordinatorJobStatus.IN_PROGRESS, label: 'Đang thực hiện' },
  { key: CoordinatorJobStatus.COMPLETED, label: 'Đã hoàn tất' },
  { key: CoordinatorJobStatus.INCIDENT, label: 'Sự cố' },
  { key: SYNC_CONFLICT_TAB, label: 'Xung đột đồng bộ' },
];

export const DispatchFilters: React.FC<DispatchFiltersProps> = ({
  filterState,
  staffList = [],
  areas = DEFAULT_AREAS,
  onChange,
  onReset,
  onRefresh,
  isLoading = false,
}) => {
  const [filtersExpandedMobile, setFiltersExpandedMobile] = useState(false);

  const activeExtraFilterCount =
    (filterState.area ? 1 : 0) + (filterState.staffId ? 1 : 0);

  const currentStatus = filterState.hasSyncConflict
    ? SYNC_CONFLICT_TAB
    : filterState.hasIncident
    ? CoordinatorJobStatus.INCIDENT
    : filterState.status || 'ALL';

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange({
      ...filterState,
      search: e.target.value,
    });
  };

  const handleStatusTabClick = (statusKey: string) => {
    if (statusKey === SYNC_CONFLICT_TAB) {
      onChange({
        ...filterState,
        status: 'ALL',
        hasIncident: undefined,
        hasSyncConflict: true,
      });
    } else if (statusKey === CoordinatorJobStatus.INCIDENT) {
      onChange({
        ...filterState,
        status: 'ALL',
        hasIncident: true,
        hasSyncConflict: undefined,
      });
    } else {
      onChange({
        ...filterState,
        status: statusKey,
        hasIncident: undefined,
        hasSyncConflict: undefined,
      });
    }
  };

  const handleAreaChange = (val: string) => {
    onChange({
      ...filterState,
      area: val === 'ALL' ? undefined : val,
    });
  };

  const handleStaffChange = (val: string) => {
    onChange({
      ...filterState,
      staffId: val === 'ALL' ? undefined : val,
    });
  };

  const handleReset = () => {
    if (onReset) {
      onReset();
    } else {
      onChange({
        search: '',
        status: 'ALL',
        area: undefined,
        staffId: undefined,
        hasIncident: undefined,
        hasSyncConflict: undefined,
      });
    }
  };

  return (
    <div className={styles.filtersContainer} aria-label="Bộ lọc điều phối đơn hàng">
      <div className={styles.filtersRow}>
        {/* Primary Search & Compact Mobile Controls */}
        <div className={styles.filtersPrimaryRow}>
          <div className={styles.searchField}>
            <Input
              data-testid="filter-search-input"
              prefix={<Search size={15} className={styles.searchIconMuted} aria-hidden="true" />}
              placeholder="Tìm theo mã Job, khách hàng, lộ trình, nhân viên..."
              value={filterState.search || ''}
              onChange={handleSearchChange}
              allowClear
            />
          </div>

          <Button
            variant={activeExtraFilterCount > 0 || filtersExpandedMobile ? 'primary' : 'secondary'}
            size="small"
            className={styles.mobileFilterToggle}
            aria-expanded={filtersExpandedMobile}
            aria-label="Mở bộ lọc khu vực và nhân sự"
            icon={<SlidersHorizontal size={14} aria-hidden="true" />}
            onClick={() => setFiltersExpandedMobile((prev) => !prev)}
          >
            <span>Lọc</span>
            {activeExtraFilterCount > 0 && (
              <span className={styles.mobileFilterCount}>{activeExtraFilterCount}</span>
            )}
          </Button>

          {onRefresh && (
            <Button
              variant="secondary"
              size="small"
              className={styles.mobileRefreshCompact}
              aria-label="Làm mới danh sách"
              loading={isLoading}
              icon={<RefreshCw size={14} aria-hidden="true" />}
              onClick={onRefresh}
            />
          )}
        </div>

        {/* Secondary Filters & Desktop Actions */}
        <div
          className={`${styles.filtersSecondaryGroup} ${
            !filtersExpandedMobile ? styles.filtersSecondaryCollapsed : ''
          }`.trim()}
        >
          <div className={styles.filterSelect}>
            <Select
              data-testid="filter-area-select"
              className={styles.filterSelectControl}
              placeholder="Khu vực hoạt động"
              value={filterState.area || 'ALL'}
              onChange={(val) => handleAreaChange(String(val))}
              options={[
                { value: 'ALL', label: 'Tất cả khu vực' },
                ...areas.map((a) => ({ value: a, label: a })),
              ]}
            />
          </div>

          <div className={styles.filterSelect}>
            <Select
              data-testid="filter-staff-select"
              className={styles.filterSelectControl}
              placeholder="Nhân sự phụ trách"
              value={filterState.staffId || 'ALL'}
              onChange={(val) => handleStaffChange(String(val))}
              options={[
                { value: 'ALL', label: 'Tất cả nhân sự' },
                ...staffList.map((s) => ({
                  value: s.id,
                  label: `${s.displayName} (${s.workload.activeJobs}/${s.workload.maxCapacity})`,
                })),
              ]}
            />
          </div>

          <div className={styles.filterActions}>
            <Button
              variant="secondary"
              data-testid="filter-reset-button"
              icon={<Filter size={14} aria-hidden="true" />}
              onClick={handleReset}
            >
              Xóa lọc
            </Button>
            {onRefresh && (
              <Button
                variant="secondary"
                data-testid="filter-refresh-button"
                className={styles.desktopRefreshButton}
                loading={isLoading}
                icon={<RefreshCw size={14} aria-hidden="true" />}
                onClick={onRefresh}
              >
                Làm mới
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Status Quick Tabs */}
      <div className={styles.statusTabs} role="tablist" aria-label="Lọc trạng thái nhanh">
        {STATUS_OPTIONS.map((opt) => {
          const isActive = currentStatus === opt.key;
          return (
            <Button
              key={opt.key}
              variant={isActive ? 'primary' : 'secondary'}
              size="small"
              role="tab"
              aria-selected={isActive}
              data-testid={`status-tab-${opt.key}`}
              className={`${styles.statusTab} ${isActive ? styles.statusTabActive : ''}`.trim()}
              onClick={() => handleStatusTabClick(opt.key)}
            >
              {opt.label}
            </Button>
          );
        })}
      </div>
    </div>
  );
};
