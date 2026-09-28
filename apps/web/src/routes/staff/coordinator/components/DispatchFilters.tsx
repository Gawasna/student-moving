import React from 'react';
import { Input, Select, Button } from 'antd';
import {
  SearchOutlined,
  ReloadOutlined,
  FilterOutlined,
} from '@ant-design/icons';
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
  'KTX Khu A',
  'KTX Khu B',
  'Quận 10',
  'Quận 9',
  'Thủ Đức',
];

const STATUS_OPTIONS = [
  { key: 'ALL', label: 'Tất cả' },
  { key: CoordinatorJobStatus.PENDING, label: 'Chờ phân công' },
  { key: CoordinatorJobStatus.ASSIGNED, label: 'Đã phân công' },
  { key: CoordinatorJobStatus.IN_PROGRESS, label: 'Đang thực hiện' },
  { key: CoordinatorJobStatus.COMPLETED, label: 'Đã hoàn tất' },
  { key: CoordinatorJobStatus.INCIDENT, label: 'Sự cố' },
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
  const currentStatus = filterState.hasIncident
    ? CoordinatorJobStatus.INCIDENT
    : filterState.status || 'ALL';

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    onChange({
      ...filterState,
      search: e.target.value,
    });
  };

  const handleStatusTabClick = (statusKey: string) => {
    if (statusKey === CoordinatorJobStatus.INCIDENT) {
      onChange({
        ...filterState,
        status: 'ALL',
        hasIncident: true,
      });
    } else {
      onChange({
        ...filterState,
        status: statusKey,
        hasIncident: undefined,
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
      });
    }
  };

  return (
    <div className={styles.filtersContainer} aria-label="Bộ lọc điều phối đơn hàng">
      <div className={styles.filtersRow}>
        {/* Search Input */}
        <div className={styles.searchField}>
          <Input
            data-testid="filter-search-input"
            prefix={<SearchOutlined style={{ color: 'var(--color-text-muted)' }} />}
            placeholder="Tìm theo mã Job, khách hàng, lộ trình, nhân viên..."
            value={filterState.search || ''}
            onChange={handleSearchChange}
            allowClear
          />
        </div>

        {/* Filter Area Select */}
        <div className={styles.filterSelect}>
          <Select
            data-testid="filter-area-select"
            style={{ width: '100%' }}
            placeholder="Khu vực hoạt động"
            value={filterState.area || 'ALL'}
            onChange={handleAreaChange}
            options={[
              { value: 'ALL', label: 'Tất cả khu vực' },
              ...areas.map((a) => ({ value: a, label: a })),
            ]}
          />
        </div>

        {/* Filter Staff Select */}
        <div className={styles.filterSelect}>
          <Select
            data-testid="filter-staff-select"
            style={{ width: '100%' }}
            placeholder="Nhân sự phụ trách"
            value={filterState.staffId || 'ALL'}
            onChange={handleStaffChange}
            options={[
              { value: 'ALL', label: 'Tất cả nhân sự' },
              ...staffList.map((s) => ({
                value: s.id,
                label: `${s.displayName} (${s.workload.activeJobs}/${s.workload.maxCapacity})`,
              })),
            ]}
          />
        </div>

        {/* Actions */}
        <div className={styles.filterActions}>
          <Button
            data-testid="filter-reset-button"
            icon={<FilterOutlined />}
            onClick={handleReset}
          >
            Xóa lọc
          </Button>
          {onRefresh && (
            <Button
              data-testid="filter-refresh-button"
              icon={<ReloadOutlined spin={isLoading} />}
              onClick={onRefresh}
            >
              Làm mới
            </Button>
          )}
        </div>
      </div>

      {/* Status Quick Tabs */}
      <div className={styles.statusTabs} role="tablist" aria-label="Lọc trạng thái nhanh">
        {STATUS_OPTIONS.map((opt) => {
          const isActive = currentStatus === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`status-tab-${opt.key}`}
              className={`${styles.statusTab} ${isActive ? styles.statusTabActive : ''}`}
              onClick={() => handleStatusTabClick(opt.key)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
};
