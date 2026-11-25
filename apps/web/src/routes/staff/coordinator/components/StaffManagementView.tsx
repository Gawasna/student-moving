import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Tag, Tooltip } from 'antd';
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
  Truck,
  User,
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

  // Edit / Create Modal state
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingStaff, setEditingStaff] = useState<StaffProfile | null>(null);

  // Fetch data from service
  const loadStaffData = useCallback(async () => {
    setIsLoading(true);
    try {
      const fetched = await service.getStaffList();
      setStaffList(fetched);
    } catch (err) {
      console.error('Failed to load staff list:', err);
    } finally {
      setIsLoading(false);
    }
  }, [service]);

  useEffect(() => {
    if (!initialStaff) {
      loadStaffData();
    }
  }, [loadStaffData, initialStaff]);

  // Handle Duty Status change
  const handleUpdateDutyStatus = async (staffId: string, newStatus: StaffDutyStatus) => {
    try {
      await service.updateStaffDutyStatus(staffId, newStatus);
      setStaffList((prev) =>
        prev.map((s) => (s.id === staffId ? { ...s, dutyStatus: newStatus } : s))
      );
      onRefresh?.();
    } catch (err) {
      console.error('Failed to update duty status:', err);
    }
  };

  // Handle Save (Create or Update)
  const handleSaveStaff = async (payload: Partial<StaffProfile>) => {
    if (payload.id) {
      setStaffList((prev) =>
        prev.map((s) => {
          if (s.id === payload.id) {
            return {
              ...s,
              ...payload,
              updatedAt: new Date().toISOString(),
            } as StaffProfile;
          }
          return s;
        })
      );
    } else {
      const newStaff: StaffProfile = {
        id: `staff-${Date.now().toString().slice(-4)}`,
        displayName: payload.displayName || 'Nhân viên mới',
        phone: payload.phone || '',
        role: payload.role || StaffRole.STAFF,
        dutyStatus: payload.dutyStatus || StaffDutyStatus.AVAILABLE,
        skills: payload.skills || [StaffSkillTag.HEAVY_LIFTING],
        workload: payload.workload || {
          activeJobs: 0,
          maxCapacity: 3,
          completedToday: 0,
          incidentCount: 0,
          utilizationRate: 0,
        },
        rating: payload.rating || 5.0,
        vehicleType: payload.vehicleType || 'Xe ba gác điện',
        activeArea: payload.activeArea || 'KTX Khu A - ĐHQG',
        activeJobIds: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setStaffList((prev) => [newStaff, ...prev]);
    }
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

  // KPI Calculations
  const metrics = useMemo(() => {
    const total = staffList.length;
    const available = staffList.filter((s) => s.dutyStatus === StaffDutyStatus.AVAILABLE).length;
    const onDuty = staffList.filter(
      (s) => s.dutyStatus === StaffDutyStatus.ON_DUTY || s.dutyStatus === StaffDutyStatus.BUSY
    ).length;
    const offDuty = staffList.filter((s) => s.dutyStatus === StaffDutyStatus.OFF_DUTY).length;
    const onLeave = staffList.filter((s) => s.dutyStatus === StaffDutyStatus.ON_LEAVE).length;
    return { total, available, onDuty, offDuty, onLeave };
  }, [staffList]);

  const getSkillTagColor = (skill: StaffSkillTag): string => {
    switch (skill) {
      case StaffSkillTag.HEAVY_LIFTING:
        return 'orange';
      case StaffSkillTag.FRAGILE_CARE:
        return 'purple';
      case StaffSkillTag.DISASSEMBLY:
        return 'cyan';
      case StaffSkillTag.TRUCK_DRIVER:
        return 'blue';
      case StaffSkillTag.MOTORBIKE_EXPRESS:
        return 'green';
      case StaffSkillTag.EXPEDITE:
        return 'volcano';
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

  return (
    <div className={styles.staffManagementContainer}>
      {/* 1. Roster Summary KPI Bar */}
      <div className={styles.rosterKpiWrapper}>
        <div className={styles.rosterKpiHeader}>
          <h3 className={styles.rosterKpiTitle}>
            <ShieldCheck size={16} className={styles.rosterKpiTitleIcon} aria-hidden="true" />
            <span>TỔNG QUAN TÌNH TRẠNG LỰC LƯỢNG NHÂN SỰ</span>
          </h3>
          <div className={styles.rosterHeaderActions}>
            <Button
              variant="secondary"
              size="small"
              icon={<RefreshCw size={14} aria-hidden="true" />}
              onClick={() => {
                loadStaffData();
                onRefresh?.();
              }}
            >
              Làm mới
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
              Thêm nhân sự mới
            </Button>
          </div>
        </div>

        <div className={styles.rosterKpiGrid}>
          {/* Card 1: Tổng nhân sự */}
          <Button
            variant="ghost"
            aria-pressed={statusFilter === 'ALL'}
            className={`${styles.rosterKpiCard} ${
              statusFilter === 'ALL' ? styles.rosterKpiCardActive : ''
            }`.trim()}
            onClick={() => setStatusFilter('ALL')}
          >
            <div className={styles.rosterKpiLabel}>Tổng nhân sự</div>
            <div className={styles.rosterKpiValue}>{metrics.total}</div>
            <div className={styles.rosterKpiSubtext}>Toàn bộ nhân sự trong hệ thống</div>
          </Button>

          {/* Card 2: Sẵn sàng nhận việc */}
          <Button
            variant="ghost"
            aria-pressed={statusFilter === StaffDutyStatus.AVAILABLE}
            className={`${styles.rosterKpiCard} ${styles.rosterKpiSuccess} ${
              statusFilter === StaffDutyStatus.AVAILABLE ? styles.rosterKpiCardActive : ''
            }`.trim()}
            onClick={() => setStatusFilter(StaffDutyStatus.AVAILABLE)}
          >
            <div className={styles.rosterKpiLabel}>Sẵn sàng nhận việc</div>
            <div className={styles.rosterKpiValue}>{metrics.available}</div>
            <div className={styles.rosterKpiSubtext}>Có thể phân công đơn ngay</div>
          </Button>

          {/* Card 3: Đang trong ca trực */}
          <Button
            variant="ghost"
            aria-pressed={statusFilter === StaffDutyStatus.ON_DUTY}
            className={`${styles.rosterKpiCard} ${styles.rosterKpiInfo} ${
              statusFilter === StaffDutyStatus.ON_DUTY ? styles.rosterKpiCardActive : ''
            }`.trim()}
            onClick={() => setStatusFilter(StaffDutyStatus.ON_DUTY)}
          >
            <div className={styles.rosterKpiLabel}>Đang làm việc</div>
            <div className={styles.rosterKpiValue}>{metrics.onDuty}</div>
            <div className={styles.rosterKpiSubtext}>Đang phụ trách vận chuyển sinh viên</div>
          </Button>

          {/* Card 4: Ngoài ca trực */}
          <Button
            variant="ghost"
            aria-pressed={statusFilter === StaffDutyStatus.OFF_DUTY}
            className={`${styles.rosterKpiCard} ${
              statusFilter === StaffDutyStatus.OFF_DUTY ? styles.rosterKpiCardActive : ''
            }`.trim()}
            onClick={() => setStatusFilter(StaffDutyStatus.OFF_DUTY)}
          >
            <div className={styles.rosterKpiLabel}>Ngoài ca trực</div>
            <div className={styles.rosterKpiValue}>{metrics.offDuty}</div>
            <div className={styles.rosterKpiSubtext}>Chưa check-in nhận ca hôm nay</div>
          </Button>

          {/* Card 5: Nghỉ phép */}
          <Button
            variant="ghost"
            aria-pressed={statusFilter === StaffDutyStatus.ON_LEAVE}
            className={`${styles.rosterKpiCard} ${styles.rosterKpiDanger} ${
              statusFilter === StaffDutyStatus.ON_LEAVE ? styles.rosterKpiCardActive : ''
            }`.trim()}
            onClick={() => setStatusFilter(StaffDutyStatus.ON_LEAVE)}
          >
            <div className={styles.rosterKpiLabel}>Nghỉ phép</div>
            <div className={styles.rosterKpiValue}>{metrics.onLeave}</div>
            <div className={styles.rosterKpiSubtext}>Tạm ngưng nhận đơn theo lịch</div>
          </Button>
        </div>
      </div>

      {/* 2. Filter Toolbar */}
      <div className={styles.filterToolbarWrapper}>
        <div className={styles.filterRow}>
          <div className={styles.filterControls}>
            <Input
              className={styles.searchInput}
              placeholder="Tìm theo tên, SĐT, khu vực, phương tiện..."
              prefix={<Search size={14} aria-hidden="true" />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              allowClear
            />

            <Select
              className={styles.filterSelect}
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
              value={areaFilter}
              onChange={(val) => setAreaFilter(String(val))}
              options={[
                { value: 'ALL', label: 'Tất cả khu vực' },
                { value: 'KTX Khu A', label: 'KTX Khu A' },
                { value: 'KTX Khu B', label: 'KTX Khu B' },
                { value: 'Quận 10', label: 'Quận 10' },
                { value: 'Thủ Đức', label: 'Thủ Đức' },
                { value: 'Bình Thạnh', label: 'Bình Thạnh' },
                { value: 'Gò Vấp', label: 'Gò Vấp' },
                { value: 'Quận 5', label: 'Quận 5' },
                { value: 'Quận 7', label: 'Quận 7' },
              ]}
            />
          </div>

          <div className={styles.filterActions}>
            <Button
              variant="secondary"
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

      {/* 3. Staff Table */}
      <div className={styles.staffTableSection}>
        <div className={styles.staffTableHeader}>
          <h4 className={styles.staffTableTitle}>
            <span>Danh sách nhân sự & Tiến độ tải công việc</span>
            <span className={styles.staffCountBadge}>{filteredStaff.length} nhân sự</span>
          </h4>
        </div>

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
              render: (_: unknown, staff: StaffProfile) => {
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
              },
            },
            {
              title: 'Thao tác nhanh',
              key: 'actions',
              align: 'right' as const,
              render: (_: unknown, staff: StaffProfile) => {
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
                  </div>
                );
              },
            },
          ]}
        />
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
