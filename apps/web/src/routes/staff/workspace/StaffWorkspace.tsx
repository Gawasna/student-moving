import React from 'react';
import { Alert, Button } from 'antd';
import { WarningOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { JobModel } from '@student-moving/shared';
import { StaffSession } from '../../../services/auth.service';
import { StaffWorkspaceHeader } from './StaffWorkspaceHeader';
import { AssignedJobList } from './AssignedJobList';
import styles from './StaffWorkspace.module.css';

export interface StaffWorkspaceProps {
  session: StaffSession;
  jobs: JobModel[];
  isLoading?: boolean;
  isOffline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  onSelectJob: (jobId: string) => void;
  onOpenSyncDrawer: () => void;
  onLogout: () => void;
  onRefresh?: () => void;
  onChangeRole?: () => void;
}

export const StaffWorkspace: React.FC<StaffWorkspaceProps> = ({
  session,
  jobs,
  isLoading = false,
  isOffline,
  isSyncing,
  pendingSyncCount,
  onSelectJob,
  onOpenSyncDrawer,
  onLogout,
  onRefresh,
  onChangeRole,
}) => {
  // Section 8: Authorization Boundary Check
  const isAuthorizedStaff = session.staff.role === 'STAFF';

  if (!isAuthorizedStaff) {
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
                  Tài khoản <strong>{session.staff.displayName}</strong> hiện có vai trò{' '}
                  <strong>{session.staff.role}</strong>, không có quyền truy cập vào Khu vực Nhân viên hiện trường.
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
      {/* Shell Header (Section 11) */}
      <StaffWorkspaceHeader
        session={session}
        isOnline={!isOffline}
        isSyncing={isSyncing}
        pendingSyncCount={pendingSyncCount}
        onOpenSyncDrawer={onOpenSyncDrawer}
        onLogout={onLogout}
      />

      <main className={styles.contentContainer}>
        {/* Offline Banner (Section 15, 16) */}
        {isOffline && (
          <div className={styles.alertSection}>
            <Alert
              type="warning"
              showIcon
              message="Chế độ ngoại tuyến"
              description="Bạn đang làm việc ngoại tuyến. Mọi thao tác kiểm kê, ảnh và ký nhận vẫn được lưu trữ an toàn trên thiết bị và tự động gửi lên máy chủ khi kết nối trở lại."
            />
          </div>
        )}

        {/* Workspace Title & Priority (Section 12, 13) */}
        <section className={styles.workspaceTitleSection}>
          <h1 className={styles.pageTitle}>CÔNG VIỆC ĐƯỢC PHÂN CÔNG</h1>
          <p className={styles.pageSubtitle}>
            Xem danh sách công việc chuyển trọ được giao. Bấm "Thực hiện" để kiểm kê, chụp ảnh hiện trường và nghiệm thu bàn giao.
          </p>
        </section>

        {/* Assigned Jobs List (Section 13, 14) */}
        <AssignedJobList
          jobs={jobs}
          isLoading={isLoading}
          isOffline={isOffline}
          onSelectJob={onSelectJob}
          onRefresh={onRefresh}
        />
      </main>
    </div>
  );
};
