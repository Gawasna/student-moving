import React, { useEffect, useState } from 'react';
import { Input, InputNumber, Select, Tag, message } from 'antd';
import { CheckCircle2, ShieldAlert } from 'lucide-react';
import {
  DisputeStatus,
  JobDisputeModel,
  JobStatus,
} from '@student-moving/shared';
import { Button } from '@/design-system';
import { bookingService } from '@/services/booking.service';
import styles from '../CoordinatorWorkspace.module.css';

interface CoordinatorDisputePanelProps {
  jobId: string;
  jobStatus: JobStatus | string;
  initialDisputes?: JobDisputeModel[];
  onFinalized?: () => void;
}

const DISPUTE_STATUS_TAGS: Record<DisputeStatus, { color: string; label: string }> = {
  [DisputeStatus.OPEN]: { color: 'orange', label: 'Mới mở' },
  [DisputeStatus.UNDER_REVIEW]: { color: 'processing', label: 'Đang xác minh' },
  [DisputeStatus.RESOLVED_COMPENSATED]: { color: 'green', label: 'Đã duyệt bồi thường' },
  [DisputeStatus.RESOLVED_NO_COMPENSATION]: { color: 'default', label: 'Không bồi thường' },
  [DisputeStatus.REJECTED]: { color: 'red', label: 'Từ chối' },
};

export const CoordinatorDisputePanel: React.FC<CoordinatorDisputePanelProps> = ({
  jobId,
  jobStatus,
  initialDisputes,
  onFinalized,
}) => {
  const [disputes, setDisputes] = useState<JobDisputeModel[]>(initialDisputes ?? []);
  const [loading, setLoading] = useState(false);
  const [activeDisputeId, setActiveDisputeId] = useState<string | null>(null);
  const [resolveStatus, setResolveStatus] = useState<
    'UNDER_REVIEW' | 'RESOLVED_COMPENSATED' | 'RESOLVED_NO_COMPENSATION' | 'REJECTED'
  >(DisputeStatus.RESOLVED_COMPENSATED);
  const [compensationAmount, setCompensationAmount] = useState<number>(0);
  const [resolutionNote, setResolutionNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [finalizing, setFinalizing] = useState(false);

  useEffect(() => {
    setDisputes(initialDisputes ?? []);
  }, [initialDisputes]);

  const reloadDisputes = async () => {
    setLoading(true);
    const res = await bookingService.listJobDisputes(jobId, 'staff');
    setLoading(false);
    if (res.success && res.data) {
      setDisputes(res.data);
    }
  };

  useEffect(() => {
    if (!initialDisputes && (jobStatus === JobStatus.DISPUTED || jobId)) {
      void reloadDisputes();
    }
  }, [jobId]);

  const hasOpenDisputes = disputes.some(
    (d) => d.status === DisputeStatus.OPEN || d.status === DisputeStatus.UNDER_REVIEW
  );

  if (jobStatus !== JobStatus.DISPUTED && disputes.length === 0 && !loading) {
    return null;
  }

  const handleResolve = async (disputeId: string) => {
    setBusyId(disputeId);
    const res = await bookingService.resolveJobDispute(jobId, disputeId, {
      status: resolveStatus,
      approvedCompensationAmount:
        resolveStatus === DisputeStatus.RESOLVED_COMPENSATED
          ? Math.max(0, Math.round(compensationAmount || 0))
          : 0,
      resolutionNote: resolutionNote.trim() || undefined,
    });
    setBusyId(null);

    if (res.success && res.data) {
      message.success('Đã cập nhật kết quả xử lý khiếu nại.');
      setDisputes((prev) => prev.map((d) => (d.id === disputeId ? res.data! : d)));
      setActiveDisputeId(null);
      setResolutionNote('');
      setCompensationAmount(0);
    } else {
      message.error(res.error?.message || 'Không thể xử lý khiếu nại.');
    }
  };

  const handleFinalize = async (
    targetStatus: Extract<JobStatus, 'CLIENT_CONFIRMED' | 'CLOSED' | 'IN_PROGRESS'>
  ) => {
    setFinalizing(true);
    const res = await bookingService.finalizeDisputedJob(jobId, { targetStatus });
    setFinalizing(false);

    if (res.success) {
      message.success(`Đã chuyển trạng thái chuyến sang ${targetStatus}.`);
      onFinalized?.();
    } else {
      message.error(res.error?.message || 'Không thể chốt đơn khiếu nại.');
    }
  };

  return (
    <div className={styles.modalSection}>
      <div className={styles.modalSectionTitle}>
        <ShieldAlert size={16} aria-hidden="true" />
        <span>Khiếu nại &amp; Bồi thường hậu kiểm ({disputes.length})</span>
      </div>

      {disputes.length === 0 ? (
        <span className={styles.modalMutedText}>Đang tải danh sách khiếu nại...</span>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--ds-space-2)' }}>
          {disputes.map((d) => {
            const tag = DISPUTE_STATUS_TAGS[d.status] ?? { color: 'default', label: d.status };
            const isEditing = activeDisputeId === d.id;
            return (
              <div
                key={d.id}
                style={{
                  border: '1px solid var(--ds-color-border, #e5e7eb)',
                  borderRadius: 8,
                  padding: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <strong>{d.title}</strong>
                  <Tag color={tag.color}>{tag.label}</Tag>
                </div>
                <div className={styles.modalMutedText} style={{ marginTop: 4 }}>
                  Loại: {d.category}
                  {d.itemName ? ` • Món đồ: ${d.itemName}` : ''} • Yêu cầu:{' '}
                  <strong>{d.claimedAmount.toLocaleString('vi-VN')}đ</strong>
                  {d.approvedCompensationAmount != null && (
                    <>
                      {' '}
                      • Duyệt bồi thường:{' '}
                      <strong>{d.approvedCompensationAmount.toLocaleString('vi-VN')}đ</strong>
                    </>
                  )}
                </div>
                <p style={{ margin: '6px 0' }}>{d.description}</p>
                {d.resolutionNote && (
                  <div className={styles.modalMutedText}>
                    Kết luận: <strong>{d.resolutionNote}</strong>
                  </div>
                )}

                {!isEditing ? (
                  <div style={{ marginTop: 8 }}>
                    <Button
                      size="small"
                      variant="secondary"
                      onClick={() => {
                        setActiveDisputeId(d.id);
                        setCompensationAmount(d.approvedCompensationAmount ?? d.claimedAmount);
                        setResolutionNote(d.resolutionNote ?? '');
                      }}
                    >
                      Xử lý / Cập nhật bồi thường
                    </Button>
                  </div>
                ) : (
                  <div
                    style={{
                      marginTop: 8,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <Select
                      value={resolveStatus}
                      onChange={(val) => setResolveStatus(val)}
                      options={[
                        { value: DisputeStatus.UNDER_REVIEW, label: 'Đang xác minh' },
                        { value: DisputeStatus.RESOLVED_COMPENSATED, label: 'Duyệt bồi thường' },
                        {
                          value: DisputeStatus.RESOLVED_NO_COMPENSATION,
                          label: 'Giải quyết - Không bồi thường',
                        },
                        { value: DisputeStatus.REJECTED, label: 'Từ chối khiếu nại' },
                      ]}
                    />
                    {resolveStatus === DisputeStatus.RESOLVED_COMPENSATED && (
                      <InputNumber
                        style={{ width: '100%' }}
                        min={0}
                        step={10000}
                        placeholder="Số tiền bồi thường (VNĐ)"
                        value={compensationAmount}
                        onChange={(val) => setCompensationAmount(Number(val ?? 0))}
                      />
                    )}
                    <Input.TextArea
                      rows={2}
                      placeholder="Ghi chú kết luận xử lý (tối thiểu 5 ký tự khi chốt)"
                      value={resolutionNote}
                      onChange={(e) => setResolutionNote(e.target.value)}
                    />
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Button
                        size="small"
                        variant="primary"
                        loading={busyId === d.id}
                        disabled={busyId === d.id}
                        onClick={() => void handleResolve(d.id)}
                      >
                        Lưu kết quả
                      </Button>
                      <Button
                        size="small"
                        variant="secondary"
                        onClick={() => setActiveDisputeId(null)}
                      >
                        Hủy
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {jobStatus === JobStatus.DISPUTED && (
        <div style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button
            size="small"
            variant="primary"
            loading={finalizing}
            disabled={hasOpenDisputes || finalizing}
            icon={<CheckCircle2 size={14} aria-hidden="true" />}
            onClick={() => void handleFinalize(JobStatus.CLIENT_CONFIRMED)}
          >
            Chốt nghiệm thu (CLIENT_CONFIRMED)
          </Button>
          <Button
            size="small"
            variant="secondary"
            loading={finalizing}
            disabled={hasOpenDisputes || finalizing}
            onClick={() => void handleFinalize(JobStatus.CLOSED)}
          >
            Đóng đơn luôn (CLOSED)
          </Button>
          <Button
            size="small"
            variant="danger"
            loading={finalizing}
            disabled={hasOpenDisputes || finalizing}
            onClick={() => void handleFinalize(JobStatus.IN_PROGRESS)}
          >
            Trả lại hiện trường (IN_PROGRESS)
          </Button>
        </div>
      )}
    </div>
  );
};
