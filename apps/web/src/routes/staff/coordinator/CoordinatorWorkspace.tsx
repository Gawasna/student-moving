import React, { useState, useEffect, useCallback } from 'react';
import { Alert, Button, Tabs } from 'antd';
import {
  WarningOutlined,
  ArrowLeftOutlined,
  AppstoreOutlined,
  TeamOutlined,
} from '@ant-design/icons';
import { JobModel } from '@student-moving/shared';
import { StaffSession } from '../../../services/auth.service';
import { CoordinatorWorkspaceHeader } from './CoordinatorWorkspaceHeader';
import { DispatchBoard } from './components/DispatchBoard';
import { StaffManagementView } from './components/StaffManagementView';
import {
  CoordinatorMockService,
  coordinatorMockService,
} from './coordinatorMockService';
import { DispatchOverviewMetrics } from './types';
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
  service?: CoordinatorMockService;
  onTabChange?: (tab: 'dispatch' | 'staff') => void;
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
  service = coordinatorMockService,
  onTabChange,
}) => {
  const [activeTab, setActiveTab] = useState<'dispatch' | 'staff'>(initialTab);
  const [metrics, setMetrics] = useState<DispatchOverviewMetrics>(DEFAULT_METRICS);

  // Load KPI overview metrics
  const loadMetrics = useCallback(async () => {
    try {
      const data = await service.getOverviewMetrics();
      setMetrics(data);
    } catch (err) {
      console.error('Failed to load coordinator workspace metrics:', err);
    }
  }, [service]);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics, activeTab]);

  const handleTabChange = (key: 'dispatch' | 'staff') => {
    setActiveTab(key);
    onTabChange?.(key);
    loadMetrics();
  };

  // Section 8: Authorization Boundary Check
  const isAuthorizedCoordinator = session?.staff?.role === 'COORDINATOR';

  if (!isAuthorizedCoordinator) {
    return (
      <div className={styles.workspaceWrapper}>
        <div className={styles.contentContainer} style={{ paddingTop: 48, maxWidth: 600 }}>
          <Alert
            type="error"
            showIcon
            icon={<WarningOutlined />}
            message="Không có quyền truy cập"
            description={
              <div>
                <p style={{ margin: '8px 0 16px 0', lineHeight: 1.5 }}>
                  Tài khoản <strong>{session?.staff?.displayName || 'Người dùng'}</strong> hiện có vai trò{' '}
                  <strong>{session?.staff?.role || 'Chưa xác định'}</strong>, không có quyền truy cập vào Cổng Điều phối vận hành.
                </p>
                <div style={{ display: 'flex', gap: 12 }}>
                  {onChangeRole && (
                    <Button type="primary" onClick={onChangeRole} icon={<ArrowLeftOutlined />}>
                      Chọn vai trò khác
                    </Button>
                  )}
                  <Button onClick={onLogout}>
                    Đăng xuất tài khoản
                  </Button>
                </div>
              </div>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <div className={styles.workspaceWrapper}>
      {/* Shell Header */}
      <CoordinatorWorkspaceHeader
        session={session}
        isOnline={!isOffline}
        onLogout={onLogout}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        incidentCount={metrics.incidentCount}
        pendingCount={metrics.pendingAssignment}
      />

      <main className={styles.contentContainer}>
        {/* Offline Banner with Stale Data Warning */}
        {isOffline && (
          <div className={styles.alertSection}>
            <Alert
              type="warning"
              showIcon
              message="Đang ngoại tuyến"
              description="Dữ liệu vận hành đang được hiển thị từ bộ nhớ đệm thiết bị và có thể chưa phản ánh các cập nhật mới nhất từ nhân viên hiện trường."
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

        {/* Main Workspace Navigation Tabs */}
        <Tabs
          activeKey={activeTab}
          onChange={(key) => handleTabChange(key as 'dispatch' | 'staff')}
          size="large"
          style={{ marginBottom: 20 }}
          items={[
            {
              key: 'dispatch',
              label: (
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <AppstoreOutlined />
                  Bàn điều phối (Dispatch Board)
                </span>
              ),
              children: (
                <DispatchBoard
                  initialJobs={jobs as any}
                  service={service}
                  onRefresh={() => {
                    loadMetrics();
                    onRefresh?.();
                  }}
                />
              ),
            },
            {
              key: 'staff',
              label: (
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <TeamOutlined />
                  Đội ngũ nhân sự (Staff Directory)
                </span>
              ),
              children: (
                <StaffManagementView
                  service={service}
                  onRefresh={() => {
                    loadMetrics();
                    onRefresh?.();
                  }}
                />
              ),
            },
          ]}
        />
      </main>
    </div>
  );
};
