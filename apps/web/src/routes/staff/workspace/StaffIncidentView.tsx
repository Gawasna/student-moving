import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Card, Input, Select, Tag, Typography, message } from 'antd';
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldAlert } from 'lucide-react';
import { JobIncidentModel, JobIncidentStatus, JobModel, JobStatus } from '@student-moving/shared';
import { Button, EmptyState, Stack } from '@/design-system';
import { bookingService } from '@/services/booking.service';

const INCIDENT_REASONS = [
  'Xe gặp sự cố kỹ thuật / thủng lốp',
  'Tai nạn hoặc kẹt xe nghiêm trọng',
  'Nhân sự gặp sự cố sức khỏe đột xuất',
  'Khách hàng vắng mặt / không liên lạc được',
  'Hàng hóa vượt tải / điều kiện hiện trường bất khả kháng',
];

const INCIDENT_STATUS_META: Record<JobIncidentStatus, { label: string; color: string }> = {
  [JobIncidentStatus.OPEN]: { label: 'Chờ điều phối xử lý', color: 'warning' },
  [JobIncidentStatus.RESOLVED_REASSIGNED]: { label: 'Đã điều phối thay người', color: 'processing' },
  [JobIncidentStatus.RESOLVED_ABANDONED]: { label: 'Đã hủy chuyến', color: 'error' },
};

const ACTIVE_REPORTABLE_STATUSES = new Set<JobStatus>([
  JobStatus.ASSIGNED,
  JobStatus.IN_PROGRESS,
  JobStatus.PICKUP_COMPLETED,
  JobStatus.IN_TRANSIT,
  JobStatus.DELIVERY_INSPECTION,
]);

export interface StaffIncidentViewProps {
  jobs: JobModel[];
  isOffline: boolean;
  onIncidentReported?: () => void;
}

export const StaffIncidentView: React.FC<StaffIncidentViewProps> = ({
  jobs,
  isOffline,
  onIncidentReported,
}) => {
  const [incidents, setIncidents] = useState<JobIncidentModel[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState<string>('');
  const [reason, setReason] = useState<string>(INCIDENT_REASONS[0]);
  const [note, setNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const reportableJobs = useMemo(
    () =>
      jobs.filter(
        (j) =>
          ACTIVE_REPORTABLE_STATUSES.has(j.status) &&
          j.activeIncident?.status !== JobIncidentStatus.OPEN
      ),
    [jobs]
  );

  useEffect(() => {
    if (!selectedJobId && reportableJobs.length > 0) {
      setSelectedJobId(reportableJobs[0].id);
    } else if (selectedJobId && !reportableJobs.some((j) => j.id === selectedJobId)) {
      setSelectedJobId(reportableJobs[0]?.id ?? '');
    }
  }, [reportableJobs, selectedJobId]);

  const loadIncidents = useCallback(async () => {
    if (isOffline) return;
    setIsLoading(true);
    const res = await bookingService.listStaffIncidents();
    setIsLoading(false);
    if (res.success && res.data) {
      setIncidents(res.data);
    }
  }, [isOffline]);

  useEffect(() => {
    loadIncidents();
  }, [loadIncidents]);

  const handleSubmit = async () => {
    if (!selectedJobId || !reason.trim()) return;
    setIsSubmitting(true);
    const res = await bookingService.reportJobIncident(selectedJobId, {
      reason: reason.trim(),
      note: note.trim() || null,
    });
    setIsSubmitting(false);

    if (res.success) {
      message.success('Đã gửi báo cáo sự cố tới điều phối viên.');
      setNote('');
      await loadIncidents();
      onIncidentReported?.();
    } else {
      message.error(res.error?.message || 'Không thể gửi báo cáo sự cố.');
    }
  };

  return (
    <Stack gap="md">
      <Card
        size="small"
        title={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ShieldAlert size={18} aria-hidden="true" />
            <span>Báo cáo sự cố ngoài hiện trường</span>
          </span>
        }
      >
        <Stack gap="sm">
          <Alert
            type="info"
            showIcon
            message="Khi báo sự cố, tiến độ chuyến sẽ tạm khóa để điều phối viên thay người (Reassign) hoặc chốt hủy chuyến."
          />

          {reportableJobs.length === 0 ? (
            <Typography.Text type="secondary">
              Hiện không có chuyến đang thực hiện nào khả dụng để báo cáo sự cố.
            </Typography.Text>
          ) : (
            <>
              <div>
                <Typography.Text strong>Chọn chuyến gặp sự cố</Typography.Text>
                <Select
                  style={{ width: '100%', marginTop: 4 }}
                  value={selectedJobId || undefined}
                  onChange={setSelectedJobId}
                  options={reportableJobs.map((j) => ({
                    value: j.id,
                    label: `#${j.id.slice(0, 8)} — ${j.booking?.pickupAddress || 'Điểm đón'} → ${j.booking?.dropoffAddress || 'Điểm giao'}`,
                  }))}
                />
              </div>

              <div>
                <Typography.Text strong>Loại sự cố</Typography.Text>
                <Select
                  style={{ width: '100%', marginTop: 4 }}
                  value={reason}
                  onChange={setReason}
                  options={INCIDENT_REASONS.map((item) => ({ value: item, label: item }))}
                />
              </div>

              <div>
                <Typography.Text strong>Mô tả chi tiết (không bắt buộc)</Typography.Text>
                <Input.TextArea
                  style={{ marginTop: 4 }}
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ghi rõ vị trí hiện tại, tình trạng xe hoặc hàng hóa để điều phối viên hỗ trợ..."
                />
              </div>

              <Button
                variant="danger"
                touchSize="field"
                icon={<AlertTriangle size={16} aria-hidden="true" />}
                loading={isSubmitting}
                disabled={isOffline || !selectedJobId}
                onClick={handleSubmit}
              >
                Gửi báo cáo sự cố
              </Button>
            </>
          )}
        </Stack>
      </Card>

      <Card
        size="small"
        title="Lịch sử sự cố của tôi"
        extra={
          <Button
            variant="ghost"
            size="small"
            icon={<RefreshCw size={14} aria-hidden="true" />}
            onClick={loadIncidents}
            loading={isLoading}
            disabled={isOffline}
          >
            Làm mới
          </Button>
        }
      >
        {incidents.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 size={28} aria-hidden="true" />}
            title="Chưa có sự cố nào"
            description="Các báo cáo sự cố bạn đã gửi hoặc thuộc chuyến được phân công sẽ hiển thị tại đây."
          />
        ) : (
          <Stack gap="sm">
            {incidents.map((inc) => {
              const meta = INCIDENT_STATUS_META[inc.status] ?? {
                label: inc.status,
                color: 'default',
              };
              return (
                <Card key={inc.id} size="small" type="inner">
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                      marginBottom: 6,
                    }}
                  >
                    <Typography.Text strong>Chuyến #{inc.jobId.slice(0, 8)}</Typography.Text>
                    <Tag color={meta.color}>{meta.label}</Tag>
                  </div>
                  <Typography.Paragraph style={{ marginBottom: 4 }}>
                    {inc.reason}
                  </Typography.Paragraph>
                  {inc.note ? (
                    <Typography.Text type="secondary" style={{ display: 'block', marginBottom: 4 }}>
                      {inc.note}
                    </Typography.Text>
                  ) : null}
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    Gửi lúc: {new Date(inc.createdAt).toLocaleString('vi-VN')}
                  </Typography.Text>
                </Card>
              );
            })}
          </Stack>
        )}
      </Card>
    </Stack>
  );
};
