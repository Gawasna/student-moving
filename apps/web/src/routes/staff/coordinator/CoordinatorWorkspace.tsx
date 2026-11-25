import React, { useState, useEffect, useCallback } from 'react';
import { Tabs } from 'antd';
import { LayoutGrid, Users } from 'lucide-react';
import { JobModel } from '@student-moving/shared';
import { AccessDeniedState, OfflineBanner } from '@/design-system';
import { StaffSession } from '../../../services/auth.service';
import { CoordinatorWorkspaceHeader } from './CoordinatorWorkspaceHeader';
import { DispatchBoard } from './components/DispatchBoard';
import { StaffManagementView } from './components/StaffManagementView';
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
  initialTab?: 'dispatch' | 'staff';
  activeTab?: 'dispatch' | 'staff';
  service?: CoordinatorMockService;
  onTabChange?: (tab: 'dispatch' | 'staff') => void;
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
  const [internalActiveTab, setInternalActiveTab] = useState<'dispatch' | 'staff'>(initialTab);
  const activeTab = controlledActiveTab ?? internalActiveTab;
  const [metrics, setMetrics] = useState<DispatchOverviewMetrics>(DEFAULT_METRICS);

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

  const handleTabChange = (key: 'dispatch' | 'staff') => {
    setInternalActiveTab(key);
    onTabChange?.(key);
    loadMetrics();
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

  const dispatchView = (
    <DispatchBoard
      initialJobs={jobs as unknown as CoordinatorJobModel[] | undefined}
      service={service}
      onRefresh={handleWorkspaceRefresh}
    />
  );

  const staffView = (
    <StaffManagementView
      service={service}
      onRefresh={handleWorkspaceRefresh}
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

      {/* Title & Purpose */}
      <section className={styles.workspaceTitleSection}>
        <h1 className={styles.pageTitle}>
          {activeTab === 'dispatch' ? 'ĐIỀU PHỐI VẬN HÀNH' : 'QUẢN LÝ ĐỘI NGŨ NHÂN SỰ & CA TRỰC'}
        </h1>
        <p className={styles.pageSubtitle}>
          {activeTab === 'dispatch'
            ? 'Theo dõi tiến độ di chuyển, gán nhân sự cho các đơn dọn phòng trọ và xử lý sự cố phát sinh theo thời gian thực.'
            : 'Theo dõi tình trạng trực ca, năng lực chuyên môn, tỉ lệ tải công việc và điều chỉnh hồ sơ nhân sự thực địa.'}
        </p>
      </section>

      {isEmbeddedInShell ? (
        activeTab === 'dispatch' ? dispatchView : staffView
      ) : (
        <Tabs
          activeKey={activeTab}
          onChange={(key) => handleTabChange(key as 'dispatch' | 'staff')}
          size="large"
          className={styles.workspaceTabs}
          items={[
            {
              key: 'dispatch',
              label: (
                <span className={styles.tabLabelInline}>
                  <LayoutGrid size={16} aria-hidden="true" />
                  <span>Bàn điều phối (Dispatch Board)</span>
                </span>
              ),
              children: dispatchView,
            },
            {
              key: 'staff',
              label: (
                <span className={styles.tabLabelInline}>
                  <Users size={16} aria-hidden="true" />
                  <span>Đội ngũ nhân sự (Staff Directory)</span>
                </span>
              ),
              children: staffView,
            },
          ]}
        />
      )}
    </>
  );

  return (
    <div className={styles.workspaceWrapper} data-density="compact">
      {!isEmbeddedInShell && (
        <CoordinatorWorkspaceHeader
          session={session}
          isOnline={!isOffline}
          onLogout={onLogout}
          activeTab={activeTab}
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
