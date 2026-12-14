import React, { useState, useEffect, useCallback } from 'react';
import { Tooltip, message } from 'antd';
import { Eye, UserCheck } from 'lucide-react';
import {
  JobModel as SharedJobModel,
  JobStatus,
  SyncStatus,
} from '@student-moving/shared';
import {
  Button,
  ConfirmDialog,
  Select,
  StatusBadge,
  Table,
} from '@/design-system';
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
import { bookingService } from '../../../../services/booking.service';
import { DispatchMetricsBar } from './DispatchMetricsBar';
import { DispatchFilters } from './DispatchFilters';
import { AssignStaffModal } from './AssignStaffModal';
import { CoordinatorJobDetailModal } from '../CoordinatorJobDetailModal';
import styles from '../styles/DispatchBoard.module.css';

export type DispatchMetricFilterKey =
  | 'ALL'
  | 'PENDING'
  | 'IN_PROGRESS'
  | 'INCIDENT'
  | 'DUTY_STAFF';

export interface DispatchBoardProps {
  initialJobs?: CoordinatorJobModel[];
  initialStaff?: StaffProfile[];
  initialMetrics?: DispatchOverviewMetrics;
  showMetrics?: boolean;
  initialMetricFilter?: DispatchMetricFilterKey;
  service?: CoordinatorMockService;
  onViewJob?: (job: CoordinatorJobModel) => void;
  onAssignStaff?: (request: JobAssignmentRequest) => Promise<void> | void;
  onStatusChange?: (
    jobId: string,
    status: CoordinatorJobStatus,
    reason?: string
  ) => Promise<void> | void;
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

interface PendingConfirmAction {
  job: CoordinatorJobModel;
  nextStatus: CoordinatorJobStatus;
  kind: 'ABANDON' | 'UNASSIGN';
}

const buildFilterForMetric = (
  prev: CoordinatorFilterState,
  key: DispatchMetricFilterKey
): CoordinatorFilterState => {
  if (key === 'ALL') {
    return {
      ...prev,
      status: 'ALL',
      hasIncident: undefined,
      hasSyncConflict: undefined,
    };
  }
  if (key === 'PENDING') {
    return {
      ...prev,
      status: CoordinatorJobStatus.PENDING,
      hasIncident: undefined,
      hasSyncConflict: undefined,
    };
  }
  if (key === 'IN_PROGRESS') {
    return {
      ...prev,
      status: CoordinatorJobStatus.IN_PROGRESS,
      hasIncident: undefined,
      hasSyncConflict: undefined,
    };
  }
  if (key === 'INCIDENT') {
    return {
      ...prev,
      status: 'ALL',
      hasIncident: true,
      hasSyncConflict: undefined,
    };
  }
  return prev;
};

export const DispatchBoard: React.FC<DispatchBoardProps> = ({
  initialJobs,
  initialStaff,
  initialMetrics,
  showMetrics = true,
  initialMetricFilter = 'ALL',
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
  const [filterState, setFilterState] = useState<CoordinatorFilterState>(() =>
    buildFilterForMetric({ status: 'ALL', search: '' }, initialMetricFilter)
  );
  const [activeMetricFilter, setActiveMetricFilter] =
    useState<string>(initialMetricFilter);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Modals state
  const [assignModalOpen, setAssignModalOpen] = useState<boolean>(false);
  const [selectedJobForAssign, setSelectedJobForAssign] =
    useState<CoordinatorJobModel | null>(null);
  const [detailModalOpen, setDetailModalOpen] = useState<boolean>(false);
  const [selectedJobForDetail, setSelectedJobForDetail] =
    useState<CoordinatorJobModel | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);
  const [isConfirmSubmitting, setIsConfirmSubmitting] = useState<boolean>(false);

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
    } else {
      setJobs(initialJobs);
    }
  }, [loadData, initialJobs]);

  useEffect(() => {
    if (initialStaff) {
      setStaffList(initialStaff);
    }
  }, [initialStaff]);

  useEffect(() => {
    setActiveMetricFilter(initialMetricFilter);
    setFilterState((prev) => buildFilterForMetric(prev, initialMetricFilter));
  }, [initialMetricFilter]);

  // Handle metric card click to quick filter
  const handleSelectMetric = (key: DispatchMetricFilterKey) => {
    setActiveMetricFilter(key);
    setFilterState((prev) => buildFilterForMetric(prev, key));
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
    } else if (newFilter.status === 'ALL' && !newFilter.hasSyncConflict) {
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
      onRefresh?.();
    } else {
      await service.assignJob(request);
      await loadData();
      onRefresh?.();
    }
    setAssignModalOpen(false);
  };

  const applyJobStatusUpdate = async (
    jobId: string,
    newStatus: CoordinatorJobStatus,
    reason?: string
  ) => {
    if (onStatusChange) {
      await onStatusChange(jobId, newStatus, reason);
    } else if (newStatus === CoordinatorJobStatus.PENDING) {
      await service.unassignJob(jobId);
    } else {
      const targetJob = await service.getJobById(jobId);
      if (targetJob) {
        targetJob.status = newStatus;
        if (reason) {
          targetJob.abandonedReason = reason;
        }
      }
      setJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                status: newStatus,
                abandonedReason: reason ?? j.abandonedReason,
              }
            : j
        )
      );
    }
    if (!initialJobs) {
      await loadData();
    }
    onRefresh?.();
  };

  // Handle job status change with destructive confirmation guardrails
  const handleJobStatusChange = async (
    record: CoordinatorJobModel,
    newStatus: CoordinatorJobStatus
  ) => {
    if (newStatus === CoordinatorJobStatus.ABANDONED) {
      setPendingConfirm({
        job: record,
        nextStatus: newStatus,
        kind: 'ABANDON',
      });
      return;
    }

    if (
      newStatus === CoordinatorJobStatus.PENDING &&
      record.assignedStaffId
    ) {
      setPendingConfirm({
        job: record,
        nextStatus: newStatus,
        kind: 'UNASSIGN',
      });
      return;
    }

    try {
      await applyJobStatusUpdate(record.id, newStatus);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể cập nhật trạng thái đơn.';
      message.error(msg);
      console.error(msg);
    }
  };

  const handleConfirmPendingAction = async (reason?: string) => {
    if (!pendingConfirm) return;
    setIsConfirmSubmitting(true);
    try {
      await applyJobStatusUpdate(
        pendingConfirm.job.id,
        pendingConfirm.nextStatus,
        reason
      );
      setPendingConfirm(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Không thể thực hiện thao tác trên đơn.';
      message.error(msg);
    } finally {
      setIsConfirmSubmitting(false);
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

  const renderJobStatusBadges = (record: CoordinatorJobModel, withTestId: boolean) => {
    const hasActiveIncident =
      record.status === CoordinatorJobStatus.INCIDENT ||
      Boolean(
        record.incidents &&
          record.incidents.some((i) => i.status !== 'RESOLVED')
      );

    const hasConflict =
      Boolean(record.hasSyncConflict) ||
      (typeof record.serverVersion === 'number' &&
        record.serverVersion !== record.version);

    const statusBadge =
      record.status === CoordinatorJobStatus.PENDING ? (
        <StatusBadge status={JobStatus.ASSIGNED} label="Chờ phân công" />
      ) : record.status === CoordinatorJobStatus.INCIDENT ? (
        <StatusBadge status="CONFLICT" label="Có sự cố" />
      ) : (
        <StatusBadge status={record.status} />
      );

    const pendingAdjustmentCount = Array.isArray(record.priceAdjustments)
      ? record.priceAdjustments.filter(
          (adj) =>
            adj.status === 'PENDING_COORDINATOR' ||
            adj.status === 'PENDING_CUSTOMER' ||
            adj.status === 'DISPUTED'
        ).length
      : 0;

    return (
      <div className={styles.statusCellStack}>
        {withTestId ? (
          <span data-testid={`job-status-${record.id}`}>{statusBadge}</span>
        ) : (
          <span>{statusBadge}</span>
        )}
        {pendingAdjustmentCount > 0 && (
          <StatusBadge
            status="PENDING_RETRY"
            label={`Chờ duyệt giá (${pendingAdjustmentCount})`}
          />
        )}
        {hasActiveIncident && record.status !== CoordinatorJobStatus.INCIDENT && (
          <StatusBadge status="CONFLICT" label="Cảnh báo sự cố" />
        )}
        {hasConflict ? (
          <StatusBadge status="CONFLICT" label="Xung đột OCC" />
        ) : record.localSyncStatus &&
          record.localSyncStatus !== SyncStatus.SYNCED ? (
          <StatusBadge status={record.localSyncStatus} />
        ) : null}
      </div>
    );
  };

  const renderJobActions = (record: CoordinatorJobModel, withTestId: boolean) => (
    <div className={styles.actionsCell}>
      <Button
        variant="primary"
        size="small"
        icon={<UserCheck size={14} aria-hidden="true" />}
        data-testid={withTestId ? `btn-assign-${record.id}` : undefined}
        onClick={() => handleOpenAssignModal(record)}
      >
        {record.assignedStaffId ? 'Đổi nhân sự' : 'Phân công'}
      </Button>

      <Select
        size="small"
        className={styles.statusQuickSelect}
        aria-label={`Đổi trạng thái đơn ${record.id}`}
        value={record.status}
        data-testid={withTestId ? `select-status-${record.id}` : undefined}
        onChange={(val) =>
          handleJobStatusChange(record, val as CoordinatorJobStatus)
        }
        options={
          onStatusChange
            ? [
                { value: CoordinatorJobStatus.ASSIGNED, label: 'Đã gán' },
                { value: CoordinatorJobStatus.IN_PROGRESS, label: 'Đang làm' },
                { value: JobStatus.PICKUP_COMPLETED, label: 'Đã bốc xếp' },
                { value: JobStatus.IN_TRANSIT, label: 'Đang di chuyển' },
                { value: JobStatus.DELIVERY_INSPECTION, label: 'Kiểm tra giao' },
                { value: CoordinatorJobStatus.COMPLETED, label: 'Hoàn tất' },
                { value: JobStatus.CLIENT_CONFIRMED, label: 'Khách xác nhận' },
                { value: JobStatus.CLOSED, label: 'Đã đóng' },
                { value: CoordinatorJobStatus.ABANDONED, label: 'Hủy bỏ' },
              ]
            : [
                { value: CoordinatorJobStatus.PENDING, label: 'Chờ gán' },
                { value: CoordinatorJobStatus.ASSIGNED, label: 'Đã gán' },
                { value: CoordinatorJobStatus.IN_PROGRESS, label: 'Đang làm' },
                { value: CoordinatorJobStatus.COMPLETED, label: 'Hoàn tất' },
                { value: CoordinatorJobStatus.INCIDENT, label: 'Sự cố' },
                { value: CoordinatorJobStatus.ABANDONED, label: 'Hủy bỏ' },
              ]
        }
      />

      <Tooltip title="Xem hồ sơ & chi tiết">
        <Button
          variant="secondary"
          size="small"
          aria-label={`Xem hồ sơ đơn ${record.id}`}
          icon={<Eye size={14} aria-hidden="true" />}
          data-testid={withTestId ? `btn-view-${record.id}` : undefined}
          onClick={() => handleViewJob(record)}
        />
      </Tooltip>
    </div>
  );

  const columns = [
    {
      title: 'Mã Job',
      dataIndex: 'id',
      key: 'id',
      width: 110,
      render: (id: string, record: CoordinatorJobModel) => (
        <div>
          <span className={styles.jobIdCode} data-testid={`job-code-${id}`}>
            #{id.slice(0, 8)}
          </span>
          <div className={styles.jobMetaRow}>
            <span className={styles.versionTag}>v{record.version}</span>
          </div>
        </div>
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
      width: 165,
      render: (_: unknown, record: CoordinatorJobModel) => renderJobStatusBadges(record, true),
    },
    {
      title: 'Thao tác nghiệp vụ',
      key: 'actions',
      width: 260,
      render: (_: unknown, record: CoordinatorJobModel) => renderJobActions(record, true),
    },
  ];

  return (
    <div className={styles.dispatchBoardContainer} data-testid="dispatch-board-root">
      {/* 1. KPI & Overview Metrics Bar */}
      {showMetrics && (
        <DispatchMetricsBar
          metrics={metrics}
          activeFilter={activeMetricFilter}
          onSelectMetric={handleSelectMetric}
          isLoading={isLoading}
        />
      )}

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

        <div className={styles.tableScrollArea}>
          <Table<CoordinatorJobModel>
            rowKey="id"
            columns={columns}
            dataSource={jobs}
            loading={isLoading}
            pagination={{ pageSize: 10, showSizeChanger: true }}
            locale={{ emptyText: 'Không tìm thấy đơn hàng nào phù hợp với điều kiện lọc' }}
          />
        </div>

        <div className={styles.mobileCardsList} aria-label="Danh sách đơn hàng dạng thẻ">
          {jobs.length === 0 ? (
            <div className={styles.mobileEmptyState}>
              Không tìm thấy đơn hàng nào phù hợp với điều kiện lọc
            </div>
          ) : (
            jobs.map((record) => (
              <article key={record.id} className={styles.mobileJobCard}>
                <div className={styles.mobileCardHeader}>
                  <div className={styles.mobileCardIdGroup}>
                    <span className={styles.jobIdCode}>#{record.id.slice(0, 8)}</span>
                    <span className={styles.versionTag}>v{record.version}</span>
                  </div>
                  {renderJobStatusBadges(record, false)}
                </div>

                <div className={styles.mobileCardBody}>
                  <div className={styles.mobileCardRow}>
                    <span className={styles.mobileCardLabel}>Khách hàng</span>
                    <span className={styles.mobileCardValue}>
                      {record.booking?.customer?.displayName || 'Khách hàng SV'}
                      {record.booking?.customer?.phone ? ` • ${record.booking.customer.phone}` : ''}
                    </span>
                  </div>
                  <div className={styles.mobileCardRow}>
                    <span className={styles.mobileCardLabel}>Lộ trình</span>
                    <span className={styles.mobileCardValue}>
                      {record.booking?.pickupAddress || 'KTX'} →{' '}
                      {record.booking?.dropoffAddress || 'Điểm đến'}
                    </span>
                  </div>
                  <div className={styles.mobileCardRow}>
                    <span className={styles.mobileCardLabel}>Lịch hẹn</span>
                    <span className={styles.mobileCardValue}>
                      {formatSchedule(record.scheduledAt || record.booking?.preferredTime)}
                    </span>
                  </div>
                  <div className={styles.mobileCardRow}>
                    <span className={styles.mobileCardLabel}>Phụ trách</span>
                    <span className={styles.mobileCardValue}>
                      {record.assignedStaff
                        ? `${record.assignedStaff.displayName} (${record.assignedStaff.phone})`
                        : 'Chưa phân công'}
                    </span>
                  </div>
                </div>

                <div className={styles.mobileCardFooter}>
                  {renderJobActions(record, false)}
                </div>
              </article>
            ))
          )}
        </div>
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
        onConflictReload={onRefresh}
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
        onResolveConflict={async (jobId) => {
          const res = await bookingService.getJobById(jobId);
          if (res.success && res.data) {
            setSelectedJobForDetail(res.data as unknown as CoordinatorJobModel);
          }
          if (!initialJobs) {
            await loadData();
          }
          onRefresh?.();
        }}
        onReassignRequest={(targetJob) => {
          setDetailModalOpen(false);
          setSelectedJobForDetail(null);
          handleOpenAssignModal(targetJob);
        }}
        onJobMutated={() => {
          if (!initialJobs) {
            void loadData();
          }
          onRefresh?.();
        }}
      />

      {/* 6. Destructive / Critical Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(pendingConfirm)}
        severity={pendingConfirm?.kind === 'ABANDON' ? 'danger' : 'warning'}
        title={
          pendingConfirm?.kind === 'ABANDON'
            ? `Xác nhận hủy bỏ đơn #${pendingConfirm.job.id.slice(0, 8)}`
            : `Xác nhận hủy phân công đơn #${pendingConfirm?.job.id.slice(0, 8) || ''}`
        }
        description={
          pendingConfirm?.kind === 'ABANDON'
            ? 'Thao tác này sẽ chuyển đơn hàng sang trạng thái Đã hủy và lưu vết vào lịch sử vận hành.'
            : 'Nhân sự hiện tại sẽ được gỡ khỏi đơn này và đơn quay về hàng đợi Chờ phân công.'
        }
        requireReason={pendingConfirm?.kind === 'ABANDON'}
        minReasonLength={5}
        reasonLabel="Lý do hủy bỏ đơn hàng"
        reasonPlaceholder="Nhập lý do hủy đơn (tối thiểu 5 ký tự)..."
        confirmText={
          pendingConfirm?.kind === 'ABANDON' ? 'Xác nhận hủy đơn' : 'Xác nhận gỡ phân công'
        }
        loading={isConfirmSubmitting}
        onConfirm={handleConfirmPendingAction}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
};

export default DispatchBoard;
