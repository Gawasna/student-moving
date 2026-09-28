import React, { useEffect } from 'react';
import { Alert, Button } from 'antd';
import { ToolOutlined, ScheduleOutlined, ArrowLeftOutlined } from '@ant-design/icons';
import { RoleOption } from './RoleOption';
import { StaffAuthForm } from './StaffAuthForm';
import { authService, StaffSession } from '../../services/auth.service';
import styles from './StaffEntryPage.module.css';

export interface StaffEntryPageProps {
  roleParam?: string | null;
  isOffline: boolean;
  onSelectRole: (role: 'staff' | 'coordinator' | null) => void;
  onAuthSuccess: (session: StaffSession) => void;
  onExitToPublic: () => void;
}

export const StaffEntryPage: React.FC<StaffEntryPageProps> = ({
  roleParam,
  isOffline,
  onSelectRole,
  onAuthSuccess,
  onExitToPublic,
}) => {
  // Determine role context from query parameter
  const normalizedRole = roleParam ? roleParam.trim().toLowerCase() : null;
  const isValidRole = normalizedRole === 'staff' || normalizedRole === 'coordinator';
  const isInvalidRole = normalizedRole !== null && !isValidRole;

  const [existingSessionMismatch, setExistingSessionMismatch] = React.useState<StaffSession | null>(null);

  // Section 7 & 8: Existing Session Resolution & Authorization Boundary
  useEffect(() => {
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
        {/* State 0: Existing Session Role Mismatch (Section 8: AC-ST-04) */}
        {existingSessionMismatch && (
          <div>
            <div className={styles.introSection}>
              <div className={styles.badgeRow}>
                <span className={styles.badge}>Phân quyền truy cập</span>
              </div>
              <h1 className={styles.title}>KHÔNG CÓ QUYỀN TRUY CẬP</h1>
              <p className={styles.subtitle}>
                Tài khoản hiện tại không có quyền truy cập khu vực này.
              </p>
            </div>

            <div className={styles.alertBox}>
              <Alert
                type="warning"
                showIcon
                message="Lệch vai trò tài khoản"
                description={`Bạn đang đăng nhập với tài khoản ${existingSessionMismatch.staff.displayName} (${existingSessionMismatch.staff.role}). Bạn không có quyền truy cập với vai trò "${normalizedRole === 'staff' ? 'Nhân viên' : 'Điều phối'}".`}
                action={
                  <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                    <Button
                      size="small"
                      type="primary"
                      onClick={() => {
                        setExistingSessionMismatch(null);
                        onSelectRole(null);
                      }}
                    >
                      Chọn vai trò khác
                    </Button>
                    <Button
                      size="small"
                      onClick={() => {
                        authService.clearStaffSession();
                        setExistingSessionMismatch(null);
                      }}
                    >
                      Đăng xuất
                    </Button>
                  </div>
                }
              />
            </div>
          </div>
        )}

        {/* State 1: Invalid Role (Section 11.4: AC-S-05) */}
        {!existingSessionMismatch && isInvalidRole && (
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
              <Alert
                type="error"
                showIcon
                message="Yêu cầu truy cập không hợp lệ"
                description={`Giá trị vai trò "?role=${roleParam}" không tồn tại. Hệ thống chỉ hỗ trợ vai trò "staff" hoặc "coordinator".`}
                action={
                  <Button
                    size="small"
                    type="primary"
                    onClick={() => onSelectRole(null)}
                    icon={<ArrowLeftOutlined />}
                  >
                    Quay lại chọn vai trò
                  </Button>
                }
              />
            </div>
          </div>
        )}

        {/* State 2: Role Selection (Section 6, 8, 11.1) */}
        {!existingSessionMismatch && !normalizedRole && (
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

            {/* Offline Alert if offline */}
            {isOffline && (
              <div className={styles.alertBox}>
                <Alert
                  type="warning"
                  showIcon
                  message="Bạn đang ngoại tuyến. Nếu chưa có phiên làm việc trước đó, bạn sẽ cần kết nối mạng để đăng nhập."
                />
              </div>
            )}

            <div className={styles.roleSelectionGroup}>
              {/* Option 1: Staff */}
              <RoleOption
                role="staff"
                title="NHÂN VIÊN"
                description="Thực hiện và cập nhật công việc được phân công."
                icon={<ToolOutlined />}
                onSelect={(r) => onSelectRole(r)}
              />

              {/* Option 2: Coordinator */}
              <RoleOption
                role="coordinator"
                title="ĐIỀU PHỐI"
                description="Theo dõi và xử lý công việc vận hành."
                icon={<ScheduleOutlined />}
                onSelect={(r) => onSelectRole(r)}
              />
            </div>
          </div>
        )}

        {/* State 3: Staff / Coordinator Authentication Form (Section 11.2, 11.3, 16) */}
        {!existingSessionMismatch && isValidRole && (
          <StaffAuthForm
            role={normalizedRole as 'staff' | 'coordinator'}
            isOffline={isOffline}
            onBackToRoleSelection={() => onSelectRole(null)}
            onAuthSuccess={onAuthSuccess}
          />
        )}

        {/* Supporting Information Footer (Section 22) */}
        <div className={styles.supportingFooter}>
          <span>v0.1.0 · Cổng vận hành nội bộ</span>
          <button type="button" className={styles.publicExitLink} onClick={onExitToPublic}>
            ← Về trang dịch vụ
          </button>
        </div>
      </div>
    </div>
  );
};
