import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  LayoutGrid,
  LogOut,
  Map as MapIcon,
  MessageSquare,
  Users,
} from 'lucide-react';
import { Button } from '@/design-system';
import { StaffSession } from '../../../services/auth.service';
import { StaffAvatar } from '../components/StaffAvatar';
import { StaffAvatarModal } from '../components/StaffAvatarModal';
import styles from './CoordinatorWorkspace.module.css';

export type CoordinatorWorkspaceTab = 'metrics' | 'dispatch' | 'map' | 'staff' | 'presence' | 'inbox';

const TAB_PAGE_TITLES: Record<CoordinatorWorkspaceTab, string> = {
  metrics: 'BẢNG CHỈ SỐ VẬN HÀNH',
  dispatch: 'ĐIỀU PHỐI ĐƠN HÀNG',
  map: 'BẢN ĐỒ ĐIỀU PHỐI TẬP TRUNG',
  staff: 'QUẢN LÝ ĐỘI NGŨ NHÂN SỰ',
  presence: 'TRẠNG THÁI TRỰC TUYẾN',
  inbox: 'HỘP THƯ ĐIỀU PHỐI',
};

export interface CoordinatorWorkspaceHeaderProps {
  session: StaffSession;
  isOnline: boolean;
  onLogout: () => void;
  activeTab?: CoordinatorWorkspaceTab;
  onTabChange?(tab: CoordinatorWorkspaceTab): void;
  incidentCount?: number;
  pendingCount?: number;
}

export const CoordinatorWorkspaceHeader: React.FC<CoordinatorWorkspaceHeaderProps> = ({
  session,
  isOnline: _isOnline,
  onLogout,
  activeTab = 'dispatch',
  onTabChange,
  incidentCount: _incidentCount = 0,
  pendingCount = 0,
}) => {
  const pageTitle = TAB_PAGE_TITLES[activeTab] ?? TAB_PAGE_TITLES.dispatch;
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);

  return (
    <div className={styles.headerWrapper}>
      <header className={styles.headerContainer}>
        <div className={styles.headerInner}>
          {/* System Identity */}
          <div className={styles.brandGroup}>
            <span className={styles.systemEyebrow}>Hệ thống vận hành nội bộ</span>
            <h2 className={styles.systemTitle}>Trung Tâm Điều Phối Vận Hành</h2>
          </div>

          {/* Active Page Title */}
          <h1 className={styles.headerPageTitle} data-testid="coordinator-header-title">
            {pageTitle}
          </h1>

          {/* Operational Status & Session Controls */}
          <div className={styles.headerActions}>
            <button
              type="button"
              onClick={() => setAvatarModalOpen(true)}
              className={styles.userCard}
              style={{ cursor: 'pointer' }}
              title="Cập nhật ảnh đại diện"
              aria-label="Cập nhật ảnh đại diện điều phối viên"
            >
              <StaffAvatar
                avatarKey={session.staff.avatarKey}
                displayName={session.staff.displayName}
                size={28}
                roleVariant="coordinator"
              />
              <span className={styles.userName}>{session.staff.displayName}</span>
              <span className={styles.rolePill}>Điều phối viên</span>
            </button>

            <Button
              variant="secondary"
              size="middle"
              onClick={onLogout}
              icon={<LogOut size={15} aria-hidden="true" />}
            >
              Đăng xuất
            </Button>
          </div>
        </div>
      </header>

      {/* Quick Module Switcher Tabs in Sub-Header */}
      {onTabChange && (
        <div className={styles.subHeader}>
          <div className={styles.subHeaderInner}>
            <nav className={styles.headerNavGroup} aria-label="Điều hướng phân hệ điều phối">
              <Button
                variant={activeTab === 'metrics' ? 'primary' : 'secondary'}
                icon={<BarChart3 size={15} aria-hidden="true" />}
                aria-pressed={activeTab === 'metrics'}
                onClick={() => onTabChange('metrics')}
              >
                Bảng chỉ số
              </Button>
              <Button
                variant={activeTab === 'dispatch' ? 'primary' : 'secondary'}
                icon={<LayoutGrid size={15} aria-hidden="true" />}
                aria-pressed={activeTab === 'dispatch'}
                onClick={() => onTabChange('dispatch')}
              >
                <span>Bàn điều phối (Dispatch Board)</span>
                {pendingCount > 0 && (
                  <span
                    className={`${styles.tabCounterBadge} ${
                      activeTab === 'dispatch' ? styles.tabCounterBadgeActive : ''
                    }`.trim()}
                    aria-label={`${pendingCount} đơn chờ phân công`}
                  >
                    {pendingCount > 99 ? '99+' : pendingCount}
                  </span>
                )}
              </Button>
              <Button
                variant={activeTab === 'map' ? 'primary' : 'secondary'}
                icon={<MapIcon size={15} aria-hidden="true" />}
                aria-pressed={activeTab === 'map'}
                onClick={() => onTabChange('map')}
              >
                Bản đồ điều phối (Big Map)
              </Button>
              <Button
                variant={activeTab === 'staff' ? 'primary' : 'secondary'}
                icon={<Users size={15} aria-hidden="true" />}
                aria-pressed={activeTab === 'staff'}
                onClick={() => onTabChange('staff')}
              >
                Đội ngũ nhân sự (Staff Directory)
              </Button>
              <Button
                variant={activeTab === 'presence' ? 'primary' : 'secondary'}
                icon={<Activity size={15} aria-hidden="true" />}
                aria-pressed={activeTab === 'presence'}
                onClick={() => onTabChange('presence')}
              >
                Trực tuyến
              </Button>
              <Button
                variant={activeTab === 'inbox' ? 'primary' : 'secondary'}
                icon={<MessageSquare size={15} aria-hidden="true" />}
                aria-pressed={activeTab === 'inbox'}
                onClick={() => onTabChange('inbox')}
              >
                Hộp thư (Inbox)
              </Button>
            </nav>
          </div>
        </div>
      )}

      <StaffAvatarModal
        open={avatarModalOpen}
        onClose={() => setAvatarModalOpen(false)}
        displayName={session.staff.displayName}
        currentAvatarKey={session.staff.avatarKey}
        roleVariant="coordinator"
      />
    </div>
  );
};
