import React, { Suspense, lazy, useState, useEffect, useCallback } from 'react';
import { Card, Tabs } from 'antd';
import {
  Activity,
  BarChart3,
  Clock,
  LayoutGrid,
  Map as MapIcon,
  Truck,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { JobModel } from '@student-moving/shared';
import {
  AccessDeniedState,
  Button,
  CoordinatorModuleTab,
  Heading,
  Inline,
  OfflineBanner,
  Stack,
  Text,
} from '@/design-system';
import { StaffSession } from '../../../services/auth.service';
import { CoordinatorWorkspaceHeader } from './CoordinatorWorkspaceHeader';
import {
  DispatchBoard,
  DispatchMetricFilterKey,
} from './components/DispatchBoard';
import { DispatchMetricsBar } from './components/DispatchMetricsBar';
import { StaffManagementView } from './components/StaffManagementView';
import { CoordinatorPresencePanel } from './components/CoordinatorPresencePanel';

const DispatchBigMapView = lazy(() =>
  import('./components/DispatchBigMapView').then((m) => ({
    default: m.DispatchBigMapView,
  }))
);
import {
  CoordinatorMockService,
  coordinatorMockService,
} from './coordinatorMockService';
import { CoordinatorJobModel, DispatchOverviewMetrics } from './types';
import styles from './CoordinatorWorkspace.module.css';

export interface CoordinatorWorkspaceProps {
  session: StaffSession;
  jobs?: JobModel[];
  isLoading?: boolean;
  isOffline: boolean;
  onLogout: () => void;
  onRefresh?: () => void;
  onChangeRole?: () => void;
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
  onChangeRole,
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

  const isEmbeddedInShell = Boolean(embeddedInShell || hideHeader);

  // Load KPI overview metrics
  const loadMetrics = useCallback(async () => {
    try {
      const data = await service.getOverviewMetrics();
      setMetrics(data);
      onMetricsChange?.(data);
    } catch (err) {
      console.error('Failed to load coordinator workspace metrics:', err);
    }
  }, [service, onMetricsChange]);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics, activeTab]);

  const handleTabChange = (key: CoordinatorModuleTab) => {
    setInternalActiveTab(key);
    onTabChange?.(key);
    loadMetrics();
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
            onChangeRole={onChangeRole}
            onLogout={onLogout}
          />
        </div>
      </div>
    );
  }

  const handleWorkspaceRefresh = () => {
    loadMetrics();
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

        <Card size="small">
        <Stack gap="md">
          <Inline justify="space-between" align="center" wrap>
            <Stack gap="xs">
              <Heading level={3}>Tóm tắt trạng thái vận hành & nhân sự</Heading>
              <Text variant="secondary">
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

          <Inline gap="lg" wrap>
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
          </Inline>
        </Stack>
      </Card>
      </Stack>
    </div>
  );

  const dispatchView = (
    <DispatchBoard
      initialJobs={jobs as unknown as CoordinatorJobModel[] | undefined}
      service={service}
      showMetrics={false}
      initialMetricFilter={selectedMetricFilter}
      onRefresh={handleWorkspaceRefresh}
    />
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

  const presenceView = <CoordinatorPresencePanel />;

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
          ]}
        />
      )}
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
