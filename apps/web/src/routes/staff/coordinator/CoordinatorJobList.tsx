import React from 'react';
import { Table, Input, Select, Button, Tag } from 'antd';
import { SearchOutlined, ReloadOutlined, EyeOutlined } from '@ant-design/icons';
import { JobModel, JobStatus } from '@student-moving/shared';
import { StatusBadge, EmptyState } from '@/design-system';
import styles from './CoordinatorWorkspace.module.css';

export interface CoordinatorJobListProps {
  jobs: JobModel[];
  isLoading?: boolean;
  search: string;
  statusFilter: string;
  onSearchChange: (search: string) => void;
  onStatusFilterChange: (status: string) => void;
  onRefresh?: () => void;
  onViewJob: (job: JobModel) => void;
}

export const CoordinatorJobList: React.FC<CoordinatorJobListProps> = ({
  jobs,
  isLoading = false,
  search,
  statusFilter,
  onSearchChange,
  onStatusFilterChange,
  onRefresh,
  onViewJob,
}) => {
  const filteredJobs = jobs.filter((job) => {
    const s = search.toLowerCase();
    const matchesSearch =
      !s ||
      job.id.toLowerCase().includes(s) ||
      (job.booking?.pickupAddress || '').toLowerCase().includes(s) ||
      (job.booking?.dropoffAddress || '').toLowerCase().includes(s) ||
      (job.booking?.customer?.displayName || '').toLowerCase().includes(s) ||
      (job.booking?.customer?.phone || '').includes(s) ||
      (job.assignedStaff?.displayName || '').toLowerCase().includes(s);

    const matchesStatus = statusFilter === 'ALL' || job.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const formatSchedule = (isoString?: string | null) => {
    if (!isoString) return '--';
    try {
      const d = new Date(isoString);
      return `${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} · ${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`;
    } catch {
      return isoString;
    }
  };

  const columns = [
    {
      title: 'Mã Job',
      dataIndex: 'id',
      key: 'id',
      width: 100,
      render: (id: string) => <span className={styles.jobIdCode}>#{id.slice(0, 8)}</span>,
    },
    {
      title: 'Khách hàng',
      key: 'customer',
      width: 180,
      render: (_: unknown, record: JobModel) => (
        <div className={styles.customerCell}>
          <span className={styles.customerName}>
            {record.booking?.customer?.displayName || 'Khách hàng SV'}
          </span>
          <span className={styles.customerPhone}>
            {record.booking?.customer?.phone || '0901234567'}
          </span>
        </div>
      ),
    },
    {
      title: 'Lộ trình di chuyển',
      key: 'route',
      render: (_: unknown, record: JobModel) => (
        <div className={styles.routeCell}>
          <div className={styles.routeItem}>
            <strong>Đón:</strong> {record.booking?.pickupAddress || 'KTX Khu A'}
          </div>
          <div className={styles.routeItem}>
            <strong>Giao:</strong> {record.booking?.dropoffAddress || 'Quận 9'}
          </div>
        </div>
      ),
    },
    {
      title: 'Thời gian hẹn',
      key: 'schedule',
      width: 130,
      render: (_: unknown, record: JobModel) => (
        <span style={{ fontSize: 13, color: 'var(--color-text-secondary)' }}>
          {formatSchedule(record.scheduledAt || record.booking?.preferredTime)}
        </span>
      ),
    },
    {
      title: 'Nhân sự thực địa',
      key: 'staff',
      width: 170,
      render: (_: unknown, record: JobModel) => (
        <div className={styles.staffCell}>
          {record.assignedStaff ? (
            <Tag color="blue">{record.assignedStaff.displayName}</Tag>
          ) : (
            <Tag color="warning">Chưa phân công</Tag>
          )}
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      width: 150,
      render: (status: JobStatus) => <StatusBadge status={status} />,
    },
    {
      title: 'Thao tác',
      key: 'action',
      width: 100,
      render: (_: unknown, record: JobModel) => (
        <Button
          size="small"
          onClick={() => onViewJob(record)}
          icon={<EyeOutlined />}
        >
          Hồ sơ
        </Button>
      ),
    },
  ];

  return (
    <div>
      {/* Functional Filter Toolbar */}
      <div className={styles.toolbarCard}>
        <div className={styles.filterControls}>
          <Input
            prefix={<SearchOutlined style={{ color: 'var(--color-text-tertiary)' }} />}
            placeholder="Tìm theo mã job, khách hàng, nhân viên, địa chỉ..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            allowClear
            size="large"
            className={styles.searchInput}
          />

          <Select
            value={statusFilter}
            onChange={(val) => onStatusFilterChange(val)}
            size="large"
            className={styles.statusSelect}
            options={[
              { label: 'Tất cả trạng thái', value: 'ALL' },
              { label: 'Đã phân công', value: JobStatus.ASSIGNED },
              { label: 'Đang thực hiện', value: JobStatus.IN_PROGRESS },
              { label: 'Hoàn tất nghiệm thu', value: JobStatus.COMPLETED },
              { label: 'Đã hủy', value: JobStatus.ABANDONED },
            ]}
          />

          {onRefresh && (
            <Button
              icon={<ReloadOutlined />}
              onClick={onRefresh}
              size="large"
              loading={isLoading}
            >
              Làm mới
            </Button>
          )}
        </div>

        <span className={styles.summaryCount}>
          Hiển thị {filteredJobs.length} / {jobs.length} công việc
        </span>
      </div>

      {/* Empty State */}
      {!isLoading && filteredJobs.length === 0 && (
        <div style={{ background: '#ffffff', border: '1px solid var(--color-border)', borderRadius: 4, padding: 32 }}>
          <EmptyState
            title="Không tìm thấy công việc phù hợp"
            description="Vui lòng kiểm tra lại từ khóa tìm kiếm hoặc đặt lại bộ lọc trạng thái vận hành."
            action={
              (search || statusFilter !== 'ALL') ? (
                <Button
                  onClick={() => {
                    onSearchChange('');
                    onStatusFilterChange('ALL');
                  }}
                >
                  Đặt lại bộ lọc
                </Button>
              ) : undefined
            }
          />
        </div>
      )}

      {/* Desktop Table View (Section 13) */}
      {!isLoading && filteredJobs.length > 0 && (
        <div className={styles.tableCard}>
          <Table<JobModel>
            columns={columns}
            dataSource={filteredJobs}
            rowKey="id"
            pagination={{ pageSize: 10, showSizeChanger: false }}
            size="middle"
          />
        </div>
      )}

      {/* Mobile Card List View (Section 26) */}
      {!isLoading && filteredJobs.length > 0 && (
        <div className={styles.mobileCardsContainer}>
          {filteredJobs.map((job) => (
            <div key={job.id} className={styles.mobileCard}>
              <div className={styles.mobileCardHeader}>
                <span className={styles.jobIdCode}>#{job.id.slice(0, 8)}</span>
                <StatusBadge status={job.status} />
              </div>

              <div className={styles.mobileCardBody}>
                <div>
                  <div style={{ fontWeight: 600, color: 'var(--color-text)' }}>
                    {job.booking?.customer?.displayName || 'Khách hàng SV'} (
                    {job.booking?.customer?.phone || '0901234567'})
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginTop: 2 }}>
                    Hẹn: {formatSchedule(job.scheduledAt || job.booking?.preferredTime)}
                  </div>
                </div>

                <div className={styles.routeCell}>
                  <div className={styles.routeItem}>
                    <strong>Đón:</strong> {job.booking?.pickupAddress}
                  </div>
                  <div className={styles.routeItem}>
                    <strong>Giao:</strong> {job.booking?.dropoffAddress}
                  </div>
                </div>

                <div>
                  <span style={{ fontSize: 12, color: 'var(--color-text-secondary)', marginRight: 6 }}>
                    Nhân viên:
                  </span>
                  {job.assignedStaff ? (
                    <Tag color="blue">{job.assignedStaff.displayName}</Tag>
                  ) : (
                    <Tag color="warning">Chưa phân công</Tag>
                  )}
                </div>
              </div>

              <div className={styles.mobileCardFooter}>
                <Button
                  type="primary"
                  size="middle"
                  onClick={() => onViewJob(job)}
                  icon={<EyeOutlined />}
                  style={{ minHeight: 44 }}
                >
                  Xem hồ sơ chi tiết
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
