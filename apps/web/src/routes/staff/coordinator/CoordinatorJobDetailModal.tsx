import React, { useEffect, useState } from 'react';
import { Image, Input, InputNumber, Modal, Tag, message } from 'antd';
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';
import {
  DelayStatus,
  EconomySettlementSummary,
  EndpointPresence,
  EvidenceModel,
  EvidenceReviewStatus,
  ItemReconciliationStatus,
  ItemSource,
  JobModel,
  JobStatus,
  PriceAdjustmentModel,
  PriceAdjustmentStatus,
  SyncStatus,
} from '@student-moving/shared';
import { Button, StatusBadge } from '@/design-system';
import { authService } from '@/services/auth.service';
import { bookingService } from '@/services/booking.service';
import { mediaStorageService } from '@/services/media-storage.service';
import { CoordinatorJobModel, CoordinatorJobStatus } from './types';
import { CoordinatorDisputePanel } from './components/CoordinatorDisputePanel';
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
  const [notifyMessage, setNotifyMessage] = useState<string>('');
  const [notifyDelayMinutes, setNotifyDelayMinutes] = useState<number>(15);
  const [isNotifyingDelay, setIsNotifyingDelay] = useState<boolean>(false);
  const [adjustments, setAdjustments] = useState<PriceAdjustmentModel[]>([]);
  const [settlement, setSettlement] = useState<EconomySettlementSummary | null>(null);
  const [editAmountById, setEditAmountById] = useState<Record<string, number>>({});
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [localEvidences, setLocalEvidences] = useState<EvidenceModel[]>([]);
  const [reviewingEvidenceId, setReviewingEvidenceId] = useState<string | null>(null);
  const [rejectingEvidenceId, setRejectingEvidenceId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState<string>('');
  const [dropoffPresenceOverride, setDropoffPresenceOverride] = useState<EndpointPresence | null>(
    null
  );

  useEffect(() => {
    if (!job || !open) return;
    let active = true;
    void bookingService.getJobAdjustments(job.id).then((res) => {
      if (!active || !res.success || !res.data) return;
      setAdjustments(res.data.adjustments);
      setSettlement(res.data.settlement);
    });
    return () => {
      active = false;
    };
  }, [job, open]);

  useEffect(() => {
    if (!job) return;
    setNotifyMessage(job.staffDelayReason || '');
    setNotifyDelayMinutes(job.estimatedDelayMinutes || 15);
    setLocalEvidences(job.evidences || []);
    setRejectingEvidenceId(null);
    setRejectNote('');
  }, [job]);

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
  const evidences = localEvidences;
  const incidents = coordJob.incidents || [];

  const handleReviewEvidence = async (
    evidenceId: string,
    status: 'VERIFIED' | 'REJECTED',
    note?: string
  ) => {
    try {
      setReviewingEvidenceId(evidenceId);
      const res = await bookingService.reviewJobEvidence(job.id, evidenceId, {
        status,
        ...(note ? { reviewNote: note } : {}),
      });
      if (!res.success || !res.data?.evidence) {
        message.error(res.error?.message || 'Không thể cập nhật trạng thái đối soát');
        return;
      }
      const updated = res.data.evidence;
      setLocalEvidences((prev) => prev.map((ev) => (ev.id === evidenceId ? updated : ev)));
      setRejectingEvidenceId(null);
      setRejectNote('');
      message.success(
        status === EvidenceReviewStatus.VERIFIED
          ? 'Đã duyệt bằng chứng ảnh'
          : 'Đã ghi nhận từ chối đối soát nội bộ'
      );
    } finally {
      setReviewingEvidenceId(null);
    }
  };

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

          <div>
            <div className={styles.modalFieldLabel}>Hiện diện &amp; đi cùng xe</div>
            <div className={styles.modalFieldValue}>
              <span>
                Lấy:{' '}
                {job.booking?.pickupPresence === EndpointPresence.REPRESENTATIVE &&
                job.booking?.pickupContact
                  ? `Đại diện (${job.booking.pickupContact.name} - ${job.booking.pickupContact.phone})`
                  : job.booking?.pickupPresence === EndpointPresence.UNATTENDED
                    ? 'Không tiếp xúc'
                    : 'Chính chủ'}{' '}
                · Giao:{' '}
                {(dropoffPresenceOverride ?? job.booking?.dropoffPresence) ===
                  EndpointPresence.REPRESENTATIVE && job.booking?.dropoffContact
                  ? `Đại diện (${job.booking.dropoffContact.name} - ${job.booking.dropoffContact.phone})`
                  : (dropoffPresenceOverride ?? job.booking?.dropoffPresence) ===
                      EndpointPresence.UNATTENDED
                    ? 'Không tiếp xúc'
                    : 'Chính chủ'}
              </span>
              {job.booking?.rideAlong && <Tag color="blue">Khách đi cùng xe</Tag>}
              {job.booking?.id &&
                job.status !== JobStatus.COMPLETED &&
                job.status !== JobStatus.ABANDONED &&
                (dropoffPresenceOverride ?? job.booking.dropoffPresence) !==
                  EndpointPresence.UNATTENDED && (
                  <Button
                    size="small"
                    variant="secondary"
                    onClick={async () => {
                      const res = await bookingService.updateDropoffPresence(job.booking!.id, {
                        dropoffPresence: EndpointPresence.UNATTENDED,
                        dropoffContact: null,
                      });
                      if (res.success) {
                        setDropoffPresenceOverride(EndpointPresence.UNATTENDED);
                        message.success('Đã chuyển đầu giao sang không tiếp xúc.');
                      } else {
                        message.error(res.error?.message || 'Không thể cập nhật đầu giao.');
                      }
                    }}
                  >
                    Chuyển đầu giao sang vắng mặt
                  </Button>
                )}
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

        {job.activeIncident?.status === 'OPEN' && (
          <div className={styles.conflictPanel} role="alert">
            <div className={styles.conflictHeader}>
              <ShieldAlert size={16} aria-hidden="true" />
              <span>Sự cố ngoài hiện trường đang chờ điều phối</span>
            </div>
            <p className={styles.conflictBody}>
              <strong>Lý do:</strong> {job.activeIncident.reason}
              {job.activeIncident.note ? ` — ${job.activeIncident.note}` : ''}
            </p>
          </div>
        )}

        <CoordinatorDisputePanel
          jobId={job.id}
          jobStatus={job.status}
          initialDisputes={job.disputes}
          onFinalized={onClose}
        />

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

      {/* 4. ETA & Xử lý trễ */}
      <div className={styles.modalSection}>
        <div className={styles.modalSectionTitle}>ETA &amp; Giám sát trễ (SLA)</div>
        <div className={styles.modalGrid}>
          <div>
            <div className={styles.modalFieldLabel}>ETA dự kiến</div>
            <div className={styles.modalFieldValue}>
              <Clock size={14} aria-hidden="true" />
              <span>{formatSchedule(job.etaAt)}</span>
            </div>
          </div>

          <div>
            <div className={styles.modalFieldLabel}>Trạng thái SLA</div>
            <div className={styles.modalFieldValue}>
              <span>
                {job.delayStatus === DelayStatus.DELAYED
                  ? 'Trễ giờ hẹn (DELAYED)'
                  : job.delayStatus === DelayStatus.AT_RISK
                    ? 'Sắp trễ (AT_RISK)'
                    : 'Đúng giờ (ON_TIME)'}
              </span>
            </div>
          </div>

          {job.actualArrivalAt && (
            <div>
              <div className={styles.modalFieldLabel}>Thực tế tới điểm giao</div>
              <div className={styles.modalFieldValue}>
                <span>{formatSchedule(job.actualArrivalAt)}</span>
              </div>
            </div>
          )}

          {job.customerDelayReportedAt && (
            <div>
              <div className={styles.modalFieldLabel}>Khách báo chưa thấy xe</div>
              <div className={styles.modalFieldValue}>
                <AlertTriangle size={14} aria-hidden="true" />
                <span>Lúc {formatSchedule(job.customerDelayReportedAt)}</span>
              </div>
            </div>
          )}
        </div>

        {job.staffDelayReason && (
          <div style={{ marginTop: 8 }}>
            <strong>Giải trình của nhân viên:</strong> {job.staffDelayReason}
            {job.estimatedDelayMinutes ? ` (+${job.estimatedDelayMinutes} phút)` : ''}
          </div>
        )}

        {job.coordinatorNotifiedCustomerAt && (
          <div className={styles.modalMutedText} style={{ marginTop: 6 }}>
            Đã phản hồi khách hàng lúc {formatSchedule(job.coordinatorNotifiedCustomerAt)}
          </div>
        )}

        {!job.pickupCheckinAt &&
          (job.status === JobStatus.ASSIGNED || job.status === JobStatus.IN_PROGRESS) && (
            <div style={{ marginTop: 12, display: 'grid', gap: 8 }}>
              <Input
                value={notifyMessage}
                onChange={(e) => setNotifyMessage(e.target.value)}
                placeholder="Lời nhắn thông báo lại cho khách hàng (VD: Kẹt xe tuyến Nguyễn Văn Linh)..."
              />
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <InputNumber
                  min={1}
                  max={480}
                  value={notifyDelayMinutes}
                  onChange={(val) => setNotifyDelayMinutes(typeof val === 'number' ? val : 15)}
                  addonAfter="phút"
                />
                <Button
                  variant="primary"
                  size="small"
                  loading={isNotifyingDelay}
                  onClick={async () => {
                    setIsNotifyingDelay(true);
                    const res = await bookingService.notifyCustomerAboutDelay(job.id, {
                      message: notifyMessage.trim() || undefined,
                      estimatedDelayMinutes: notifyDelayMinutes,
                    });
                    setIsNotifyingDelay(false);
                    if (res.success) {
                      message.success('Đã gửi thông báo cập nhật trễ cho khách hàng.');
                      onClose();
                    } else {
                      message.error(res.error?.message || 'Không thể gửi thông báo cho khách hàng.');
                    }
                  }}
                >
                  Xác nhận &amp; Báo lại khách hàng
                </Button>
              </div>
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
                  {it.weightKg != null ? ` (~${it.weightKg} kg)` : ''}{' '}
                  {it.source === ItemSource.BOOKING ? (
                    <Tag color="blue">Khách khai ({it.declaredQuantity ?? it.quantity})</Tag>
                  ) : (
                    <Tag color="purple">Phát sinh</Tag>
                  )}
                  {it.reconciliationStatus === ItemReconciliationStatus.MISSING && (
                    <Tag color="red">Thiếu</Tag>
                  )}
                  {it.reconciliationStatus === ItemReconciliationStatus.ADJUSTED && (
                    <Tag color="orange">Đã chỉnh SL</Tag>
                  )}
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

      {/* 5b. Điều chỉnh giá & Tranh chấp */}
      <div className={styles.modalSection}>
        <div className={styles.modalSectionTitle}>
          Điều chỉnh giá &amp; Tranh chấp ({adjustments.length})
        </div>
        {settlement && (
          <div className={styles.modalMutedText} style={{ marginBottom: 8 }}>
            Giá khóa gốc: <strong>{settlement.lockedBaseTotalVnd.toLocaleString('vi-VN')} đ</strong> · Đã chốt:{' '}
            <strong>
              {settlement.adjustmentTotalVnd > 0 ? '+' : ''}
              {settlement.adjustmentTotalVnd.toLocaleString('vi-VN')} đ
            </strong>{' '}
            · Tổng cuối: <strong>{settlement.finalTotalVnd.toLocaleString('vi-VN')} đ</strong>
          </div>
        )}
        {adjustments.length === 0 ? (
          <p className={styles.modalMutedText}>Chưa có khoản điều chỉnh giá phát sinh nào.</p>
        ) : (
          <div className={styles.modalListStack}>
            {adjustments.map((adj) => {
              const isFinalized =
                adj.status === PriceAdjustmentStatus.APPROVED ||
                adj.status === PriceAdjustmentStatus.REJECTED;
              const currentAmount = editAmountById[adj.id] ?? adj.amountVnd;
              const tagColor =
                adj.status === PriceAdjustmentStatus.APPROVED
                  ? 'success'
                  : adj.status === PriceAdjustmentStatus.DISPUTED
                    ? 'error'
                    : adj.status === PriceAdjustmentStatus.PENDING_COORDINATOR
                      ? 'processing'
                      : 'default';

              return (
                <div key={adj.id} className={styles.modalItemRow} style={{ flexDirection: 'column', alignItems: 'stretch', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span>
                      <strong>
                        {adj.amountVnd > 0 ? '+' : ''}
                        {adj.amountVnd.toLocaleString('vi-VN')} đ
                      </strong>{' '}
                      · {adj.reason}
                    </span>
                    <Tag color={tagColor}>{adj.status}</Tag>
                  </div>
                  {adj.customerNote && (
                    <div className={styles.modalMutedText}>Ghi chú khách: {adj.customerNote}</div>
                  )}
                  {!isFinalized && (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                      <InputNumber
                        value={currentAmount}
                        onChange={(val) =>
                          setEditAmountById((prev) => ({
                            ...prev,
                            [adj.id]: typeof val === 'number' ? val : adj.amountVnd,
                          }))
                        }
                        addonAfter="đ"
                        size="small"
                      />
                      <Button
                        variant="primary"
                        size="small"
                        loading={resolvingId === adj.id}
                        onClick={async () => {
                          setResolvingId(adj.id);
                          const res = await bookingService.coordinatorResolveAdjustment(
                            job.id,
                            adj.id,
                            { action: 'APPROVE', amountVnd: currentAmount }
                          );
                          setResolvingId(null);
                          if (res.success && res.data) {
                            setAdjustments(res.data.adjustments);
                            setSettlement(res.data.settlement);
                            message.success('Đã duyệt và cập nhật tổng giá đơn.');
                          } else {
                            message.error(res.error?.message || 'Không thể chốt khoản điều chỉnh.');
                          }
                        }}
                      >
                        Duyệt &amp; Chốt
                      </Button>
                      <Button
                        variant="danger"
                        size="small"
                        loading={resolvingId === adj.id}
                        onClick={async () => {
                          setResolvingId(adj.id);
                          const res = await bookingService.coordinatorResolveAdjustment(
                            job.id,
                            adj.id,
                            { action: 'REJECT' }
                          );
                          setResolvingId(null);
                          if (res.success && res.data) {
                            setAdjustments(res.data.adjustments);
                            setSettlement(res.data.settlement);
                            message.success('Đã hủy khoản điều chỉnh.');
                          } else {
                            message.error(res.error?.message || 'Không thể hủy khoản điều chỉnh.');
                          }
                        }}
                      >
                        Từ chối
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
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
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--ds-space-2)' }}>
                    {evidences.map((ev) => {
                      const reviewStatus = ev.reviewStatus ?? EvidenceReviewStatus.PENDING;
                      const linkedItem = ev.itemId
                        ? items.find((item) => item.id === ev.itemId)
                        : undefined;
                      const isRejecting = rejectingEvidenceId === ev.id;
                      const isBusy = reviewingEvidenceId === ev.id;
                      return (
                        <div
                          key={ev.id}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 'var(--ds-space-2)',
                            padding: 'var(--ds-space-2)',
                            borderRadius: 'var(--ds-radius-sm)',
                            border: '1px solid var(--ds-color-border)',
                            background: 'var(--ds-color-surface)',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: 'var(--ds-space-2)',
                            }}
                          >
                            {evidenceUrls[ev.id] ? (
                              <Image
                                src={evidenceUrls[ev.id]}
                                alt={`Bằng chứng ${ev.type}`}
                                width={56}
                                height={56}
                                style={{
                                  objectFit: 'cover',
                                  borderRadius: 'var(--ds-radius-sm)',
                                }}
                              />
                            ) : (
                              <div
                                style={{
                                  width: 56,
                                  height: 56,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: 'var(--ds-font-size-xs)',
                                  borderRadius: 'var(--ds-radius-sm)',
                                  border: '1px solid var(--ds-color-border)',
                                }}
                              >
                                {ev.type}
                              </div>
                            )}
                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div
                                style={{
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  alignItems: 'center',
                                  gap: 6,
                                }}
                              >
                                <Tag>{ev.type}</Tag>
                                <Tag
                                  color={
                                    reviewStatus === EvidenceReviewStatus.VERIFIED
                                      ? 'success'
                                      : reviewStatus === EvidenceReviewStatus.REJECTED
                                        ? 'error'
                                        : 'default'
                                  }
                                >
                                  {reviewStatus === EvidenceReviewStatus.VERIFIED
                                    ? 'Đã duyệt'
                                    : reviewStatus === EvidenceReviewStatus.REJECTED
                                      ? 'Từ chối'
                                      : 'Chờ đối soát'}
                                </Tag>
                              </div>
                              <div className={styles.modalMutedText} style={{ marginTop: 2 }}>
                                {linkedItem ? `${linkedItem.name} · ` : ''}
                                {formatSchedule(ev.capturedAt)}
                              </div>
                              {ev.reviewNote ? (
                                <div
                                  style={{
                                    marginTop: 4,
                                    fontSize: 'var(--ds-font-size-xs)',
                                    color:
                                      reviewStatus === EvidenceReviewStatus.REJECTED
                                        ? 'var(--ds-color-danger, #dc2626)'
                                        : 'var(--ds-color-text-secondary)',
                                  }}
                                >
                                  Ghi chú đối soát: {ev.reviewNote}
                                </div>
                              ) : null}
                            </div>
                            <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                              <Button
                                size="small"
                                variant={
                                  reviewStatus === EvidenceReviewStatus.VERIFIED
                                    ? 'primary'
                                    : 'secondary'
                                }
                                loading={isBusy}
                                disabled={isBusy}
                                icon={<Check size={14} aria-hidden="true" />}
                                onClick={() =>
                                  void handleReviewEvidence(ev.id, EvidenceReviewStatus.VERIFIED)
                                }
                              >
                                Duyệt
                              </Button>
                              <Button
                                size="small"
                                variant="danger"
                                disabled={isBusy}
                                icon={<X size={14} aria-hidden="true" />}
                                onClick={() => {
                                  setRejectingEvidenceId(isRejecting ? null : ev.id);
                                  setRejectNote(ev.reviewNote || '');
                                }}
                              >
                                Từ chối
                              </Button>
                            </div>
                          </div>
                          {isRejecting ? (
                            <div
                              style={{
                                display: 'flex',
                                gap: 'var(--ds-space-2)',
                                alignItems: 'center',
                              }}
                            >
                              <Input
                                size="small"
                                placeholder="Nhập lý do từ chối (bắt buộc để nhân viên chụp bù)..."
                                value={rejectNote}
                                onChange={(e) => setRejectNote(e.target.value)}
                              />
                              <Button
                                size="small"
                                variant="danger"
                                loading={isBusy}
                                disabled={isBusy || !rejectNote.trim()}
                                onClick={() =>
                                  void handleReviewEvidence(
                                    ev.id,
                                    EvidenceReviewStatus.REJECTED,
                                    rejectNote.trim()
                                  )
                                }
                              >
                                Xác nhận
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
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
