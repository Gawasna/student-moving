import React, { useState, useEffect, useCallback } from 'react';
import { Table, Button, Select, Tag, Tooltip } from 'antd';
import {
  UserSwitchOutlined,
  EyeOutlined,
  AlertOutlined,
} from '@ant-design/icons';
import { JobModel as SharedJobModel } from '@student-moving/shared';
import { StatusBadge } from '../../../../design-system';
import {
  CoordinatorFilterState,
  CoordinatorJobModel,
  CoordinatorJobStatus,
  DispatchOverviewMetrics,
  JobAssignmentRequest,
  StaffProfile,
} from '../types';
import {
  CoordinatorMockService,
  coordinatorMockService,
} from '../coordinatorMockService';
import { DispatchMetricsBar } from './DispatchMetricsBar';
import { DispatchFilters } from './DispatchFilters';
import { AssignStaffModal } from './AssignStaffModal';
import { CoordinatorJobDetailModal } from '../CoordinatorJobDetailModal';
import styles from '../styles/DispatchBoard.module.css';

export interface DispatchBoardProps {
  initialJobs?: CoordinatorJobModel[];
  initialStaff?: StaffProfile[];
  initialMetrics?: DispatchOverviewMetrics;
  service?: CoordinatorMockService;
  onViewJob?: (job: CoordinatorJobModel) => void;
  onAssignStaff?: (request: JobAssignmentRequest) => Promise<void> | void;
  onStatusChange?: (jobId: string, status: CoordinatorJobStatus) => Promise<void> | void;
  onRefresh?: () => void;
}

const DEFAULT_METRICS: DispatchOverviewMetrics = {
  totalJobs: 0,
  pendingAssignment: 0,
  assignedCount: 0,
  inProgressCount: 0,
  incidentCount: 0,
  completedToday: 0,
  totalStaff: 0,
  availableStaffCount: 0,
  onDutyStaffCount: 0,
  offDutyStaffCount: 0,
  activeStaffCount: 0,
};

export const DispatchBoard: React.FC<DispatchBoardProps> = ({
  initialJobs,
  initialStaff,
  initialMetrics,
  service = coordinatorMockService,
  onViewJob,
  onAssignStaff,
  onStatusChange,
  onRefresh,
}) => {
  const [jobs, setJobs] = useState<CoordinatorJobModel[]>(initialJobs || []);
  const [staffList, setStaffList] = useState<StaffProfile[]>(initialStaff || []);
  const [metrics, setMetrics] = useState<DispatchOverviewMetrics>(
    initialMetrics || DEFAULT_METRICS
  );
  const [filterState, setFilterState] = useState<CoordinatorFilterState>({
    status: 'ALL',
    search: '',
  });
  const [activeMetricFilter, setActiveMetricFilter] = useState<string>('ALL');
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Modals state
  const [assignModalOpen, setAssignModalOpen] = useState<boolean>(false);
  const [selectedJobForAssign, setSelectedJobForAssign] =
    useState<CoordinatorJobModel | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState<boolean>(false);
  const [selectedJobForDetail, setSelectedJobForDetail] =
    useState<CoordinatorJobModel | null>(null);

  // Load data from service
  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [fetchedJobs, fetchedStaff, fetchedMetrics] = await Promise.all([
        service.getJobs(filterState),
        service.getStaffList(),
        service.getOverviewMetrics(),
      ]);
      setJobs(fetchedJobs);
      setStaffList(fetchedStaff);
      setMetrics(fetchedMetrics);
    } catch (err: unknown) {
      console.error('Failed to load dispatch board data:', err);
    } finally {
      setIsLoading(false);
    }
  }, [service, filterState]);

  useEffect(() => {
    if (!initialJobs) {
      loadData();
    }
  }, [loadData, initialJobs]);

  // Handle metric card click to quick filter
  const handleSelectMetric = (
    key: 'ALL' | 'PENDING' | 'IN_PROGRESS' | 'INCIDENT' | 'DUTY_STAFF'
  ) => {
    setActiveMetricFilter(key);
    if (key === 'ALL') {
      setFilterState((prev) => ({
        ...prev,
        status: 'ALL',
        hasIncident: undefined,
      }));
    } else if (key === 'PENDING') {
      setFilterState((prev) => ({
        ...prev,
        status: CoordinatorJobStatus.PENDING,
        hasIncident: undefined,
      }));
    } else if (key === 'IN_PROGRESS') {
      setFilterState((prev) => ({
        ...prev,
        status: CoordinatorJobStatus.IN_PROGRESS,
        hasIncident: undefined,
      }));
    } else if (key === 'INCIDENT') {
      setFilterState((prev) => ({
        ...prev,
        status: 'ALL',
        hasIncident: true,
      }));
    } else if (key === 'DUTY_STAFF') {
      setActiveMetricFilter('DUTY_STAFF');
    }
  };

  // Handle filter changes
  const handleFilterChange = (newFilter: CoordinatorFilterState) => {
    setFilterState(newFilter);
    if (newFilter.hasIncident) {
      setActiveMetricFilter('INCIDENT');
    } else if (newFilter.status === CoordinatorJobStatus.PENDING) {
      setActiveMetricFilter('PENDING');
    } else if (newFilter.status === CoordinatorJobStatus.IN_PROGRESS) {
      setActiveMetricFilter('IN_PROGRESS');
    } else if (newFilter.status === 'ALL') {
      setActiveMetricFilter('ALL');
    } else {
      setActiveMetricFilter('');
    }
  };

  // Handle open assign modal
  const handleOpenAssignModal = (job: CoordinatorJobModel) => {
    setSelectedJobForAssign(job);
    setAssignModalOpen(true);
  };

  // Handle staff assignment submission
  const handleAssignConfirm = async (request: JobAssignmentRequest) => {
    if (onAssignStaff) {
      await onAssignStaff(request);
    } else {
      await service.assignJob(request);
    }
    await loadData();
    setAssignModalOpen(false);
  };

  // Handle job status change
  const handleJobStatusChange = async (jobId: string, newStatus: CoordinatorJobStatus) => {
    try {
      if (onStatusChange) {
        await onStatusChange(jobId, newStatus);
      } else if (newStatus === CoordinatorJobStatus.PENDING) {
        await service.unassignJob(jobId);
      } else {
        // Update job directly if service provides or in-memory
        const job = await service.getJobById(jobId);
        if (job) {
          job.status = newStatus;
        }
      }
      await loadData();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể cập nhật trạng thái đơn.';
      console.error(msg);
    }
  };

  // Handle job details modal
  const handleViewJob = (job: CoordinatorJobModel) => {
    if (onViewJob) {
      onViewJob(job);
    } else {
      setSelectedJobForDetail(job);
      setDetailModalOpen(true);
    }
  };

  const formatSchedule = (isoString?: string | null) => {
    if (!isoString) return '--';
    try {
      const d = new Date(isoString);
      return `${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`;
    } catch {
      return isoString;
    }
  };

  const columns = [
    {
      title: 'Mã Job',
      dataIndex: 'id',
      key: 'id',
      width: 100,
      render: (id: string) => (
        <span className={styles.jobIdCode} data-testid={`job-code-${id}`}>
          #{id.slice(0, 8)}
        </span>
      ),
    },
    {
      title: 'Khách hàng',
      key: 'customer',
      width: 170,
      render: (_: unknown, record: CoordinatorJobModel) => (
        <div className={styles.customerCell}>
          <span className={styles.customerName}>
            {record.booking?.customer?.displayName || 'Khách hàng SV'}
          </span>
          <span className={styles.customerPhone}>
            {record.booking?.customer?.phone || '--'}
          </span>
        </div>
      ),
    },
    {
      title: 'Lộ trình di chuyển',
      key: 'route',
      render: (_: unknown, record: CoordinatorJobModel) => (
        <div className={styles.routeCell}>
          <div className={styles.routeItem}>
            <strong>Đón:</strong> {record.booking?.pickupAddress || 'KTX'}
          </div>
          <div className={styles.routeItem}>
            <strong>Giao:</strong> {record.booking?.dropoffAddress || 'Điểm đến'}
          </div>
        </div>
      ),
    },
    {
      title: 'Lịch hẹn',
      key: 'schedule',
      width: 130,
      render: (_: unknown, record: CoordinatorJobModel) => (
        <span className={styles.scheduleCell}>
          {formatSchedule(record.scheduledAt || record.booking?.preferredTime)}
        </span>
      ),
    },
    {
      title: 'Nhân sự phụ trách',
      key: 'staff',
      width: 170,
      render: (_: unknown, record: CoordinatorJobModel) => {
        if (!record.assignedStaffId || !record.assignedStaff) {
          return (
            <span
              className={styles.staffUnassigned}
              data-testid={`job-staff-unassigned-${record.id}`}
            >
              Chưa phân công
            </span>
          );
        }
        return (
          <div className={styles.staffCell} data-testid={`job-staff-assigned-${record.id}`}>
            <span className={styles.staffName}>{record.assignedStaff.displayName}</span>
            <span className={styles.staffSub}>{record.assignedStaff.phone}</span>
          </div>
        );
      },
    },
    {
      title: 'Trạng thái',
      key: 'status',
      width: 140,
      render: (_: unknown, record: CoordinatorJobModel) => {
        const hasActiveIncident =
          record.status === CoordinatorJobStatus.INCIDENT ||
          Boolean(
            record.incidents &&
              record.incidents.some((i) => i.status !== 'RESOLVED')
          );

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {record.status === CoordinatorJobStatus.PENDING ? (
              <Tag color="orange" data-testid={`job-status-${record.id}`}>
                Chờ phân công
              </Tag>
            ) : record.status === CoordinatorJobStatus.INCIDENT ? (
              <Tag color="error" data-testid={`job-status-${record.id}`}>
                Có sự cố
              </Tag>
            ) : (
              <span data-testid={`job-status-${record.id}`}>
                <StatusBadge status={record.status} />
              </span>
            )}
            {hasActiveIncident && record.status !== CoordinatorJobStatus.INCIDENT && (
              <Tag color="volcano" icon={<AlertOutlined />}>
                Cảnh báo sự cố
              </Tag>
            )}
          </div>
        );
      },
    },
    {
      title: 'Thao tác nghiệp vụ',
      key: 'actions',
      width: 250,
      render: (_: unknown, record: CoordinatorJobModel) => (
        <div className={styles.actionsCell}>
          {/* Action 1: Phân công nhân sự */}
          <Button
            type="primary"
            size="small"
            icon={<UserSwitchOutlined />}
            data-testid={`btn-assign-${record.id}`}
            onClick={() => handleOpenAssignModal(record)}
          >
            {record.assignedStaffId ? 'Đổi nhân sự' : 'Phân công'}
          </Button>

          {/* Action 2: Đổi trạng thái nhanh */}
          <Select
            size="small"
            style={{ width: 110 }}
            value={record.status}
            data-testid={`select-status-${record.id}`}
            onChange={(val) => handleJobStatusChange(record.id, val as CoordinatorJobStatus)}
            options={[
              { value: CoordinatorJobStatus.PENDING, label: 'Chờ gán' },
              { value: CoordinatorJobStatus.ASSIGNED, label: 'Đã gán' },
              { value: CoordinatorJobStatus.IN_PROGRESS, label: 'Đang làm' },
              { value: CoordinatorJobStatus.COMPLETED, label: 'Hoàn tất' },
              { value: CoordinatorJobStatus.INCIDENT, label: 'Sự cố' },
              { value: CoordinatorJobStatus.ABANDONED, label: 'Hủy bỏ' },
            ]}
          />

          {/* Action 3: Xem hồ sơ hoàn tất / chi tiết */}
          <Tooltip title="Xem hồ sơ & chi tiết">
            <Button
              size="small"
              icon={<EyeOutlined />}
              data-testid={`btn-view-${record.id}`}
              onClick={() => handleViewJob(record)}
            />
          </Tooltip>
        </div>
      ),
    },
  ];

  return (
    <div className={styles.dispatchBoardContainer} data-testid="dispatch-board-root">
      {/* 1. KPI & Overview Metrics Bar */}
      <DispatchMetricsBar
        metrics={metrics}
        activeFilter={activeMetricFilter}
        onSelectMetric={handleSelectMetric}
        isLoading={isLoading}
      />

      {/* 2. Dispatch Filters */}
      <DispatchFilters
        filterState={filterState}
        staffList={staffList}
        onChange={handleFilterChange}
        onReset={() => {
          setFilterState({ status: 'ALL', search: '' });
          setActiveMetricFilter('ALL');
        }}
        onRefresh={() => {
          loadData();
          onRefresh?.();
        }}
        isLoading={isLoading}
      />

      {/* 3. Operational Job Table */}
      <div className={styles.tableWrapper}>
        <div className={styles.tableHeader}>
          <h3 className={styles.tableTitle}>Bàn Điều Phối Đơn Hàng Vận Hành</h3>
          <span className={styles.tableCount}>
            Hiển thị <strong>{jobs.length}</strong> đơn hàng
          </span>
        </div>

        <Table
          rowKey="id"
          columns={columns}
          dataSource={jobs}
          loading={isLoading}
          pagination={{ pageSize: 10, showSizeChanger: true }}
          locale={{ emptyText: 'Không tìm thấy đơn hàng nào phù hợp với điều kiện lọc' }}
        />
      </div>

      {/* 4. Assign Staff Modal */}
      <AssignStaffModal
        job={selectedJobForAssign}
        open={assignModalOpen}
        onClose={() => {
          setAssignModalOpen(false);
          setSelectedJobForAssign(null);
        }}
        onAssign={handleAssignConfirm}
        staffList={staffList}
        isLoading={isLoading}
      />

      {/* 5. Job Detail / Completed Report Modal */}
      <CoordinatorJobDetailModal
        job={selectedJobForDetail as unknown as SharedJobModel | null}
        open={detailModalOpen}
        onClose={() => {
          setDetailModalOpen(false);
          setSelectedJobForDetail(null);
        }}
      />
    </div>
  );
};

export default DispatchBoard;
