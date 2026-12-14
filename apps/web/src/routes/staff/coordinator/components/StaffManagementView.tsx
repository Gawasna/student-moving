import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Tag, Tooltip, message } from 'antd';
import {
  CheckCircle2,
  Clock,
  LogIn,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Truck,
  User,
  Users,
} from 'lucide-react';
import { JobStatus, StaffRole, StaffStatus } from '@student-moving/shared';
import {
  Button,
  Input,
  Select,
  StatusBadge,
  Table,
} from '@/design-system';
import {
  StaffDutyStatus,
  StaffProfile,
  StaffSkillTag,
} from '../types';
import { StaffDutyStatus as SharedStaffDutyStatus, type StaffDutyUpdatedEvent } from '@student-moving/shared';
import { authService } from '../../../../services/auth.service';
import { bookingService } from '../../../../services/booking.service';
import { staffAttendanceService } from '../../../../services/staff-attendance.service';
import { connectRealtimeSocket } from '../../../../features/chat/chat.service';
import {
  CoordinatorMockService,
  coordinatorMockService,
} from '../coordinatorMockService';
import { StaffEditModal } from './StaffEditModal';
import styles from '../styles/StaffManagement.module.css';

export interface StaffManagementViewProps {
  initialStaff?: StaffProfile[];
  service?: CoordinatorMockService;
  onRefresh?: () => void;
  onSelectStaff?: (staff: StaffProfile) => void;
}

export const StaffManagementView: React.FC<StaffManagementViewProps> = ({
  initialStaff,
  service = coordinatorMockService,
  onRefresh,
  onSelectStaff,
}) => {
  const [staffList, setStaffList] = useState<StaffProfile[]>(initialStaff || []);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Filters
  const [search, setSearch] = useState<string>('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [areaFilter, setAreaFilter] = useState<string>('ALL');
  const [filtersExpandedMobile, setFiltersExpandedMobile] = useState<boolean>(false);

  const activeExtraFilterCount =
    (roleFilter !== 'ALL' ? 1 : 0) +
    (statusFilter !== 'ALL' ? 1 : 0) +
    (areaFilter !== 'ALL' ? 1 : 0);

  // Edit / Create Modal state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingStaff, setEditingStaff] = useState<StaffProfile | null>(null);

  // Fetch data from real API when authenticated, or fallback to mock service in standalone mode
  const loadStaffData = useCallback(async () => {
    setIsLoading(true);
    try {
      const token = authService.getStaffSession()?.token;
      if (token) {
        const [candidatesRes, liveStatuses] = await Promise.all([
          bookingService.listStaffCandidates(),
          staffAttendanceService.listDutyStatuses(token).catch(() => []),
        ]);
        if (candidatesRes.success && candidatesRes.data) {
          const statusById = new Map(liveStatuses.map((item) => [item.staffId, item]));
          const nowIso = new Date().toISOString();
          setStaffList(
            candidatesRes.data.map((s) => {
              const live = statusById.get(s.id);
              const dutyStatus = (
                live ? live.dutyStatus : s.dutyStatus
              ) as unknown as StaffDutyStatus;
              return {
                id: s.id,
                displayName: s.displayName,
                phone: s.phone,
                role: StaffRole.STAFF,
                dutyStatus,
                skills: [],
                workload: {
                  activeJobs: s.activeJobCount,
                  maxCapacity: 5,
                  completedToday: 0,
                  incidentCount: 0,
                  utilizationRate: Math.min(100, Math.round((s.activeJobCount / 5) * 100)),
                },
                activeJobIds: [],
                createdAt: nowIso,
                updatedAt: nowIso,
              };
            })
          );
          return;
        }
      }
      const fetched = await service.getStaffList();
      setStaffList(fetched);
    } catch (err) {
      console.error('Failed to load staff list:', err);
      message.error('Không thể tải danh sách nhân sự.');
    } finally {
      setIsLoading(false);
    }
  }, [service]);

  useEffect(() => {
    const token = authService.getStaffSession()?.token;
    if (!token) return;
    const socket = connectRealtimeSocket(token);
    const handleDutyUpdated = (event: StaffDutyUpdatedEvent) => {
      setStaffList((prev) =>
        prev.map((s) =>
          s.id === event.staffId
            ? { ...s, dutyStatus: event.dutyStatus as unknown as StaffDutyStatus }
            : s
        )
      );
    };
    socket.on('staff:duty_updated', handleDutyUpdated);
    return () => {
      socket.off('staff:duty_updated', handleDutyUpdated);
    };
  }, []);

  useEffect(() => {
    if (!initialStaff) {
      loadStaffData();
    }
  }, [loadStaffData, initialStaff]);

  // Handle Duty Status change
  const handleUpdateDutyStatus = async (staffId: string, newStatus: StaffDutyStatus) => {
    try {
      const token = authService.getStaffSession()?.token;
      if (token) {
        await staffAttendanceService.updateStaffDutyStatus(token, staffId, {
          dutyStatus: newStatus as unknown as SharedStaffDutyStatus,
        });
      } else {
        await service.updateStaffDutyStatus(staffId, newStatus);
      }
      setStaffList((prev) =>
        prev.map((s) => (s.id === staffId ? { ...s, dutyStatus: newStatus } : s))
      );
      message.success('Đã cập nhật trạng thái trực ca.');
      onRefresh?.();
    } catch (err) {
      console.error('Failed to update duty status:', err);
      message.error(
        err instanceof Error ? err.message : 'Không thể cập nhật trạng thái trực ca.'
      );
    }
  };

  // Handle Save (Create via POST /api/staff)
  const handleSaveStaff = async (payload: Partial<StaffProfile> & { initialPassword?: string }) => {
    if (payload.id) {
      message.info('Hệ thống hiện chỉ hỗ trợ đổi trạng thái trực ca cho nhân sự đã tạo.');
      return;
    }
    const res = await bookingService.createStaffAccount({
      phone: payload.phone || '',
      displayName: payload.displayName || '',
      initialPassword: payload.initialPassword || '',
    });

    if (!res.success || !res.data) {
      const errMsg = res.error?.message || 'Không thể tạo tài khoản nhân viên.';
      message.error(errMsg);
      throw new Error(errMsg);
    }

    message.success(`Đã tạo tài khoản ${res.data.displayName} (yêu cầu đổi mật khẩu lần đầu).`);
    const newStaff: StaffProfile = {
      id: res.data.id,
      displayName: res.data.displayName,
      phone: res.data.phone,
      role: (res.data.role as StaffRole) || StaffRole.STAFF,
      dutyStatus: StaffDutyStatus.OFF_DUTY,
      skills: [],
      workload: {
        activeJobs: 0,
        maxCapacity: 5,
        completedToday: 0,
        incidentCount: 0,
        utilizationRate: 0,
      },
      activeJobIds: [],
      createdAt: res.data.createdAt,
      updatedAt: res.data.updatedAt,
    };
    setStaffList((prev) => [newStaff, ...prev]);
    onRefresh?.();
  };

  // Filtered staff list
  const filteredStaff = useMemo(() => {
    return staffList.filter((s) => {
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const nameMatch = s.displayName.toLowerCase().includes(q);
        const phoneMatch = s.phone.includes(q);
        const areaMatch = (s.activeArea || '').toLowerCase().includes(q);
        const vehicleMatch = (s.vehicleType || '').toLowerCase().includes(q);
        if (!nameMatch && !phoneMatch && !areaMatch && !vehicleMatch) {
          return false;
        }
      }

      if (roleFilter !== 'ALL' && s.role !== roleFilter) {
        return false;
      }

      if (statusFilter !== 'ALL' && s.dutyStatus !== statusFilter) {
        return false;
      }

      if (areaFilter !== 'ALL' && !(s.activeArea || '').includes(areaFilter)) {
        return false;
      }

      return true;
    });
  }, [staffList, search, roleFilter, statusFilter, areaFilter]);

  const getSkillTagColor = (skill: StaffSkillTag): string => {
    switch (skill) {
      case StaffSkillTag.HEAVY_LIFTING:
        return 'geekblue';
      case StaffSkillTag.FRAGILE_CARE:
        return 'purple';
      case StaffSkillTag.DISASSEMBLY:
        return 'cyan';
      case StaffSkillTag.TRUCK_DRIVER:
        return 'blue';
      case StaffSkillTag.MOTORBIKE_EXPRESS:
        return 'green';
      case StaffSkillTag.EXPEDITE:
        return 'magenta';
      default:
        return 'default';
    }
  };

  const getSkillLabel = (skill: StaffSkillTag): string => {
    switch (skill) {
      case StaffSkillTag.HEAVY_LIFTING:
        return 'Khuân vác nặng';
      case StaffSkillTag.FRAGILE_CARE:
        return 'Đồ dễ vỡ';
      case StaffSkillTag.DISASSEMBLY:
        return 'Tháo lắp đồ';
      case StaffSkillTag.TRUCK_DRIVER:
        return 'Lái xe tải';
      case StaffSkillTag.MOTORBIKE_EXPRESS:
        return 'Xe máy ngõ hẹp';
      case StaffSkillTag.EXPEDITE:
        return 'Hỏa tốc';
      default:
        return skill;
    }
  };

  const renderDutyBadge = (status: StaffDutyStatus) => {
    switch (status) {
      case StaffDutyStatus.AVAILABLE:
        return <StatusBadge status={StaffStatus.ACTIVE} label="Sẵn sàng nhận việc" />;
      case StaffDutyStatus.ON_DUTY:
        return <StatusBadge status={JobStatus.IN_PROGRESS} label="Đang thực hiện ca" />;
      case StaffDutyStatus.BUSY:
        return <StatusBadge status={JobStatus.DELIVERY_INSPECTION} label="Bận / Tối đa tải" />;
      case StaffDutyStatus.OFF_DUTY:
        return <StatusBadge status={StaffStatus.INACTIVE} label="Ngoài ca trực" />;
      case StaffDutyStatus.ON_LEAVE:
        return <StatusBadge status={JobStatus.ABANDONED} label="Nghỉ phép" />;
      default:
        return <StatusBadge status={status} />;
    }
  };

  const renderStaffWorkload = (staff: StaffProfile) => {
    const activeJobs = staff.workload?.activeJobs || 0;
    const maxCapacity = staff.workload?.maxCapacity || 3;
    const rate = Math.min(100, Math.round((activeJobs / maxCapacity) * 100));

    let progressClass = styles.workloadLow;
    if (rate >= 100) {
      progressClass = styles.workloadOverload;
    } else if (rate >= 75) {
      progressClass = styles.workloadHigh;
    } else if (rate >= 50) {
      progressClass = styles.workloadMedium;
    }

    return (
      <div className={styles.workloadCell}>
        <div className={styles.workloadBarHeader}>
          <span className={styles.workloadRatioText}>
            {activeJobs}/{maxCapacity} đơn
          </span>
          <span className={styles.workloadPercentText}>{rate}%</span>
        </div>

        <div className={styles.workloadProgressBar}>
          <div
            className={`${styles.workloadProgressFill} ${progressClass}`}
            style={{ width: `${rate}%` }}
          />
        </div>

        <div className={styles.workloadStatsRow}>
          <span>Đã xong: {staff.workload?.completedToday || 0}</span>
          <span>•</span>
          <span
            className={
              (staff.workload?.incidentCount || 0) > 0
                ? styles.incidentCountDanger
                : undefined
            }
          >
            Sự cố: {staff.workload?.incidentCount || 0}
          </span>
        </div>
      </div>
    );
  };

  const renderStaffActions = (staff: StaffProfile) => {
    const isOffDuty = staff.dutyStatus === StaffDutyStatus.OFF_DUTY;
    const isAvailable = staff.dutyStatus === StaffDutyStatus.AVAILABLE;
    const isOnDuty = staff.dutyStatus === StaffDutyStatus.ON_DUTY;

    return (
      <div className={styles.actionsGroup}>
        {isOffDuty ? (
          <Tooltip title="Nhận ca trực hôm nay (Chuyển sang Sẵn sàng)">
            <Button
              variant="secondary"
              size="small"
              className={styles.checkInButton}
              icon={<LogIn size={13} aria-hidden="true" />}
              onClick={() =>
                handleUpdateDutyStatus(staff.id, StaffDutyStatus.AVAILABLE)
              }
            >
              Check-in
            </Button>
          </Tooltip>
        ) : (
          <Tooltip title="Kết thúc ca làm việc (Chuyển sang Ngoài ca)">
            <Button
              variant="secondary"
              size="small"
              icon={<LogOut size={13} aria-hidden="true" />}
              onClick={() =>
                handleUpdateDutyStatus(staff.id, StaffDutyStatus.OFF_DUTY)
              }
            >
              Check-out
            </Button>
          </Tooltip>
        )}

        {isAvailable && (
          <Tooltip title="Chuyển sang Đang làm việc">
            <Button
              variant="secondary"
              size="small"
              icon={<Clock size={13} aria-hidden="true" />}
              onClick={() =>
                handleUpdateDutyStatus(staff.id, StaffDutyStatus.ON_DUTY)
              }
            >
              Trực ca
            </Button>
          </Tooltip>
        )}
        {isOnDuty && (
          <Tooltip title="Chuyển sang Sẵn sàng nhận việc">
            <Button
              variant="secondary"
              size="small"
              icon={<CheckCircle2 size={13} aria-hidden="true" />}
              onClick={() =>
                handleUpdateDutyStatus(staff.id, StaffDutyStatus.AVAILABLE)
              }
            >
              Sẵn sàng
            </Button>
          </Tooltip>
        )}

        {!authService.getStaffSession()?.token && (
          <Tooltip title="Chỉnh sửa thông tin hồ sơ nhân sự">
            <Button
              variant="secondary"
              size="small"
              aria-label={`Chỉnh sửa hồ sơ ${staff.displayName}`}
              icon={<Pencil size={13} aria-hidden="true" />}
              onClick={() => {
                setEditingStaff(staff);
                setIsModalOpen(true);
              }}
            />
          </Tooltip>
        )}
      </div>
    );
  };

  return (
    <div className={styles.staffManagementContainer}>
      {/* 1. Primary Action Bar */}
      <div className={styles.staffActionBar}>
        <div className={styles.staffActionTitleGroup}>
          <Users size={16} className={styles.rosterKpiTitleIcon} aria-hidden="true" />
          <h3 className={styles.staffActionTitle}>Đội ngũ nhân sự vận chuyển</h3>
        </div>
        <div className={styles.rosterHeaderActions}>
          <Button
            variant="secondary"
            size="small"
            aria-label="Làm mới danh sách nhân sự"
            icon={<RefreshCw size={14} aria-hidden="true" />}
            onClick={() => {
              loadStaffData();
              onRefresh?.();
            }}
          >
            <span className={styles.actionLabelDesktop}>Làm mới</span>
          </Button>
          <Button
            variant="primary"
            size="small"
            icon={<Plus size={14} aria-hidden="true" />}
            onClick={() => {
              setEditingStaff(null);
              setIsModalOpen(true);
            }}
          >
            <span className={styles.actionLabelDesktop}>Thêm nhân sự mới</span>
            <span className={styles.actionLabelMobile}>Thêm</span>
          </Button>
        </div>
      </div>

      {/* 2. Filter Toolbar */}
      <div
        className={styles.filterToolbarWrapper}
        role="search"
        aria-label="Bộ lọc danh sách nhân sự"
      >
        <div className={styles.filterRow}>
          <div className={styles.filterPrimaryRow}>
            <Input
              className={styles.searchInput}
              aria-label="Tìm kiếm nhân sự theo tên, SĐT, khu vực hoặc phương tiện"
              placeholder="Tìm tên, SĐT, khu vực, xe..."
              prefix={<Search size={14} aria-hidden="true" />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              allowClear
            />

            <Button
              variant={activeExtraFilterCount > 0 || filtersExpandedMobile ? 'primary' : 'secondary'}
              size="small"
              className={styles.mobileFilterToggle}
              aria-expanded={filtersExpandedMobile}
              aria-label="Mở bộ lọc vai trò, trạng thái và khu vực"
              icon={<SlidersHorizontal size={14} aria-hidden="true" />}
              onClick={() => setFiltersExpandedMobile((prev) => !prev)}
            >
              <span>Lọc</span>
              {activeExtraFilterCount > 0 && (
                <span className={styles.mobileFilterCount}>{activeExtraFilterCount}</span>
              )}
            </Button>
          </div>

          <div
            className={`${styles.filterSecondaryGroup} ${
              !filtersExpandedMobile ? styles.filterSecondaryCollapsed : ''
            }`.trim()}
          >
            <div className={styles.filterControls}>
              <Select
                className={styles.filterSelect}
                aria-label="Lọc theo vai trò"
                value={roleFilter}
                onChange={(val) => setRoleFilter(String(val))}
                options={[
                  { value: 'ALL', label: 'Tất cả vai trò' },
                  { value: StaffRole.STAFF, label: 'Nhân sự thực địa (Staff)' },
                  { value: StaffRole.COORDINATOR, label: 'Điều phối viên (Coordinator)' },
                ]}
              />

              <Select
                className={styles.filterSelect}
                aria-label="Lọc theo trạng thái trực"
                value={statusFilter}
                onChange={(val) => setStatusFilter(String(val))}
                options={[
                  { value: 'ALL', label: 'Tất cả trạng thái' },
                  { value: StaffDutyStatus.AVAILABLE, label: 'Sẵn sàng nhận việc' },
                  { value: StaffDutyStatus.ON_DUTY, label: 'Đang làm việc' },
                  { value: StaffDutyStatus.BUSY, label: 'Bận / Cao điểm' },
                  { value: StaffDutyStatus.OFF_DUTY, label: 'Ngoài ca trực' },
                  { value: StaffDutyStatus.ON_LEAVE, label: 'Nghỉ phép' },
                ]}
              />

              <Select
                className={styles.filterSelect}
                aria-label="Lọc theo khu vực"
                value={areaFilter}
                onChange={(val) => setAreaFilter(String(val))}
                options={[
                { value: 'ALL', label: 'Tất cả khu vực' },
                { value: 'Hải Châu', label: 'Hải Châu' },
                { value: 'Thanh Khê', label: 'Thanh Khê' },
                { value: 'Sơn Trà', label: 'Sơn Trà' },
                { value: 'Ngũ Hành Sơn', label: 'Ngũ Hành Sơn' },
                { value: 'Liên Chiểu', label: 'Liên Chiểu' },
                { value: 'Cẩm Lệ', label: 'Cẩm Lệ' },
                { value: 'Hòa Vang', label: 'Hòa Vang' },
              ]}
            />
          </div>

            <div className={styles.filterActions}>
              <Button
                variant="secondary"
                aria-label="Xóa tất cả bộ lọc nhân sự"
                onClick={() => {
                  setSearch('');
                  setRoleFilter('ALL');
                  setStatusFilter('ALL');
                  setAreaFilter('ALL');
                }}
              >
                Xóa bộ lọc
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* 3. Staff Table */}
      <div className={styles.staffTableSection}>
        <div className={styles.staffTableHeader}>
          <h4 className={styles.staffTableTitle}>
            <span>Danh sách nhân sự & Tiến độ tải công việc</span>
            <span className={styles.staffCountBadge}>{filteredStaff.length} nhân sự</span>
          </h4>
        </div>

        <div className={styles.staffTableScrollArea}>
          <Table<StaffProfile>
            dataSource={filteredStaff}
            rowKey="id"
            pagination={{ pageSize: 8, showSizeChanger: true }}
            loading={isLoading}
            columns={[
            {
              title: 'Hồ sơ nhân sự',
              key: 'profile',
              render: (_: unknown, staff: StaffProfile) => {
                const initials = staff.displayName
                  .split(' ')
                  .slice(-2)
                  .map((w) => w[0])
                  .join('')
                  .toUpperCase();
                return (
                  <div
                    className={`${styles.staffProfileCell} ${
                      onSelectStaff ? styles.staffProfileClickable : ''
                    }`.trim()}
                    onClick={() => onSelectStaff?.(staff)}
                  >
                    <div className={styles.staffAvatar}>{initials || 'ST'}</div>
                    <div className={styles.staffInfoMeta}>
                      <div className={styles.staffNameRow}>
                        <span className={styles.staffNameText}>{staff.displayName}</span>
                        {staff.role === StaffRole.COORDINATOR ? (
                          <span className={styles.roleBadgeCoordinator}>
                            <ShieldCheck size={11} aria-hidden="true" />
                            <span>Điều phối</span>
                          </span>
                        ) : (
                          <span className={styles.roleBadgeStaff}>
                            <User size={11} aria-hidden="true" />
                            <span>Thực địa</span>
                          </span>
                        )}
                      </div>
                      <span className={styles.staffIdSubtext}>{staff.id}</span>
                    </div>
                  </div>
                );
              },
            },
            {
              title: 'Liên hệ & Khu vực',
              key: 'contact',
              render: (_: unknown, staff: StaffProfile) => (
                <div className={styles.contactMetaCell}>
                  <a href={`tel:${staff.phone}`} className={styles.phoneLink}>
                    {staff.phone}
                  </a>
                  <span className={`${styles.areaText} ${styles.metaInfoRow}`}>
                    <MapPin size={12} aria-hidden="true" />
                    <span>{staff.activeArea || 'Chưa gán khu vực'}</span>
                  </span>
                  {staff.vehicleType && (
                    <span className={`${styles.vehicleText} ${styles.metaInfoRow}`}>
                      <Truck size={12} aria-hidden="true" />
                      <span>{staff.vehicleType}</span>
                    </span>
                  )}
                </div>
              ),
            },
            {
              title: 'Kỹ năng chuyên môn',
              key: 'skills',
              render: (_: unknown, staff: StaffProfile) => (
                <div className={styles.skillsGroup}>
                  {staff.skills && staff.skills.length > 0 ? (
                    staff.skills.map((skill) => (
                      <Tag
                        key={skill}
                        color={getSkillTagColor(skill)}
                        className={styles.skillTag}
                      >
                        {getSkillLabel(skill)}
                      </Tag>
                    ))
                  ) : (
                    <span className={styles.skillMuted}>Chưa cập nhật</span>
                  )}
                </div>
              ),
            },
            {
              title: 'Trạng thái trực',
              key: 'dutyStatus',
              render: (_: unknown, staff: StaffProfile) => (
                <div>{renderDutyBadge(staff.dutyStatus)}</div>
              ),
            },
            {
              title: 'Tải công việc hôm nay',
              key: 'workload',
              render: (_: unknown, staff: StaffProfile) => renderStaffWorkload(staff),
            },
            {
              title: 'Thao tác nhanh',
              key: 'actions',
              align: 'right' as const,
              render: (_: unknown, staff: StaffProfile) => renderStaffActions(staff),
            },
          ]}
        />
        </div>

        <div className={styles.mobileStaffList} aria-label="Danh sách nhân sự dạng thẻ">
          {filteredStaff.length === 0 ? (
            <div className={styles.mobileStaffEmpty}>
              Không có nhân sự nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            filteredStaff.map((staff) => {
              const initials = staff.displayName
                .split(' ')
                .slice(-2)
                .map((w) => w[0])
                .join('')
                .toUpperCase();

              return (
                <article key={staff.id} className={styles.mobileStaffCard}>
                  <div className={styles.mobileStaffCardHeader}>
                    <div
                      className={`${styles.staffProfileCell} ${
                        onSelectStaff ? styles.staffProfileClickable : ''
                      }`.trim()}
                      onClick={() => onSelectStaff?.(staff)}
                    >
                      <div className={styles.staffAvatar}>{initials || 'ST'}</div>
                      <div className={styles.staffInfoMeta}>
                        <div className={styles.staffNameRow}>
                          <span className={styles.staffNameText}>{staff.displayName}</span>
                          {staff.role === StaffRole.COORDINATOR ? (
                            <span className={styles.roleBadgeCoordinator}>
                              <ShieldCheck size={11} aria-hidden="true" />
                              <span>Điều phối</span>
                            </span>
                          ) : (
                            <span className={styles.roleBadgeStaff}>
                              <User size={11} aria-hidden="true" />
                              <span>Thực địa</span>
                            </span>
                          )}
                        </div>
                        <a href={`tel:${staff.phone}`} className={styles.phoneLink}>
                          {staff.phone}
                        </a>
                      </div>
                    </div>
                    {renderDutyBadge(staff.dutyStatus)}
                  </div>

                  <div className={styles.mobileStaffMetaRow}>
                    <span className={`${styles.areaText} ${styles.metaInfoRow}`}>
                      <MapPin size={12} aria-hidden="true" />
                      <span>{staff.activeArea || 'Chưa gán khu vực'}</span>
                    </span>
                    {staff.vehicleType && (
                      <span className={`${styles.vehicleText} ${styles.metaInfoRow}`}>
                        <Truck size={12} aria-hidden="true" />
                        <span>{staff.vehicleType}</span>
                      </span>
                    )}
                  </div>

                  {staff.skills && staff.skills.length > 0 && (
                    <div className={styles.skillsGroup}>
                      {staff.skills.map((skill) => (
                        <Tag
                          key={skill}
                          color={getSkillTagColor(skill)}
                          className={styles.skillTag}
                        >
                          {getSkillLabel(skill)}
                        </Tag>
                      ))}
                    </div>
                  )}

                  <div className={styles.mobileStaffWorkloadBox}>
                    {renderStaffWorkload(staff)}
                  </div>

                  <div className={styles.mobileStaffCardFooter}>
                    {renderStaffActions(staff)}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>

      {/* 4. Edit / Create Modal */}
      <StaffEditModal
        open={isModalOpen}
        staff={editingStaff}
        onClose={() => {
          setIsModalOpen(false);
          setEditingStaff(null);
        }}
        onSave={handleSaveStaff}
      />
    </div>
  );
};
