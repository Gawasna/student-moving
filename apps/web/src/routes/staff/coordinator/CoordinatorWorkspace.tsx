import React, { Suspense, lazy, useState, useEffect, useCallback } from 'react';
import { Card, Tabs } from 'antd';
import {
  Activity,
  BarChart3,
  Clock,
  FileText,
  LayoutGrid,
  Map as MapIcon,
  MessageSquare,
  RefreshCw,
  Truck,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import {
  ApiResponse,
  BookingCompleteness,
  BookingModel,
  BookingStatus,
  JobModel,
  JobStatus,
  StaffRole,
} from '@student-moving/shared';
import {
  AccessDeniedState,
  Button,
  CoordinatorModuleTab,
  Heading,
  Inline,
  OfflineBanner,
  Stack,
  StatusBadge,
  Text,
} from '@/design-system';
import { authFetch } from '../../../services/http';
import { bookingService } from '../../../services/booking.service';
import { connectRealtimeSocket } from '../../../features/chat/chat.service';
import { BookingDocumentSheet } from '../../../features/booking-document/BookingDocumentSheet';
import { BookingDispatchModal } from './components/BookingDispatchModal';
import { StaffSession } from '../../../services/auth.service';
import { CoordinatorWorkspaceHeader } from './CoordinatorWorkspaceHeader';
import {
  DispatchBoard,
  DispatchMetricFilterKey,
} from './components/DispatchBoard';
import { DispatchMetricsBar } from './components/DispatchMetricsBar';
import { StaffManagementView } from './components/StaffManagementView';
import { CoordinatorPresencePanel } from './components/CoordinatorPresencePanel';
import { CoordinatorInboxView } from './components/CoordinatorInboxView';

const DispatchBigMapView = lazy(() =>
  import('./components/DispatchBigMapView').then((m) => ({
    default: m.DispatchBigMapView,
  }))
);
import {
  CoordinatorMockService,
  coordinatorMockService,
} from './coordinatorMockService';
import { CoordinatorJobModel, DispatchOverviewMetrics, StaffDutyStatus, StaffProfile } from './types';
import styles from './CoordinatorWorkspace.module.css';

export interface CoordinatorWorkspaceProps {
  session: StaffSession;
  jobs?: JobModel[];
  isLoading?: boolean;
  isOffline: boolean;
  onLogout: () => void;
  onRefresh?: () => void;
  initialTab?: CoordinatorModuleTab;
  activeTab?: CoordinatorModuleTab;
  service?: CoordinatorMockService;
  onTabChange?: (tab: CoordinatorModuleTab) => void;
  onMetricsChange?: (metrics: DispatchOverviewMetrics) => void;
  hideHeader?: boolean;
  embeddedInShell?: boolean;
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

export const CoordinatorWorkspace: React.FC<CoordinatorWorkspaceProps> = ({
  session,
  jobs,
  isLoading: _isLoading = false,
  isOffline,
  onLogout,
  onRefresh,
  initialTab = 'dispatch',
  activeTab: controlledActiveTab,
  service = coordinatorMockService,
  onTabChange,
  onMetricsChange,
  hideHeader = false,
  embeddedInShell = false,
}) => {
  const [internalActiveTab, setInternalActiveTab] =
    useState<CoordinatorModuleTab>(initialTab);
  const activeTab = controlledActiveTab ?? internalActiveTab;
  const [metrics, setMetrics] = useState<DispatchOverviewMetrics>(DEFAULT_METRICS);
  const [selectedMetricFilter, setSelectedMetricFilter] =
    useState<DispatchMetricFilterKey>('ALL');
  const [pendingBookings, setPendingBookings] = useState<BookingModel[]>([]);
  const [bookingListFilter, setBookingListFilter] = useState<'PENDING' | 'CONVERTED' | 'ALL'>('PENDING');
  const [loadingBookings, setLoadingBookings] = useState(false);
  const [claimingBookingId, setClaimingBookingId] = useState<string | null>(null);
  const [activeDocBookingId, setActiveDocBookingId] = useState<string | null>(null);
  const [dispatchingBooking, setDispatchingBooking] = useState<BookingModel | null>(null);
  const [realStaffProfiles, setRealStaffProfiles] = useState<StaffProfile[] | undefined>(undefined);

  const isEmbeddedInShell = Boolean(embeddedInShell || hideHeader);

  const loadPendingBookings = useCallback(async () => {
    if (isOffline) return;
    setLoadingBookings(true);
    try {
      const res = await authFetch('/api/bookings', { actor: 'staff' });
      const json = (await res.json().catch(() => null)) as ApiResponse<BookingModel[]> | null;
      if (res.ok && json?.success && Array.isArray(json.data)) {
        setPendingBookings(json.data);
      }
    } catch {
      // Keep previous list on transient network error
    } finally {
      setLoadingBookings(false);
    }
  }, [isOffline]);

  const loadRealStaffCandidates = useCallback(async () => {
    if (isOffline) return;
    const res = await bookingService.listStaffCandidates();
    if (res.success && res.data) {
      const nowIso = new Date().toISOString();
      setRealStaffProfiles(
        res.data.map((s) => ({
          id: s.id,
          name: s.displayName,
          displayName: s.displayName,
          phone: s.phone,
          role: StaffRole.STAFF,
          status: s.status,
          dutyStatus: s.dutyStatus as unknown as StaffDutyStatus,
          isOnline: s.isOnline,
          skills: [],
          vehicleType: 'Xe tải / Ba gác',
          activeJobIds: [],
          workload: {
            activeJobs: s.activeJobCount,
            maxCapacity: 5,
            completedToday: 0,
            incidentCount: 0,
            utilizationRate: Math.min(100, Math.round((s.activeJobCount / 5) * 100)),
          },
          rating: 5,
          createdAt: nowIso,
          updatedAt: nowIso,
        }))
      );
    }
  }, [isOffline]);

  const computeRealMetrics = useCallback((): DispatchOverviewMetrics => {
    const jobList = jobs ?? [];
    const staffList = realStaffProfiles ?? [];
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    const pendingAssignment = pendingBookings.filter(
      (b) => b.status === BookingStatus.CONFIRMED
    ).length;
    const assignedCount = jobList.filter((j) => j.status === JobStatus.ASSIGNED).length;
    const inProgressCount = jobList.filter(
      (j) =>
        j.status === JobStatus.IN_PROGRESS ||
        j.status === JobStatus.PICKUP_COMPLETED ||
        j.status === JobStatus.IN_TRANSIT ||
        j.status === JobStatus.DELIVERY_INSPECTION
    ).length;
    const incidentCount = jobList.filter((j) => j.activeIncident?.status === 'OPEN').length;
    const completedToday = jobList.filter((j) => {
      if (
        j.status !== JobStatus.COMPLETED &&
        j.status !== JobStatus.CLIENT_CONFIRMED &&
        j.status !== JobStatus.CLOSED
      ) {
        return false;
      }
      const ts = j.updatedAt;
      if (!ts) return false;
      const time = new Date(ts).getTime();
      return !Number.isNaN(time) && time >= startOfToday;
    }).length;

    const availableStaffCount = staffList.filter(
      (s) => s.dutyStatus === StaffDutyStatus.AVAILABLE
    ).length;
    const onDutyStaffCount = staffList.filter(
      (s) => s.dutyStatus === StaffDutyStatus.ON_DUTY || s.dutyStatus === StaffDutyStatus.BUSY
    ).length;
    const offDutyStaffCount = staffList.filter(
      (s) => s.dutyStatus === StaffDutyStatus.OFF_DUTY || s.dutyStatus === StaffDutyStatus.ON_LEAVE
    ).length;

    return {
      totalJobs: jobList.length,
      pendingAssignment,
      assignedCount,
      inProgressCount,
      incidentCount,
      completedToday,
      totalStaff: staffList.length,
      availableStaffCount,
      onDutyStaffCount,
      offDutyStaffCount,
      activeStaffCount: availableStaffCount + onDutyStaffCount,
    };
  }, [jobs, pendingBookings, realStaffProfiles]);

  // Load KPI overview metrics
  const loadMetrics = useCallback(async () => {
    try {
      if (jobs !== undefined) {
        const data = computeRealMetrics();
        setMetrics(data);
        onMetricsChange?.(data);
        return;
      }
      const data = await service.getOverviewMetrics();
      setMetrics(data);
      onMetricsChange?.(data);
    } catch (err) {
      console.error('Failed to load coordinator workspace metrics:', err);
    }
  }, [jobs, computeRealMetrics, service, onMetricsChange]);

  useEffect(() => {
    void loadMetrics();
  }, [loadMetrics]);

  useEffect(() => {
    void loadPendingBookings();
    void loadRealStaffCandidates();
  }, [loadPendingBookings, loadRealStaffCandidates]);

  useEffect(() => {
    if (isOffline || !session?.token || session.staff?.role !== 'COORDINATOR') return;
    const socket = connectRealtimeSocket(session.token);

    const handleBookingUpdated = () => {
      void loadPendingBookings();
      void loadMetrics();
      onRefresh?.();
    };
    const handleJobUpdated = () => {
      void loadMetrics();
      void loadPendingBookings();
      onRefresh?.();
    };
    const handleDutyUpdated = () => {
      void loadRealStaffCandidates();
    };

    socket.on('coordinator:booking_updated', handleBookingUpdated);
    socket.on('coordinator:job_updated', handleJobUpdated);
    socket.on('staff:duty_updated', handleDutyUpdated);

    return () => {
      socket.off('coordinator:booking_updated', handleBookingUpdated);
      socket.off('coordinator:job_updated', handleJobUpdated);
      socket.off('staff:duty_updated', handleDutyUpdated);
    };
  }, [isOffline, session?.token, session?.staff?.role, loadPendingBookings, loadMetrics, loadRealStaffCandidates, onRefresh]);

  const handleTabChange = (key: CoordinatorModuleTab) => {
    setInternalActiveTab(key);
    onTabChange?.(key);
    void loadMetrics();
    void loadPendingBookings();
    void loadRealStaffCandidates();
  };

  const handleMetricSelectFromDashboard = (key: DispatchMetricFilterKey) => {
    if (key === 'DUTY_STAFF') {
      handleTabChange('staff');
      return;
    }
    setSelectedMetricFilter(key);
    handleTabChange('dispatch');
  };

  // Authorization Boundary Check
  const isAuthorizedCoordinator = session?.staff?.role === 'COORDINATOR';

  if (!isAuthorizedCoordinator) {
    return (
      <div className={styles.workspaceWrapper} data-density="compact">
        <div className={styles.accessDeniedWrapper}>
          <AccessDeniedState
            userName={session?.staff?.displayName || 'Người dùng'}
            currentRole={session?.staff?.role || 'Chưa xác định'}
            targetArea="Cổng Điều phối vận hành"
            onLogout={onLogout}
          />
        </div>
      </div>
    );
  }

  const handleWorkspaceRefresh = () => {
    void loadMetrics();
    void loadPendingBookings();
    void loadRealStaffCandidates();
    onRefresh?.();
  };

  const metricsView = (
    <div className={styles.metricsScrollContainer}>
      <Stack gap="lg" data-testid="coordinator-metrics-view">
        <DispatchMetricsBar
          metrics={metrics}
          activeFilter={selectedMetricFilter}
          onSelectMetric={handleMetricSelectFromDashboard}
        />

        <section
          className={styles.staffMetricsBarWrapper}
          aria-label="Bảng chỉ số đội ngũ nhân sự"
          data-testid="coordinator-staff-metrics-bar"
        >
          <div className={styles.staffMetricsBarHeader}>
            <h3 className={styles.staffMetricsBarTitle}>
              <Users size={15} aria-hidden="true" />
              <span>Tổng quan tình trạng lực lượng nhân sự</span>
            </h3>
          </div>

          <div className={styles.staffMetricsGrid}>
            <Button
              variant="ghost"
              data-testid="staff-metric-total"
              className={styles.staffMetricCard}
              onClick={() => handleTabChange('staff')}
            >
              <div className={styles.staffMetricLabel}>
                <span>Tổng nhân sự</span>
                <Users size={14} aria-hidden="true" />
              </div>
              <div className={styles.staffMetricValue}>{metrics.totalStaff}</div>
              <div className={styles.staffMetricSub}>Toàn bộ nhân sự trong hệ thống</div>
            </Button>

            <Button
              variant="ghost"
              data-testid="staff-metric-available"
              className={`${styles.staffMetricCard} ${styles.staffMetricSuccess}`}
              onClick={() => handleTabChange('staff')}
            >
              <div className={styles.staffMetricLabel}>
                <span>Sẵn sàng</span>
                <UserCheck size={14} aria-hidden="true" />
              </div>
              <div className={styles.staffMetricValue}>{metrics.availableStaffCount}</div>
              <div className={styles.staffMetricSub}>Có thể phân công đơn ngay</div>
            </Button>

            <Button
              variant="ghost"
              data-testid="staff-metric-on-duty"
              className={`${styles.staffMetricCard} ${styles.staffMetricInfo}`}
              onClick={() => handleTabChange('staff')}
            >
              <div className={styles.staffMetricLabel}>
                <span>Đang làm nhiệm vụ</span>
                <Clock size={14} aria-hidden="true" />
              </div>
              <div className={styles.staffMetricValue}>{metrics.onDutyStaffCount}</div>
              <div className={styles.staffMetricSub}>Đang trong ca trực vận chuyển</div>
            </Button>

            <Button
              variant="ghost"
              data-testid="staff-metric-off-duty"
              className={`${styles.staffMetricCard} ${styles.staffMetricDanger}`}
              onClick={() => handleTabChange('staff')}
            >
              <div className={styles.staffMetricLabel}>
                <span>Nghỉ ca</span>
                <UserX size={14} aria-hidden="true" />
              </div>
              <div className={styles.staffMetricValue}>{metrics.offDutyStaffCount}</div>
              <div className={styles.staffMetricSub}>Ngoài ca trực hoặc nghỉ phép</div>
            </Button>

            <Button
              variant="ghost"
              data-testid="staff-metric-active"
              className={`${styles.staffMetricCard} ${styles.staffMetricWarning}`}
              onClick={() => handleTabChange('staff')}
            >
              <div className={styles.staffMetricLabel}>
                <span>Đang hoạt động</span>
                <Truck size={14} aria-hidden="true" />
              </div>
              <div className={styles.staffMetricValue}>{metrics.activeStaffCount}</div>
              <div className={styles.staffMetricSub}>Nhân sự đang thực hiện đơn</div>
            </Button>
          </div>
        </section>

        <Card size="small" className={styles.summaryCard}>
        <Stack gap="md">
          <Inline justify="space-between" align="center" wrap>
            <Stack gap="xs">
              <Heading level={3}>Tóm tắt trạng thái vận hành & nhân sự</Heading>
              <Text variant="secondary" className={styles.summaryHelperText}>
                Nhấn vào các thẻ chỉ số ở trên hoặc nút bên cạnh để lọc nhanh đơn hàng hoặc xem đội ngũ.
              </Text>
            </Stack>
            <Inline gap="sm" wrap>
              <Button
                variant="primary"
                size="small"
                icon={<LayoutGrid size={14} aria-hidden="true" />}
                onClick={() => handleTabChange('dispatch')}
              >
                Mở bảng đơn hàng
              </Button>
              <Button
                variant="secondary"
                size="small"
                icon={<Users size={14} aria-hidden="true" />}
                onClick={() => handleTabChange('staff')}
              >
                Xem đội ngũ nhân sự
              </Button>
            </Inline>
          </Inline>

          <div className={styles.summaryStatsGrid}>
            <Text variant="body-sm">
              Đã phân công: <strong>{metrics.assignedCount}</strong>
            </Text>
            <Text variant="body-sm">
              Hoàn thành hôm nay: <strong>{metrics.completedToday}</strong>
            </Text>
            <Text variant="body-sm">
              Nhân sự sẵn sàng: <strong>{metrics.availableStaffCount}</strong>
            </Text>
            <Text variant="body-sm">
              Đang trực: <strong>{metrics.onDutyStaffCount}</strong> / {metrics.totalStaff}
            </Text>
            <Text variant="body-sm">
              Nghỉ ca: <strong>{metrics.offDutyStaffCount}</strong>
            </Text>
          </div>
        </Stack>
      </Card>
      </Stack>
    </div>
  );

  const filteredBookings = pendingBookings.filter((b) => {
    if (bookingListFilter === 'PENDING') {
      return (
        b.status === BookingStatus.CREATED ||
        b.status === BookingStatus.PENDING_CUSTOMER_CONFIRM ||
        b.status === BookingStatus.CONFIRMED
      );
    }
    if (bookingListFilter === 'CONVERTED') {
      return b.status === BookingStatus.CONVERTED;
    }
    return true;
  });

  const dispatchView = (
    <div style={{ height: '100%', overflowY: 'auto', paddingBottom: 24 }}>
      <Stack gap="md">
      <Card
        size="small"
        title={
          <Inline gap="xs" align="center" wrap>
            <FileText size={16} aria-hidden="true" />
            <span>Đơn đặt lịch ({filteredBookings.length})</span>
            <Inline gap="xs" align="center">
              <Button
                size="small"
                variant={bookingListFilter === 'PENDING' ? 'primary' : 'ghost'}
                onClick={() => setBookingListFilter('PENDING')}
              >
                Chờ xử lý
              </Button>
              <Button
                size="small"
                variant={bookingListFilter === 'CONVERTED' ? 'primary' : 'ghost'}
                onClick={() => setBookingListFilter('CONVERTED')}
              >
                Đã điều phối
              </Button>
              <Button
                size="small"
                variant={bookingListFilter === 'ALL' ? 'primary' : 'ghost'}
                onClick={() => setBookingListFilter('ALL')}
              >
                Tất cả
              </Button>
            </Inline>
          </Inline>
        }
        extra={
          <Button
            variant="secondary"
            size="small"
            disabled={loadingBookings || isOffline}
            onClick={() => void loadPendingBookings()}
            icon={<RefreshCw size={14} aria-hidden="true" />}
          >
            Làm mới
          </Button>
        }
      >
        {filteredBookings.length === 0 ? (
          <Text variant="caption" color="secondary">
            Chưa có đơn đặt lịch nào trong bộ lọc này.
          </Text>
        ) : (
          <Stack gap="xs">
            {filteredBookings.map((b) => {
              const isOwnedByOther =
                Boolean(b.assignedCoordinatorId) &&
                b.assignedCoordinatorId !== session.staff.id;
              const isUnclaimed = !b.assignedCoordinatorId;
              return (
              <div
                key={b.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: '1px solid var(--ds-color-border-subtle)',
                  background: 'var(--ds-color-bg-canvas)',
                }}
              >
                <div style={{ minWidth: 220, flex: '1 1 260px' }}>
                  <Inline gap="xs" align="center" wrap>
                    <Text weight="semibold" variant="body-sm">
                      #{b.id.slice(0, 8)} • {b.customer?.displayName || 'Khách hàng'}
                    </Text>
                    <StatusBadge status={b.status} />
                    <StatusBadge
                      status={
                        b.completeness === BookingCompleteness.COMPLETE ? 'ACTIVE' : 'PENDING_SYNC'
                      }
                      label={
                        b.completeness === BookingCompleteness.COMPLETE
                          ? 'Đầy đủ'
                          : 'Chưa đầy đủ'
                      }
                    />
                    <StatusBadge
                      status={isUnclaimed ? 'PENDING_SYNC' : 'ACTIVE'}
                      label={
                        isUnclaimed
                          ? 'Chưa có người nhận'
                          : isOwnedByOther
                            ? `Phụ trách: ${b.assignedCoordinatorName || 'Điều phối khác'}`
                            : 'Đang phụ trách'
                      }
                    />
                  </Inline>
                  <Text variant="caption" color="secondary">
                    {b.pickupAddress} → {b.dropoffAddress}
                  </Text>
                </div>
                <Inline gap="xs">
                  {isUnclaimed && (
                    <Button
                      variant="primary"
                      size="small"
                      loading={claimingBookingId === b.id}
                      onClick={async () => {
                        setClaimingBookingId(b.id);
                        try {
                          const res = await bookingService.claimBooking(b.id, 'staff');
                          if (res.success) {
                            await loadPendingBookings();
                          }
                        } finally {
                          setClaimingBookingId(null);
                        }
                      }}
                    >
                      Nhận đơn
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="small"
                    onClick={() => setActiveDocBookingId(b.id)}
                    icon={<FileText size={14} aria-hidden="true" />}
                  >
                    {isOwnedByOther ? 'Xem tờ đơn' : 'Mở tờ đơn'}
                  </Button>
                  {b.status === BookingStatus.CONFIRMED && !isOwnedByOther && (
                    <Button
                      variant="accent"
                      size="small"
                      onClick={() => setDispatchingBooking(b)}
                      icon={<Truck size={14} aria-hidden="true" />}
                    >
                      Điều phối nhân sự
                    </Button>
                  )}
                </Inline>
              </div>
              );
            })}
          </Stack>
        )}
      </Card>

      <DispatchBoard
        initialJobs={jobs as unknown as CoordinatorJobModel[] | undefined}
        initialStaff={realStaffProfiles}
        service={service}
        showMetrics={false}
        initialMetricFilter={selectedMetricFilter}
        onAssignStaff={
          jobs
            ? async (req) => {
                const target = jobs.find((j) => j.id === req.jobId);
                const staffIds =
                  req.staffIds && req.staffIds.length > 0
                    ? req.staffIds
                    : req.staffId
                      ? [req.staffId]
                      : [];
                const res = await bookingService.reassignJobStaff(req.jobId, {
                  staffId: staffIds[0],
                  staffIds,
                  expectedVersion: target?.version,
                });
                if (!res.success) {
                  if (res.error?.statusCode === 409 || res.error?.code === 'OCC_CONFLICT') {
                    handleWorkspaceRefresh();
                    throw new Error(
                      `OCC_CONFLICT (409): ${res.error.message || 'Phiên bản đơn hàng đã thay đổi.'}`
                    );
                  }
                  throw new Error(res.error?.message || 'Không thể phân công lại nhân sự.');
                }
              }
            : undefined
        }
        onStatusChange={
          jobs
            ? async (jobId, status, reason) => {
                const target = jobs.find((j) => j.id === jobId);
                const res = await bookingService.updateJobStatus(jobId, {
                  status: status as unknown as JobStatus,
                  expectedVersion: target?.version,
                  abandonedReason: reason,
                });
                if (!res.success) {
                  if (res.error?.statusCode === 409 || res.error?.code === 'OCC_CONFLICT') {
                    handleWorkspaceRefresh();
                    throw new Error(
                      `OCC_CONFLICT (409): ${res.error.message || 'Phiên bản đơn hàng đã thay đổi.'}`
                    );
                  }
                  throw new Error(res.error?.message || 'Không thể cập nhật trạng thái đơn.');
                }
              }
            : undefined
        }
        onRefresh={() => {
          void loadPendingBookings();
          void loadRealStaffCandidates();
          handleWorkspaceRefresh();
        }}
      />
      </Stack>
    </div>
  );

  const mapView = (
    <Suspense fallback={<div style={{ padding: 16 }}>Đang tải bản đồ điều phối...</div>}>
      <DispatchBigMapView onRefresh={handleWorkspaceRefresh} />
    </Suspense>
  );

  const staffView = (
    <StaffManagementView
      service={service}
      onRefresh={handleWorkspaceRefresh}
    />
  );

  const presenceView = (
    <div style={{ height: '100%', overflowY: 'auto', paddingBottom: 24 }}>
      <CoordinatorPresencePanel />
    </div>
  );

  const inboxView = (
    <CoordinatorInboxView
      token={session.token}
      currentCoordinatorId={session.staff.id}
      isOffline={isOffline}
      jobs={jobs}
    />
  );

  const workspaceBody = (
    <>
      {isOffline && (
        <div className={styles.alertSection}>
          <OfflineBanner
            isOffline={isOffline}
            message="Đang ngoại tuyến — Dữ liệu vận hành đang được hiển thị từ bộ nhớ đệm thiết bị và có thể chưa phản ánh các cập nhật mới nhất từ nhân viên hiện trường."
          />
        </div>
      )}

      {isEmbeddedInShell ? (
        activeTab === 'metrics'
          ? metricsView
          : activeTab === 'dispatch'
            ? dispatchView
            : activeTab === 'map'
              ? mapView
              : activeTab === 'presence'
                ? presenceView
                : activeTab === 'inbox'
                  ? inboxView
                  : staffView
      ) : (
        <Tabs
          activeKey={activeTab}
          onChange={(key) => handleTabChange(key as CoordinatorModuleTab)}
          size="large"
          className={styles.workspaceTabs}
          items={[
            {
              key: 'metrics',
              label: (
                <span className={styles.tabLabelInline}>
                  <BarChart3 size={16} aria-hidden="true" />
                  <span>Bảng chỉ số</span>
                </span>
              ),
              children: metricsView,
            },
            {
              key: 'dispatch',
              label: (
                <span className={styles.tabLabelInline}>
                  <LayoutGrid size={16} aria-hidden="true" />
                  <span>Đơn hàng</span>
                </span>
              ),
              children: dispatchView,
            },
            {
              key: 'map',
              label: (
                <span className={styles.tabLabelInline}>
                  <MapIcon size={16} aria-hidden="true" />
                  <span>Bản đồ điều phối</span>
                </span>
              ),
              children: mapView,
            },
            {
              key: 'staff',
              label: (
                <span className={styles.tabLabelInline}>
                  <Users size={16} aria-hidden="true" />
                  <span>Đội ngũ nhân sự</span>
                </span>
              ),
              children: staffView,
            },
            {
              key: 'presence',
              label: (
                <span className={styles.tabLabelInline}>
                  <Activity size={16} aria-hidden="true" />
                  <span>Trực tuyến</span>
                </span>
              ),
              children: presenceView,
            },
            {
              key: 'inbox',
              label: (
                <span className={styles.tabLabelInline}>
                  <MessageSquare size={16} aria-hidden="true" />
                  <span>Hộp thư</span>
                </span>
              ),
              children: inboxView,
            },
          ]}
        />
      )}

      <BookingDocumentSheet
        open={Boolean(activeDocBookingId)}
        actorRole="coordinator"
        bookingId={activeDocBookingId}
        onClose={() => setActiveDocBookingId(null)}
        onSaved={() => {
          void loadPendingBookings();
          onRefresh?.();
        }}
      />

      <BookingDispatchModal
        booking={dispatchingBooking}
        open={Boolean(dispatchingBooking)}
        onClose={() => setDispatchingBooking(null)}
        onDispatched={() => {
          void loadPendingBookings();
          void loadRealStaffCandidates();
          onRefresh?.();
        }}
      />
    </>
  );

  return (
    <div
      className={`${styles.workspaceWrapper} ${
        isEmbeddedInShell ? styles.workspaceWrapperEmbedded : ''
      }`.trim()}
      data-density="compact"
    >
      {!isEmbeddedInShell && (
        <CoordinatorWorkspaceHeader
          session={session}
          isOnline={!isOffline}
          onLogout={onLogout}
          activeTab={activeTab === 'metrics' ? 'dispatch' : activeTab}
          onTabChange={handleTabChange}
          incidentCount={metrics.incidentCount}
          pendingCount={metrics.pendingAssignment}
        />
      )}

      {isEmbeddedInShell ? (
        <section className={styles.contentContainerEmbedded}>{workspaceBody}</section>
      ) : (
        <main className={styles.contentContainer}>{workspaceBody}</main>
      )}
    </div>
  );
};
