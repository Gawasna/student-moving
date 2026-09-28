import React, { useState } from 'react';
import {
  PageShell,
  PageHeader,
  Toolbar,
  Input,
  Select,
  Table,
  Button,
  StatusBadge,
  Text,
  Inline,
} from '@/design-system';
import { JobStatus, SyncStatus, JobModel } from '@student-moving/shared';

export interface StaffJobListPageProps {
  jobs: JobModel[];
  onSelectJob: (jobId: string) => void;
  isOffline: boolean;
}

export const StaffJobListPage: React.FC<StaffJobListPageProps> = ({
  jobs,
  onSelectJob,
  isOffline,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const filteredJobs = jobs.filter((job) => {
    const matchesSearch =
      job.id.toLowerCase().includes(search.toLowerCase()) ||
      (job.booking?.pickupAddress || '').toLowerCase().includes(search.toLowerCase()) ||
      (job.booking?.customer?.displayName || '').toLowerCase().includes(search.toLowerCase());

    const matchesStatus = statusFilter === 'ALL' || job.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const columns = [
    {
      title: 'Mã Job',
      dataIndex: 'id',
      key: 'id',
      render: (id: string) => <Text variant="code">{id.slice(0, 8)}</Text>,
    },
    {
      title: 'Khách hàng',
      key: 'customer',
      render: (_: unknown, record: JobModel) => (
        <div>
          <div style={{ fontWeight: 600 }}>{record.booking?.customer?.displayName || 'Khách hàng SV'}</div>
          <Text variant="caption">{record.booking?.customer?.phone || '0901234567'}</Text>
        </div>
      ),
    },
    {
      title: 'Điểm lấy đồ → Bàn giao',
      key: 'route',
      render: (_: unknown, record: JobModel) => (
        <div style={{ maxWidth: 320 }}>
          <div style={{ fontSize: 'var(--font-size-body-sm)' }}>
            <strong>Đón:</strong> {record.booking?.pickupAddress || 'KTX Khu A'}
          </div>
          <div style={{ fontSize: 'var(--font-size-body-sm)', color: 'var(--color-text-secondary)' }}>
            <strong>Giao:</strong> {record.booking?.dropoffAddress || 'Võ Văn Ngân'}
          </div>
        </div>
      ),
    },
    {
      title: 'Trạng thái',
      dataIndex: 'status',
      key: 'status',
      render: (status: JobStatus) => <StatusBadge status={status} />,
    },
    {
      title: 'Đồng bộ',
      key: 'sync',
      render: () => <StatusBadge status={isOffline ? SyncStatus.LOCAL : SyncStatus.SYNCED} />,
    },
    {
      title: 'Thao tác',
      key: 'actions',
      render: (_: unknown, record: JobModel) => (
        <Button variant="primary" size="small" onClick={() => onSelectJob(record.id)}>
          Thực hiện
        </Button>
      ),
    },
  ];

  return (
    <PageShell>
      <PageHeader
        title="Danh Sách Công Việc Hiện Trường"
        description="Xem và thực hiện các công việc chuyển trọ được phân công. Có thể kiểm kê và thao tác khi mất mạng."
        actions={
          <Inline gap="sm">
            <Button variant="default" onClick={() => window.location.reload()}>
              Làm mới
            </Button>
          </Inline>
        }
      />

      <Toolbar>
        <Input
          placeholder="Tìm theo mã job, địa chỉ, khách hàng..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          style={{ width: 280 }}
          allowClear
        />
        <Select
          value={statusFilter}
          onChange={(val) => setStatusFilter(val)}
          style={{ width: 180 }}
          options={[
            { label: 'Tất cả trạng thái', value: 'ALL' },
            { label: 'Đã giao (Assigned)', value: JobStatus.ASSIGNED },
            { label: 'Đang thực hiện', value: JobStatus.IN_PROGRESS },
            { label: 'Hoàn tất', value: JobStatus.COMPLETED },
          ]}
        />
      </Toolbar>

      <Table<JobModel>
        dataSource={filteredJobs}
        columns={columns}
        rowKey="id"
      />
    </PageShell>
  );
};
