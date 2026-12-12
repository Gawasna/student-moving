import React, { useEffect, useState } from 'react';
import { ArrowLeft, CalendarClock, Wrench } from 'lucide-react';
import {
  AccessDeniedState,
  Button,
  ErrorState,
  OfflineBanner,
} from '@/design-system';
import { RoleOption } from './RoleOption';
import { StaffAuthForm } from './StaffAuthForm';
import { authService, StaffSession } from '../../services/auth.service';
import styles from './StaffEntryPage.module.css';

export interface StaffEntryPageProps {
  roleParam?: string | null;
  isOffline: boolean;
  staffOnlyMode?: boolean;
  onSelectRole: (role: 'staff' | 'coordinator' | null) => void;
  onAuthSuccess: (session: StaffSession) => void;
  onExitToPublic: () => void;
}

export const StaffEntryPage: React.FC<StaffEntryPageProps> = ({
  roleParam,
  isOffline,
  staffOnlyMode = false,
  onSelectRole,
  onAuthSuccess,
  onExitToPublic,
}) => {
  const effectiveRoleParam = staffOnlyMode ? 'staff' : roleParam;
  const normalizedRole = effectiveRoleParam ? effectiveRoleParam.trim().toLowerCase() : null;
  const isValidRole = normalizedRole === 'staff' || normalizedRole === 'coordinator';
  const isInvalidRole = normalizedRole !== null && !isValidRole;

  const [existingSessionMismatch, setExistingSessionMismatch] = useState<StaffSession | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const existingSession = authService.getStaffSession();
    if (!existingSession) return;

    if (normalizedRole === 'staff' && existingSession.staff.role !== 'STAFF') {
      setExistingSessionMismatch(existingSession);
      return;
    }
    if (normalizedRole === 'coordinator' && existingSession.staff.role !== 'COORDINATOR') {
      setExistingSessionMismatch(existingSession);
      return;
    }

    onAuthSuccess(existingSession);
  }, [normalizedRole, onAuthSuccess]);

  return (
    <div className={styles.pageWrapper}>
      <div className={styles.gatewayCard}>
        {existingSessionMismatch ? (
          <AccessDeniedState
            title="Không có quyền truy cập"
            userName={existingSessionMismatch.staff.displayName}
            currentRole={existingSessionMismatch.staff.role}
            targetArea={`vai trò ${normalizedRole === 'staff' ? 'Nhân viên' : 'Điều phối'}`}
            onChangeRole={() => {
              setExistingSessionMismatch(null);
              onSelectRole(null);
            }}
            onLogout={() => {
              authService.clearStaffSession();
              setExistingSessionMismatch(null);
            }}
          />
        ) : null}

        {!existingSessionMismatch && isInvalidRole ? (
          <div>
            <div className={styles.introSection}>
              <div className={styles.badgeRow}>
                <span className={styles.badge}>Lỗi định tuyến</span>
              </div>
              <h1 className={styles.title}>VAI TRÒ KHÔNG HỢP LỆ</h1>
              <p className={styles.subtitle}>
                Tham số vai trò trên đường dẫn không được hỗ trợ trong hệ thống vận hành.
              </p>
            </div>

            <div className={styles.alertBox}>
              <ErrorState
                title="Yêu cầu truy cập không hợp lệ"
                message={`Giá trị vai trò "?role=${roleParam}" không tồn tại. Hệ thống chỉ hỗ trợ vai trò "staff" hoặc "coordinator".`}
                isDataSafe={false}
              />
            </div>

            <Button
              variant="primary"
              touchSize="field"
              block
              onClick={() => onSelectRole(null)}
              icon={<ArrowLeft size={16} aria-hidden="true" />}
            >
              Quay lại chọn vai trò
            </Button>
          </div>
        ) : null}

        {!existingSessionMismatch && !normalizedRole ? (
          <div>
            <div className={styles.introSection}>
              <div className={styles.badgeRow}>
                <span className={styles.badge}>Hệ thống nội bộ</span>
              </div>
              <h1 className={styles.title}>DÀNH CHO NHÂN VIÊN</h1>
              <p className={styles.subtitle}>
                Chọn vai trò để tiếp tục vào hệ thống vận hành.
              </p>
            </div>

            <OfflineBanner
              isOffline={isOffline}
              message="Bạn đang ngoại tuyến. Nếu chưa có phiên làm việc trước đó, bạn sẽ cần kết nối mạng để đăng nhập."
            />

            <div className={styles.roleSelectionGroup}>
              <RoleOption
                role="staff"
                title="NHÂN VIÊN"
                description="Thực hiện và cập nhật công việc được phân công."
                icon={<Wrench size={18} />}
                onSelect={(r) => onSelectRole(r)}
              />

              <RoleOption
                role="coordinator"
                title="ĐIỀU PHỐI"
                description="Theo dõi và xử lý công việc vận hành."
                icon={<CalendarClock size={18} />}
                onSelect={(r) => onSelectRole(r)}
              />
            </div>
          </div>
        ) : null}

        {!existingSessionMismatch && isValidRole ? (
          <StaffAuthForm
            role={normalizedRole as 'staff' | 'coordinator'}
            isOffline={isOffline}
            staffOnlyMode={staffOnlyMode}
            onBackToRoleSelection={() => onSelectRole(null)}
            onAuthSuccess={onAuthSuccess}
          />
        ) : null}

        <div className={styles.supportingFooter}>
          <span>v0.1.0 · {staffOnlyMode ? 'Staff Mobile App' : 'Cổng vận hành nội bộ'}</span>
          {!staffOnlyMode ? (
            <Button
              variant="ghost"
              touchSize="field"
              className={styles.publicExitButton}
              onClick={onExitToPublic}
              icon={<ArrowLeft size={14} aria-hidden="true" />}
            >
              Về trang dịch vụ
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  );
};
