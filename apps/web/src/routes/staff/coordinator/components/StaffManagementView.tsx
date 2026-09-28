import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Table,
  Button,
  Input,
  Select,
  Tag,
  Tooltip,
  Space,
} from 'antd';
import {
  PlusOutlined,
  EditOutlined,
  ReloadOutlined,
  SearchOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  LogoutOutlined,
  LoginOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons';
import { StaffRole } from '@student-moving/shared';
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
      // Update local state
      setStaffList((prev) =>
        prev.map((s) => (s.id === staffId ? { ...s, dutyStatus: newStatus } : s))
      );
    } catch (err) {
      console.error('Failed to update duty status:', err);
    }
  };

  // Handle Save (Create or Update)
  const handleSaveStaff = async (payload: Partial<StaffProfile>) => {
    if (payload.id) {
      // Update existing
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
      // Create new staff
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
  };

  // Filtered staff list
  const filteredStaff = useMemo(() => {
    return staffList.filter((s) => {
      // Search matching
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

      // Role filter
      if (roleFilter !== 'ALL' && s.role !== roleFilter) {
        return false;
      }

      // Duty status filter
      if (statusFilter !== 'ALL' && s.dutyStatus !== statusFilter) {
        return false;
      }

      // Area filter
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

  // Skill badge color helper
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
        return <Tag color="success">Sẵn sàng nhận việc</Tag>;
      case StaffDutyStatus.ON_DUTY:
        return <Tag color="processing">Đang thực hiện ca</Tag>;
      case StaffDutyStatus.BUSY:
        return <Tag color="warning">Bận / Tối đa tải</Tag>;
      case StaffDutyStatus.OFF_DUTY:
        return <Tag color="default">Ngoài ca trực</Tag>;
      case StaffDutyStatus.ON_LEAVE:
        return <Tag color="magenta">Nghỉ phép</Tag>;
      default:
        return <Tag>{status}</Tag>;
    }
  };

  return (
    <div className={styles.staffManagementContainer}>
      {/* 1. Roster Summary KPI Bar */}
      <div className={styles.rosterKpiWrapper}>
        <div className={styles.rosterKpiHeader}>
          <h3 className={styles.rosterKpiTitle}>
            <SafetyCertificateOutlined style={{ color: '#1677ff' }} />
            TỔNG QUAN TÌNH TRẠNG LỰC LƯỢNG NHÂN SỰ
          </h3>
          <Space>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => {
                loadStaffData();
                onRefresh?.();
              }}
              size="small"
            >
              Làm mới
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                setEditingStaff(null);
                setIsModalOpen(true);
              }}
              size="small"
            >
              Thêm nhân sự mới
            </Button>
          </Space>
        </div>

        <div className={styles.rosterKpiGrid}>
          {/* Card 1: Tổng nhân sự */}
          <div
            className={`${styles.rosterKpiCard} ${
              statusFilter === 'ALL' ? styles.rosterKpiCardActive : ''
            }`}
            onClick={() => setStatusFilter('ALL')}
          >
            <div className={styles.rosterKpiLabel}>Tổng nhân sự</div>
            <div className={styles.rosterKpiValue}>{metrics.total}</div>
            <div className={styles.rosterKpiSubtext}>Toàn bộ nhân sự trong hệ thống</div>
          </div>

          {/* Card 2: Sẵn sàng nhận việc */}
          <div
            className={`${styles.rosterKpiCard} ${
              statusFilter === StaffDutyStatus.AVAILABLE ? styles.rosterKpiCardActive : ''
            }`}
            onClick={() => setStatusFilter(StaffDutyStatus.AVAILABLE)}
          >
            <div className={styles.rosterKpiLabel} style={{ color: '#2f7d32' }}>
              Sẵn sàng nhận việc
            </div>
            <div className={styles.rosterKpiValue} style={{ color: '#2f7d32' }}>
              {metrics.available}
            </div>
            <div className={styles.rosterKpiSubtext}>Có thể phân công đơn ngay</div>
          </div>

          {/* Card 3: Đang trong ca trực */}
          <div
            className={`${styles.rosterKpiCard} ${
              statusFilter === StaffDutyStatus.ON_DUTY ? styles.rosterKpiCardActive : ''
            }`}
            onClick={() => setStatusFilter(StaffDutyStatus.ON_DUTY)}
          >
            <div className={styles.rosterKpiLabel} style={{ color: '#1677ff' }}>
              Đang làm việc
            </div>
            <div className={styles.rosterKpiValue} style={{ color: '#1677ff' }}>
              {metrics.onDuty}
            </div>
            <div className={styles.rosterKpiSubtext}>Đang phụ trách vận chuyển sinh viên</div>
          </div>

          {/* Card 4: Ngoài ca trực */}
          <div
            className={`${styles.rosterKpiCard} ${
              statusFilter === StaffDutyStatus.OFF_DUTY ? styles.rosterKpiCardActive : ''
            }`}
            onClick={() => setStatusFilter(StaffDutyStatus.OFF_DUTY)}
          >
            <div className={styles.rosterKpiLabel}>Ngoài ca trực</div>
            <div className={styles.rosterKpiValue}>{metrics.offDuty}</div>
            <div className={styles.rosterKpiSubtext}>Chưa check-in nhận ca hôm nay</div>
          </div>

          {/* Card 5: Nghỉ phép */}
          <div
            className={`${styles.rosterKpiCard} ${
              statusFilter === StaffDutyStatus.ON_LEAVE ? styles.rosterKpiCardActive : ''
            }`}
            onClick={() => setStatusFilter(StaffDutyStatus.ON_LEAVE)}
          >
            <div className={styles.rosterKpiLabel} style={{ color: '#c41d7f' }}>
              Nghỉ phép
            </div>
            <div className={styles.rosterKpiValue} style={{ color: '#c41d7f' }}>
              {metrics.onLeave}
            </div>
            <div className={styles.rosterKpiSubtext}>Tạm ngưng nhận đơn theo lịch</div>
          </div>
        </div>
      </div>

      {/* 2. Filter Toolbar */}
      <div className={styles.filterToolbarWrapper}>
        <div className={styles.filterRow}>
          <div className={styles.filterControls}>
            {/* Search Input */}
            <Input
              className={styles.searchInput}
              placeholder="Tìm theo tên, SĐT, khu vực, phương tiện..."
              prefix={<SearchOutlined />}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              allowClear
            />

            {/* Role Filter */}
            <Select
              className={styles.filterSelect}
              value={roleFilter}
              onChange={(val) => setRoleFilter(val)}
              options={[
                { value: 'ALL', label: 'Tất cả vai trò' },
                { value: StaffRole.STAFF, label: 'Nhân sự thực địa (Staff)' },
                { value: StaffRole.COORDINATOR, label: 'Điều phối viên (Coordinator)' },
              ]}
            />

            {/* Duty Status Filter */}
            <Select
              className={styles.filterSelect}
              value={statusFilter}
              onChange={(val) => setStatusFilter(val)}
              options={[
                { value: 'ALL', label: 'Tất cả trạng thái' },
                { value: StaffDutyStatus.AVAILABLE, label: 'Sẵn sàng nhận việc' },
                { value: StaffDutyStatus.ON_DUTY, label: 'Đang làm việc' },
                { value: StaffDutyStatus.BUSY, label: 'Bận / Cao điểm' },
                { value: StaffDutyStatus.OFF_DUTY, label: 'Ngoài ca trực' },
                { value: StaffDutyStatus.ON_LEAVE, label: 'Nghỉ phép' },
              ]}
            />

            {/* Area Filter */}
            <Select
              className={styles.filterSelect}
              value={areaFilter}
              onChange={(val) => setAreaFilter(val)}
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
            Danh sách nhân sự & Tiến độ tải công việc
            <span className={styles.staffCountBadge}>{filteredStaff.length} nhân sự</span>
          </h4>
        </div>

        <Table
          dataSource={filteredStaff}
          rowKey="id"
          pagination={{ pageSize: 8, showSizeChanger: true }}
          loading={isLoading}
          columns={[
            // Column 1: Profile Info
            {
              title: 'Hồ sơ nhân sự',
              key: 'profile',
              render: (_, staff: StaffProfile) => {
                const initials = staff.displayName
                  .split(' ')
                  .slice(-2)
                  .map((w) => w[0])
                  .join('')
                  .toUpperCase();
                return (
                  <div
                    className={styles.staffProfileCell}
                    onClick={() => onSelectStaff?.(staff)}
                    style={{ cursor: onSelectStaff ? 'pointer' : 'default' }}
                  >
                    <div className={styles.staffAvatar}>{initials || 'ST'}</div>
                    <div className={styles.staffInfoMeta}>
                      <div className={styles.staffNameRow}>
                        <span className={styles.staffNameText}>{staff.displayName}</span>
                        {staff.role === StaffRole.COORDINATOR ? (
                          <Tag color="purple" style={{ fontSize: 10 }}>
                            Điều phối
                          </Tag>
                        ) : (
                          <Tag color="blue" style={{ fontSize: 10 }}>
                            Thực địa
                          </Tag>
                        )}
                      </div>
                      <span className={styles.staffIdSubtext}>{staff.id}</span>
                    </div>
                  </div>
                );
              },
            },

            // Column 2: Contact & Area
            {
              title: 'Liên hệ & Khu vực',
              key: 'contact',
              render: (_, staff: StaffProfile) => (
                <div className={styles.contactMetaCell}>
                  <a href={`tel:${staff.phone}`} className={styles.phoneLink}>
                    {staff.phone}
                  </a>
                  <span className={styles.areaText}>
                    📍 {staff.activeArea || 'Chưa gán khu vực'}
                  </span>
                  {staff.vehicleType && (
                    <span className={styles.vehicleText}>
                      🚚 {staff.vehicleType}
                    </span>
                  )}
                </div>
              ),
            },

            // Column 3: Skills
            {
              title: 'Kỹ năng chuyên môn',
              key: 'skills',
              render: (_, staff: StaffProfile) => (
                <div className={styles.skillsGroup}>
                  {staff.skills && staff.skills.length > 0 ? (
                    staff.skills.map((skill) => (
                      <Tag
                        key={skill}
                        color={getSkillTagColor(skill)}
                        style={{ fontSize: 11, margin: '2px 4px 2px 0' }}
                      >
                        {getSkillLabel(skill)}
                      </Tag>
                    ))
                  ) : (
                    <span style={{ fontSize: 12, color: '#8c8c8c' }}>Chưa cập nhật</span>
                  )}
                </div>
              ),
            },

            // Column 4: Duty Status
            {
              title: 'Trạng thái trực',
              key: 'dutyStatus',
              render: (_, staff: StaffProfile) => (
                <div>
                  {renderDutyBadge(staff.dutyStatus)}
                </div>
              ),
            },

            // Column 5: Active Workload
            {
              title: 'Tải công việc hôm nay',
              key: 'workload',
              render: (_, staff: StaffProfile) => {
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
                        style={{
                          color:
                            (staff.workload?.incidentCount || 0) > 0 ? '#ff4d4f' : 'inherit',
                        }}
                      >
                        Sự cố: {staff.workload?.incidentCount || 0}
                      </span>
                    </div>
                  </div>
                );
              },
            },

            // Column 6: Quick Actions
            {
              title: 'Thao tác nhanh',
              key: 'actions',
              align: 'right',
              render: (_, staff: StaffProfile) => {
                const isOffDuty = staff.dutyStatus === StaffDutyStatus.OFF_DUTY;
                const isAvailable = staff.dutyStatus === StaffDutyStatus.AVAILABLE;
                const isOnDuty = staff.dutyStatus === StaffDutyStatus.ON_DUTY;

                return (
                  <div className={styles.actionsGroup}>
                    {/* Check-in / Check-out button */}
                    {isOffDuty ? (
                      <Tooltip title="Nhận ca trực hôm nay (Chuyển sang Sẵn sàng)">
                        <Button
                          size="small"
                          icon={<LoginOutlined />}
                          style={{ color: '#52c41a', borderColor: '#52c41a' }}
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
                          size="small"
                          icon={<LogoutOutlined />}
                          onClick={() =>
                            handleUpdateDutyStatus(staff.id, StaffDutyStatus.OFF_DUTY)
                          }
                        >
                          Check-out
                        </Button>
                      </Tooltip>
                    )}

                    {/* Toggle Available <-> On Duty */}
                    {isAvailable && (
                      <Tooltip title="Chuyển sang Đang làm việc">
                        <Button
                          size="small"
                          icon={<ClockCircleOutlined />}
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
                          size="small"
                          icon={<CheckCircleOutlined />}
                          onClick={() =>
                            handleUpdateDutyStatus(staff.id, StaffDutyStatus.AVAILABLE)
                          }
                        >
                          Sẵn sàng
                        </Button>
                      </Tooltip>
                    )}

                    {/* Edit Profile button */}
                    <Tooltip title="Chỉnh sửa thông tin hồ sơ nhân sự">
                      <Button
                        size="small"
                        icon={<EditOutlined />}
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
