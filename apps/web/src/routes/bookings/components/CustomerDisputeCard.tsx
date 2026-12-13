import React, { useState } from 'react';
import { Alert, Input, InputNumber, Modal, Select, Tag, message } from 'antd';
import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import {
  DisputeCategory,
  DisputeStatus,
  ItemModel,
  JobDisputeModel,
  JobStatus,
} from '@student-moving/shared';
import { Button, Heading, Inline, Stack, Text } from '@/design-system';
import { bookingService } from '../../../services/booking.service';
import styles from '../BookingsPage.module.css';

interface CustomerDisputeCardProps {
  jobId: string;
  jobStatus: JobStatus | null;
  items?: ItemModel[];
  disputes?: JobDisputeModel[];
  isOffline?: boolean;
  onUpdated: () => void;
  onUnauthorized: () => void;
}

const DISPUTE_CATEGORY_LABELS: Record<DisputeCategory, string> = {
  [DisputeCategory.DAMAGED_ITEM]: 'Hư hỏng đồ đạc',
  [DisputeCategory.MISSING_ITEM]: 'Thiếu / thất lạc đồ',
  [DisputeCategory.PRICING_DISPUTE]: 'Sai lệch cước phí',
  [DisputeCategory.SERVICE_QUALITY]: 'Chất lượng phục vụ',
  [DisputeCategory.OTHER]: 'Vấn đề khác',
};

const DISPUTE_STATUS_BADGES: Record<DisputeStatus, { color: string; label: string }> = {
  [DisputeStatus.OPEN]: { color: 'orange', label: 'Chờ điều phối viên xử lý' },
  [DisputeStatus.UNDER_REVIEW]: { color: 'processing', label: 'Đang xác minh' },
  [DisputeStatus.RESOLVED_COMPENSATED]: { color: 'green', label: 'Đã duyệt bồi thường' },
  [DisputeStatus.RESOLVED_NO_COMPENSATION]: { color: 'default', label: 'Đã giải quyết (không bồi thường)' },
  [DisputeStatus.REJECTED]: { color: 'red', label: 'Từ chối khiếu nại' },
};

export const CustomerDisputeCard: React.FC<CustomerDisputeCardProps> = ({
  jobId,
  jobStatus,
  items = [],
  disputes = [],
  isOffline = false,
  onUpdated,
  onUnauthorized,
}) => {
  const [confirming, setConfirming] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [category, setCategory] = useState<DisputeCategory>(DisputeCategory.DAMAGED_ITEM);
  const [itemId, setItemId] = useState<string | undefined>(undefined);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [claimedAmount, setClaimedAmount] = useState<number>(0);

  const canRespondCompletion = jobStatus === JobStatus.COMPLETED;
  const isDisputed = jobStatus === JobStatus.DISPUTED;

  if (!canRespondCompletion && !isDisputed && disputes.length === 0) {
    return null;
  }

  const handleConfirmCompletion = async () => {
    setConfirming(true);
    const res = await bookingService.confirmJobCompletion(jobId);
    setConfirming(false);
    if (res.error?.unauthorized) {
      onUnauthorized();
      return;
    }
    if (res.success) {
      message.success('Đã xác nhận nghiệm thu hoàn tất đơn hàng.');
      onUpdated();
    } else {
      message.error(res.error?.message || 'Không thể xác nhận nghiệm thu.');
    }
  };

  const handleSubmitDispute = async () => {
    if (title.trim().length < 3) {
      message.warning('Vui lòng nhập tiêu đề khiếu nại (tối thiểu 3 ký tự).');
      return;
    }
    if (description.trim().length < 5) {
      message.warning('Vui lòng mô tả chi tiết sự cố (tối thiểu 5 ký tự).');
      return;
    }

    setSubmitting(true);
    const res = await bookingService.createJobDispute(jobId, {
      category,
      title: title.trim(),
      description: description.trim(),
      itemId: itemId || null,
      claimedAmount: Math.max(0, Math.round(claimedAmount || 0)),
    });
    setSubmitting(false);

    if (res.error?.unauthorized) {
      onUnauthorized();
      return;
    }
    if (res.success) {
      message.success('Đã gửi khiếu nại nghiệm thu tới điều phối viên.');
      setModalOpen(false);
      setTitle('');
      setDescription('');
      setItemId(undefined);
      setClaimedAmount(0);
      onUpdated();
    } else {
      message.error(res.error?.message || 'Không thể gửi khiếu nại.');
    }
  };

  return (
    <div className={styles.sectionCard}>
      <Stack gap="md">
        <Inline justify="space-between" align="center">
          <Inline gap="xs" align="center">
            <ShieldAlert size={18} aria-hidden="true" />
            <Heading level={3} className={styles.cardTitle}>
              Nghiệm thu &amp; Khiếu nại hậu kiểm
            </Heading>
          </Inline>
        </Inline>

        {canRespondCompletion && (
          <Alert
            type="info"
            showIcon
            message="Chuyến hàng đã bàn giao, đang chờ bạn nghiệm thu"
            description="Nếu đồ đạc đầy đủ và nguyên vẹn, hãy bấm Xác nhận nghiệm thu. Nếu có hư hỏng, thiếu đồ hoặc sai cước phí, hãy gửi Khiếu nại để tạm dừng tự động chốt đơn."
          />
        )}

        {isDisputed && (
          <Alert
            type="warning"
            showIcon
            message="Đơn đang trong trạng thái Khiếu nại"
            description="Hệ thống đã tạm dừng tự động chốt nghiệm thu. Điều phối viên đang xem xét và sẽ phản hồi kết quả bồi thường cho bạn."
          />
        )}

        {canRespondCompletion && (
          <Inline gap="sm" wrap>
            <Button
              variant="primary"
              loading={confirming}
              disabled={isOffline || confirming}
              icon={<CheckCircle2 size={16} aria-hidden="true" />}
              onClick={() => void handleConfirmCompletion()}
            >
              Xác nhận nghiệm thu
            </Button>
            <Button
              variant="danger"
              disabled={isOffline || confirming}
              icon={<AlertTriangle size={16} aria-hidden="true" />}
              onClick={() => setModalOpen(true)}
            >
              Khiếu nại / Từ chối nghiệm thu
            </Button>
          </Inline>
        )}

        {disputes.length > 0 && (
          <Stack gap="sm">
            {disputes.map((d) => {
              const badge = DISPUTE_STATUS_BADGES[d.status] ?? {
                color: 'default',
                label: d.status,
              };
              return (
                <div
                  key={d.id}
                  style={{
                    border: '1px solid var(--ds-color-border, #e5e7eb)',
                    borderRadius: '8px',
                    padding: '12px',
                  }}
                >
                  <Stack gap="xs">
                    <Inline justify="space-between" align="center" wrap>
                      <Text weight="semibold">{d.title}</Text>
                      <Tag color={badge.color}>{badge.label}</Tag>
                    </Inline>
                    <Text variant="secondary">
                      Danh mục: {DISPUTE_CATEGORY_LABELS[d.category] ?? d.category}
                      {d.itemName ? ` • Món đồ: ${d.itemName}` : ''}
                    </Text>
                    <Text>{d.description}</Text>
                    <Inline gap="md" wrap>
                      <Text variant="secondary">
                        Yêu cầu bồi thường:{' '}
                        <strong>{d.claimedAmount.toLocaleString('vi-VN')}đ</strong>
                      </Text>
                      {d.approvedCompensationAmount != null && (
                        <Text variant="secondary">
                          Mức duyệt bồi thường:{' '}
                          <strong>
                            {d.approvedCompensationAmount.toLocaleString('vi-VN')}đ
                          </strong>
                        </Text>
                      )}
                    </Inline>
                    {d.resolutionNote && (
                      <Text variant="secondary">
                        Kết luận điều phối viên: <strong>{d.resolutionNote}</strong>
                      </Text>
                    )}
                  </Stack>
                </div>
              );
            })}
          </Stack>
        )}
      </Stack>

      <Modal
        open={modalOpen}
        title="Gửi khiếu nại nghiệm thu"
        onCancel={() => setModalOpen(false)}
        onOk={() => void handleSubmitDispute()}
        okText="Gửi khiếu nại"
        cancelText="Hủy"
        confirmLoading={submitting}
        destroyOnClose
      >
        <Stack gap="sm">
          <div>
            <Text weight="medium">Loại sự cố / khiếu nại</Text>
            <Select
              style={{ width: '100%', marginTop: 4 }}
              value={category}
              onChange={(val) => setCategory(val)}
              options={Object.entries(DISPUTE_CATEGORY_LABELS).map(([value, label]) => ({
                value,
                label,
              }))}
            />
          </div>

          {items.length > 0 && (
            <div>
              <Text weight="medium">Món đồ liên quan (nếu có)</Text>
              <Select
                allowClear
                placeholder="Chọn món đồ bị hư hỏng / thiếu"
                style={{ width: '100%', marginTop: 4 }}
                value={itemId}
                onChange={(val) => setItemId(val)}
                options={items.map((item) => ({
                  value: item.id,
                  label: `${item.name} (SL: ${item.quantity})`,
                }))}
              />
            </div>
          )}

          <div>
            <Text weight="medium">Tiêu đề ngắn gọn</Text>
            <Input
              style={{ marginTop: 4 }}
              maxLength={160}
              placeholder="Ví dụ: Tủ lạnh bị móp góc khi vận chuyển"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div>
            <Text weight="medium">Mô tả chi tiết tình trạng</Text>
            <Input.TextArea
              style={{ marginTop: 4 }}
              rows={3}
              placeholder="Mô tả vị trí hư hỏng, số lượng đồ thiếu hoặc chênh lệch cước..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div>
            <Text weight="medium">Số tiền đề xuất bồi thường (VNĐ)</Text>
            <InputNumber
              style={{ width: '100%', marginTop: 4 }}
              min={0}
              step={10000}
              value={claimedAmount}
              onChange={(val) => setClaimedAmount(Number(val ?? 0))}
              formatter={(value) => `${value}`.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}
            />
          </div>
        </Stack>
      </Modal>
    </div>
  );
};
