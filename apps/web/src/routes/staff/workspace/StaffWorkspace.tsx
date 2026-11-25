import React from 'react';
import { JobModel } from '@student-moving/shared';
import { AccessDeniedState, OfflineBanner } from '@/design-system';
import { StaffSession } from '../../../services/auth.service';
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
  hideHeader?: boolean;
}

export const StaffWorkspace: React.FC<StaffWorkspaceProps> = ({
  session,
  jobs,
  isLoading = false,
  isOffline,
  onSelectJob,
  onLogout,
  onRefresh,
  onChangeRole,
}) => {
  const isAuthorizedStaff = session.staff.role === 'STAFF';

  if (!isAuthorizedStaff) {
    return (
      <div className={styles.workspaceWrapper}>
        <AccessDeniedState
          userName={session.staff.displayName}
          currentRole={session.staff.role}
          targetArea="Khu vực Nhân viên hiện trường"
          onChangeRole={onChangeRole}
          onLogout={onLogout}
        />
      </div>
    );
  }

  return (
    <div className={styles.workspaceWrapper}>
      <div className={styles.contentContainer}>
        <OfflineBanner isOffline={isOffline} />

        <section className={styles.workspaceTitleSection}>
          <h1 className={styles.pageTitle}>CÔNG VIỆC ĐƯỢC PHÂN CÔNG</h1>
          <p className={styles.pageSubtitle}>
            Xem danh sách công việc chuyển trọ được giao. Bấm &ldquo;Thực hiện&rdquo; để kiểm kê, chụp ảnh hiện trường và nghiệm thu bàn giao.
          </p>
        </section>

        <AssignedJobList
          jobs={jobs}
          isLoading={isLoading}
          isOffline={isOffline}
          onSelectJob={onSelectJob}
          onRefresh={onRefresh}
        />
      </div>
    </div>
  );
};
