import React from 'react';
import { JobModel } from '@student-moving/shared';
import { AccessDeniedState, OfflineBanner, type StaffModuleTab } from '@/design-system';
import { StaffSession } from '../../../services/auth.service';
import { AssignedJobList } from './AssignedJobList';
import { StaffCheckinView } from './StaffCheckinView';
import { StaffInboxView } from './StaffInboxView';
import { StaffIncidentView } from './StaffIncidentView';
import type { StaffJobFilterGroup } from './jobQuickHelpers';
import type { StaffAttendanceController } from './useStaffAttendance';
import styles from './StaffWorkspace.module.css';

export interface StaffWorkspaceProps {
  session: StaffSession;
  jobs: JobModel[];
  isLoading?: boolean;
  isOffline: boolean;
  isSyncing: boolean;
  pendingSyncCount: number;
  activeTab?: StaffModuleTab;
  attendanceController?: StaffAttendanceController;
  onSelectJob: (jobId: string) => void;
  onTriggerSync?: () => void;
  onOpenSyncDrawer: () => void;
  onInboxUnreadChange?: (count: number) => void;
  onLogout: () => void;
  onRefresh?: () => void;
  hideHeader?: boolean;
}

const TAB_TO_FILTER: Record<Exclude<StaffModuleTab, 'checkin' | 'inbox' | 'incident'>, StaffJobFilterGroup> = {
  jobs: 'ALL',
  active: 'ACTIVE',
  history: 'COMPLETED',
};

export const StaffWorkspace: React.FC<StaffWorkspaceProps> = ({
  session,
  jobs,
  isLoading = false,
  isOffline,
  activeTab = 'jobs',
  attendanceController,
  onSelectJob,
  onInboxUnreadChange,
  onLogout,
  onRefresh,
}) => {
  const isAuthorizedStaff = session.staff.role === 'STAFF';

  if (!isAuthorizedStaff) {
    return (
      <div className={styles.workspaceWrapper}>
        <AccessDeniedState
          userName={session.staff.displayName}
          currentRole={session.staff.role}
          targetArea="Khu vực Nhân viên hiện trường"
          onLogout={onLogout}
        />
      </div>
    );
  }

  const isInboxTab = activeTab === 'inbox';

  return (
    <div
      className={`${styles.workspaceWrapper} ${
        isInboxTab ? styles.workspaceWrapperFlush : ''
      }`.trim()}
    >
      <div
        className={`${styles.contentContainer} ${
          isInboxTab ? styles.contentContainerFlush : ''
        }`.trim()}
      >
        <OfflineBanner isOffline={isOffline} />

        {activeTab === 'checkin' ? (
          attendanceController ? (
            <StaffCheckinView
              staffName={session.staff.displayName}
              jobs={jobs}
              isOffline={isOffline}
              attendanceController={attendanceController}
              onSelectJob={onSelectJob}
            />
          ) : null
        ) : activeTab === 'incident' ? (
          <StaffIncidentView
            jobs={jobs}
            isOffline={isOffline}
            onIncidentReported={onRefresh}
          />
        ) : activeTab === 'inbox' ? (
          <StaffInboxView
            token={session.token}
            staffId={session.staff.id}
            isOffline={isOffline}
            jobs={jobs}
            onUnreadCountChange={onInboxUnreadChange}
          />
        ) : (
          <AssignedJobList
            staffId={session.staff.id}
            jobs={jobs}
            isLoading={isLoading}
            isOffline={isOffline}
            initialFilterGroup={TAB_TO_FILTER[activeTab]}
            onSelectJob={onSelectJob}
            onRefresh={onRefresh}
          />
        )}
      </div>
    </div>
  );
};
