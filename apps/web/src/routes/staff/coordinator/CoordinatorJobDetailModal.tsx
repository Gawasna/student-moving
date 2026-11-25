import React, { useEffect, useState } from 'react';
import { Modal } from 'antd';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  ShieldAlert,
  User,
} from 'lucide-react';
import {
  JobModel,
  JobStatus,
  SyncStatus,
} from '@student-moving/shared';
import { Button, StatusBadge } from '@/design-system';
import { authService } from '@/services/auth.service';
import { mediaStorageService } from '@/services/media-storage.service';
import { CoordinatorJobModel, CoordinatorJobStatus } from './types';
import styles from './CoordinatorWorkspace.module.css';

export interface CoordinatorJobDetailModalProps {
  job: (JobModel | CoordinatorJobModel) | null;
  open: boolean;
  onClose: () => void;
  onResolveConflict?: (jobId: string, action: 'KEEP_SERVER' | 'RETRY_SYNC') => void;
}

export const CoordinatorJobDetailModal: React.FC<CoordinatorJobDetailModalProps> = ({
  job,
  open,
  onClose,
  onResolveConflict,
}) => {
  const [evidenceUrls, setEvidenceUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open || !job) return;
    const token = authService.getStaffSession()?.token;
    if (!token) return;

    let cancelled = false;
    const created: string[] = [];
    const load = async () => {
      const next: Record<string, string> = {};
      for (const ev of job.evidences || []) {
        if (!ev.storageKey) continue;
        try {
          const url = await mediaStorageService.fetchAuthenticatedMediaUrl(ev.storageKey, token);
          created.push(url);
          next[ev.id] = url;
        } catch {
          // Ignore unavailable image
        }
      }
      if (!cancelled) setEvidenceUrls(next);
    };
    load();
    return () => {
      cancelled = true;
      created.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [open, job]);

  if (!job) return null;

  const coordJob = job as CoordinatorJobModel;
  const pickupAddress = job.booking?.pickupAddress || 'Chưa cập nhật';
  const dropoffAddress = job.booking?.dropoffAddress || 'Chưa cập nhật';
  const customerName = job.booking?.customer?.displayName || 'Khách hàng';
  const customerPhone = job.booking?.customer?.phone || 'Chưa có SĐT';
  const staffName = job.assignedStaff?.displayName || 'Chưa phân công nhân sự';
  const staffPhone = job.assignedStaff?.phone || '';
  const items = job.items || [];
  const evidences = job.evidences || [];
  const incidents = coordJob.incidents || [];

  const hasVersionMismatch =
    typeof coordJob.serverVersion === 'number' && coordJob.serverVersion !== job.version;
  const hasConflict = Boolean(coordJob.hasSyncConflict || hasVersionMismatch);
  const syncStatusBadge = hasConflict
    ? 'CONFLICT'
    : coordJob.localSyncStatus || SyncStatus.SYNCED;

  const formatSchedule = (isoString?: string | null) => {
    if (!isoString) return 'Chưa xác định';
    try {
      const d = new Date(isoString);
      return `${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} ngày ${d.toLocaleDateString('vi-VN')}`;
    } catch {
      return isoString;
    }
  };

  const renderJobStatusBadge = () => {
    if (coordJob.status === CoordinatorJobStatus.PENDING) {
      return <StatusBadge status={JobStatus.ASSIGNED} label="Chờ phân công" />;
    }
    if (coordJob.status === CoordinatorJobStatus.INCIDENT) {
      return <StatusBadge status="CONFLICT" label="Có sự cố" />;
    }
    return <StatusBadge status={job.status} />;
  };

  return (
    <Modal
      title={
        <div className={styles.modalHeaderRow}>
          <span>Hồ Sơ Công Việc #{job.id.slice(0, 8)}</span>
          {renderJobStatusBadge()}
          <StatusBadge status={syncStatusBadge} />
        </div>
      }
      open={open}
      onCancel={onClose}
      footer={[
        <Button key="close" variant="primary" onClick={onClose}>
          Đóng hồ sơ
        </Button>,
      ]}
      width={720}
    >
      {/* 1. Lộ trình vận chuyển */}
      <div className={styles.modalSection}>
        <div className={styles.modalSectionTitle}>Lộ trình vận chuyển</div>
        <div className={styles.modalGrid}>
          <div>
            <div className={styles.modalFieldLabel}>Điểm đón đồ</div>
            <div className={styles.modalFieldValue}>
              <MapPin size={15} className={styles.iconPrimary} aria-hidden="true" />
              <span>{pickupAddress}</span>
            </div>
          </div>

          <div>
            <div className={styles.modalFieldLabel}>Điểm giao đồ</div>
            <div className={styles.modalFieldValue}>
              <MapPin size={15} className={styles.iconSuccess} aria-hidden="true" />
              <span>{dropoffAddress}</span>
            </div>
          </div>

          <div>
            <div className={styles.modalFieldLabel}>Thời gian hẹn</div>
            <div className={styles.modalFieldValue}>
              <Clock size={15} className={styles.iconMuted} aria-hidden="true" />
              <span>{formatSchedule(job.scheduledAt || job.booking?.preferredTime)}</span>
            </div>
          </div>

          <div>
            <div className={styles.modalFieldLabel}>Khối lượng ước tính</div>
            <div className={styles.modalFieldValue}>
              {job.booking?.estimatedVolume ? `${job.booking.estimatedVolume} m³` : 'Tiêu chuẩn'}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Khách hàng & Nhân sự phụ trách */}
      <div className={styles.modalSection}>
        <div className={styles.modalSectionTitle}>Khách hàng & Nhân sự phụ trách</div>
        <div className={styles.modalGrid}>
          <div>
            <div className={styles.modalFieldLabel}>Khách hàng sinh viên</div>
            <div className={styles.modalFieldValue}>
              <User size={15} className={styles.iconMuted} aria-hidden="true" />
              <span>{customerName}</span>
              <a href={`tel:${customerPhone}`} className={styles.modalLink}>
                {customerPhone}
              </a>
            </div>
          </div>

          <div>
            <div className={styles.modalFieldLabel}>Nhân viên hiện trường</div>
            <div className={styles.modalFieldValue}>
              {job.assignedStaffId ? (
                <>
                  <span className={styles.staffBadgePill}>{staffName}</span>
                  {staffPhone && (
                    <a href={`tel:${staffPhone}`} className={styles.modalLink}>
                      {staffPhone}
                    </a>
                  )}
                </>
              ) : (
                <span className={styles.staffUnassignedPill}>Chưa phân công</span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Trạng thái đồng bộ & Phiên bản OCC */}
      <div className={styles.modalSection}>
        <div className={styles.modalSectionTitle}>Đồng bộ & Kiểm soát phiên bản (OCC)</div>
        <div className={styles.modalGrid}>
          <div>
            <div className={styles.modalFieldLabel}>Phiên bản bản ghi (OCC Version)</div>
            <div className={styles.modalFieldValue}>
              <span className={styles.versionCodePill}>v{job.version}</span>
              {typeof coordJob.serverVersion === 'number' && (
                <span className={styles.modalMutedText}>
                  (Máy chủ: v{coordJob.serverVersion})
                </span>
              )}
            </div>
          </div>

          <div>
            <div className={styles.modalFieldLabel}>Trạng thái đồng bộ dữ liệu</div>
            <div className={styles.modalFieldValue}>
              <StatusBadge status={syncStatusBadge} />
              <span className={styles.modalMutedText}>
                Cập nhật: {formatSchedule(job.updatedAt)}
              </span>
            </div>
          </div>
        </div>

        {hasConflict && (
          <div className={styles.conflictPanel} role="alert">
            <div className={styles.conflictHeader}>
              <ShieldAlert size={16} aria-hidden="true" />
              <span>Phát hiện xung đột phiên bản (OCC Conflict)</span>
            </div>
            <p className={styles.conflictBody}>
              {coordJob.syncErrorMessage ||
                `Bản ghi cục bộ (v${job.version}) không khớp với phiên bản máy chủ${
                  typeof coordJob.serverVersion === 'number' ? ` (v${coordJob.serverVersion})` : ''
                }. Vui lòng đối chiếu trước khi ghi đè thay đổi điều phối.`}
            </p>
            {onResolveConflict && (
              <div className={styles.conflictActions}>
                <Button
                  variant="secondary"
                  size="small"
                  onClick={() => onResolveConflict(job.id, 'KEEP_SERVER')}
                >
                  Giữ bản máy chủ
                </Button>
                <Button
                  variant="primary"
                  size="small"
                  icon={<RefreshCw size={13} aria-hidden="true" />}
                  onClick={() => onResolveConflict(job.id, 'RETRY_SYNC')}
                >
                  Thử đồng bộ lại
                </Button>
              </div>
            )}
          </div>
        )}

        {job.abandonedReason && (
          <div className={styles.abandonedPanel}>
            <strong>Lý do hủy / bỏ dở đơn:</strong> {job.abandonedReason}
          </div>
        )}
      </div>

      {/* 4. Sự cố vận hành (nếu có) */}
      {incidents.length > 0 && (
        <div className={styles.modalSection}>
          <div className={styles.modalSectionTitle}>
            Sự cố vận hành liên quan ({incidents.length})
          </div>
          <div className={styles.modalListStack}>
            {incidents.map((inc) => (
              <div key={inc.id} className={styles.modalItemRow}>
                <div>
                  <div className={styles.modalFieldValue}>
                    <AlertTriangle size={14} className={styles.iconMuted} aria-hidden="true" />
                    <span>{inc.description}</span>
                  </div>
                  {inc.resolution && (
                    <div className={styles.modalMutedText}>Hướng xử lý: {inc.resolution}</div>
                  )}
                </div>
                <StatusBadge
                  status={inc.status === 'RESOLVED' ? JobStatus.COMPLETED : 'CONFLICT'}
                  label={inc.status === 'RESOLVED' ? 'Đã xử lý' : 'Đang mở'}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Kiểm kê đồ đạc */}
      <div className={styles.modalSection}>
        <div className={styles.modalSectionTitle}>
          Danh mục kiểm kê hiện trường ({items.length} món)
        </div>
        {items.length === 0 ? (
          <p className={styles.modalMutedText}>
            Nhân viên chưa thực hiện kiểm kê hoặc chưa có món đồ nào được ghi nhận.
          </p>
        ) : (
          <div className={styles.modalListStack}>
            {items.map((it) => (
              <div key={it.id} className={styles.modalItemRow}>
                <span>
                  <strong>{it.quantity}x</strong> {it.name}
                </span>
                {it.inspections && it.inspections.length > 0 ? (
                  <StatusBadge status={JobStatus.COMPLETED} label="Đã kiểm tra" />
                ) : (
                  <StatusBadge status={JobStatus.ASSIGNED} label="Mới ghi nhận" />
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 6. Hồ sơ nghiệm thu & Bằng chứng ảnh */}
      <div className={styles.modalSection}>
        <div className={styles.modalSectionTitle}>Hồ sơ nghiệm thu & Bằng chứng</div>
        <div className={styles.modalGrid}>
          <div>
            <div className={styles.modalFieldLabel}>Ảnh hiện trường lưu trữ</div>
            <div className={styles.modalFieldValue}>
              {evidences.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--ds-space-2)' }}>
                  <span className={styles.evidenceCountPill}>
                    <Camera size={13} aria-hidden="true" />
                    <span>{evidences.length} ảnh đã đồng bộ</span>
                  </span>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--ds-space-2)' }}>
                    {evidences.map((ev) =>
                      evidenceUrls[ev.id] ? (
                        <img
                          key={ev.id}
                          src={evidenceUrls[ev.id]}
                          alt={`Bằng chứng ${ev.type}`}
                          style={{
                            width: 64,
                            height: 64,
                            objectFit: 'cover',
                            borderRadius: 'var(--ds-radius-sm)',
                            border: '1px solid var(--ds-color-border)',
                          }}
                        />
                      ) : null
                    )}
                  </div>
                </div>
              ) : (
                <span className={styles.modalMutedText}>Chưa có ảnh</span>
              )}
            </div>
          </div>

          <div>
            <div className={styles.modalFieldLabel}>Biên bản bàn giao điện tử</div>
            <div className={styles.modalFieldValue}>
              {job.status === JobStatus.COMPLETED && job.completionReceipt ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--ds-space-1)' }}>
                  <span className={styles.modalSuccessText}>
                    <CheckCircle2 size={15} aria-hidden="true" />
                    <span>Đã ký nhận điện tử</span>
                  </span>
                  <span className={styles.modalMutedText}>
                    Nhân viên bàn giao: <strong>{job.completionReceipt.confirmedByName}</strong>
                  </span>
                  {job.completionReceipt.signature && (
                    <span className={styles.modalMutedText}>
                      Người nhận ký: <strong>{job.completionReceipt.signature.signerName}</strong> (
                      {new Date(job.completionReceipt.signature.signedAt).toLocaleString('vi-VN')})
                    </span>
                  )}
                </div>
              ) : job.status === JobStatus.COMPLETED ? (
                <span className={styles.modalSuccessText}>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  <span>Đã ký nhận điện tử</span>
                </span>
              ) : (
                <span className={styles.modalMutedText}>Đang trong tiến trình vận chuyển</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
