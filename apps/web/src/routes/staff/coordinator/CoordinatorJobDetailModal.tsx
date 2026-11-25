import React, { useEffect, useState } from 'react';
import { Modal, Button, Tag } from 'antd';
import {
  EnvironmentOutlined,
  UserOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import { JobModel, JobStatus } from '@student-moving/shared';
import { StatusBadge } from '@/design-system';
import { authService } from '@/services/auth.service';
import { mediaStorageService } from '@/services/media-storage.service';
import styles from './CoordinatorWorkspace.module.css';

export interface CoordinatorJobDetailModalProps {
  job: JobModel | null;
  open: boolean;
  onClose: () => void;
}

export const CoordinatorJobDetailModal: React.FC<CoordinatorJobDetailModalProps> = ({
  job,
  open,
  onClose,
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

  const pickupAddress = job.booking?.pickupAddress || 'Chưa cập nhật';
  const dropoffAddress = job.booking?.dropoffAddress || 'Chưa cập nhật';
  const customerName = job.booking?.customer?.displayName || 'Khách hàng';
  const customerPhone = job.booking?.customer?.phone || 'Chưa có SĐT';
  const staffName = job.assignedStaff?.displayName || 'Chưa phân công nhân sự';
  const staffPhone = job.assignedStaff?.phone || '';
  const items = job.items || [];
  const evidences = job.evidences || [];

  const formatSchedule = (isoString?: string | null) => {
    if (!isoString) return 'Chưa xác định';
    try {
      const d = new Date(isoString);
      return `${d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })} ngày ${d.toLocaleDateString('vi-VN')}`;
    } catch {
      return isoString;
    }
  };

  return (
    <Modal
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span>Hồ Sơ Công Việc #{job.id.slice(0, 8)}</span>
          <StatusBadge status={job.status} />
        </div>
      }
      open={open}
      onCancel={onClose}
      footer={[
        <Button key="close" type="primary" onClick={onClose}>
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
              <EnvironmentOutlined style={{ color: '#1890ff', marginRight: 6 }} />
              {pickupAddress}
            </div>
          </div>

          <div>
            <div className={styles.modalFieldLabel}>Điểm giao đồ</div>
            <div className={styles.modalFieldValue}>
              <EnvironmentOutlined style={{ color: '#52c41a', marginRight: 6 }} />
              {dropoffAddress}
            </div>
          </div>

          <div>
            <div className={styles.modalFieldLabel}>Thời gian hẹn</div>
            <div className={styles.modalFieldValue}>
              <ClockCircleOutlined style={{ marginRight: 6 }} />
              {formatSchedule(job.scheduledAt || job.booking?.preferredTime)}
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
              <UserOutlined style={{ marginRight: 6 }} />
              {customerName} ·{' '}
              <a href={`tel:${customerPhone}`} style={{ color: '#1890ff' }}>
                {customerPhone}
              </a>
            </div>
          </div>

          <div>
            <div className={styles.modalFieldLabel}>Nhân viên hiện trường</div>
            <div className={styles.modalFieldValue}>
              {job.assignedStaffId ? (
                <>
                  <Tag color="blue">{staffName}</Tag>
                  {staffPhone && (
                    <a href={`tel:${staffPhone}`} style={{ fontSize: 12, color: '#1890ff' }}>
                      {staffPhone}
                    </a>
                  )}
                </>
              ) : (
                <Tag color="warning">Chưa phân công</Tag>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 3. Kiểm kê đồ đạc */}
      <div className={styles.modalSection}>
        <div className={styles.modalSectionTitle}>
          Danh mục kiểm kê hiện trường ({items.length} món)
        </div>
        {items.length === 0 ? (
          <p style={{ color: 'var(--color-text-secondary)', fontSize: 13, margin: 0 }}>
            Nhân viên chưa thực hiện kiểm kê hoặc chưa có món đồ nào được ghi nhận.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {items.map((it) => (
              <div
                key={it.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '6px 12px',
                  background: 'var(--color-bg-subtle, #f0f2f5)',
                  borderRadius: 4,
                  fontSize: 13,
                }}
              >
                <span>
                  <strong>{it.quantity}x</strong> {it.name}
                </span>
                <span style={{ color: 'var(--color-text-secondary)', fontSize: 12 }}>
                  {it.inspections && it.inspections.length > 0 ? (
                    <Tag color="success" style={{ margin: 0 }}>
                      Đã kiểm tra
                    </Tag>
                  ) : (
                    <Tag color="default" style={{ margin: 0 }}>
                      Mới ghi nhận
                    </Tag>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Hồ sơ nghiệm thu & Bằng chứng ảnh */}
      <div className={styles.modalSection}>
        <div className={styles.modalSectionTitle}>Hồ sơ nghiệm thu & Bằng chứng</div>
        <div className={styles.modalGrid}>
          <div>
            <div className={styles.modalFieldLabel}>Ảnh hiện trường lưu trữ</div>
            <div className={styles.modalFieldValue}>
              {evidences.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <Tag color="cyan">{evidences.length} ảnh đã đồng bộ</Tag>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {evidences.map((ev) =>
                      evidenceUrls[ev.id] ? (
                        <img
                          key={ev.id}
                          src={evidenceUrls[ev.id]}
                          alt={`Bằng chứng ${ev.type}`}
                          style={{ width: 64, height: 64, objectFit: 'cover', borderRadius: 4 }}
                        />
                      ) : null
                    )}
                  </div>
                </div>
              ) : (
                <span style={{ color: 'var(--color-text-secondary)' }}>Chưa có ảnh</span>
              )}
            </div>
          </div>

          <div>
            <div className={styles.modalFieldLabel}>Biên bản bàn giao điện tử</div>
            <div className={styles.modalFieldValue}>
              {job.status === JobStatus.COMPLETED && job.completionReceipt ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <span style={{ color: '#52c41a', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <CheckCircleOutlined /> Đã ký nhận điện tử
                  </span>
                  <span style={{ fontSize: 12 }}>
                    Nhân viên bàn giao: <strong>{job.completionReceipt.confirmedByName}</strong>
                  </span>
                  {job.completionReceipt.signature && (
                    <span style={{ fontSize: 12 }}>
                      Người nhận ký: <strong>{job.completionReceipt.signature.signerName}</strong> (
                      {new Date(job.completionReceipt.signature.signedAt).toLocaleString('vi-VN')})
                    </span>
                  )}
                </div>
              ) : job.status === JobStatus.COMPLETED ? (
                <span style={{ color: '#52c41a', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <CheckCircleOutlined /> Đã ký nhận điện tử
                </span>
              ) : (
                <span style={{ color: 'var(--color-text-secondary)' }}>
                  Đang trong tiến trình vận chuyển
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
