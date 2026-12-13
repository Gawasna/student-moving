import React, { useState } from 'react';
import { Alert, Tag } from 'antd';
import { Check, MessageSquareWarning } from 'lucide-react';
import {
  EconomySettlementSummary,
  PriceAdjustmentModel,
  PriceAdjustmentStatus,
} from '@student-moving/shared';
import { Button, Heading, Input, Stack, Text } from '@/design-system';
import { bookingService } from '@/services/booking.service';
import styles from '../BookingDetailPage.module.css';

const STATUS_META: Record<PriceAdjustmentStatus, { color: string; label: string }> = {
  DRAFT: { color: 'default', label: 'Đang soạn' },
  PENDING_CUSTOMER: { color: 'gold', label: 'Chờ bạn xác nhận' },
  PENDING_COORDINATOR: { color: 'processing', label: 'Đã xác nhận · Chờ điều phối chốt' },
  APPROVED: { color: 'success', label: 'Đã chốt' },
  DISPUTED: { color: 'error', label: 'Đang tranh chấp' },
  REJECTED: { color: 'default', label: 'Đã hủy' },
};

function formatVnd(amount: number): string {
  const prefix = amount > 0 ? '+' : '';
  return `${prefix}${amount.toLocaleString('vi-VN')} đ`;
}

export interface CustomerPriceAdjustmentsCardProps {
  bookingId: string;
  adjustments: PriceAdjustmentModel[];
  settlement?: EconomySettlementSummary | null;
  onUpdated: () => void;
}

export const CustomerPriceAdjustmentsCard: React.FC<CustomerPriceAdjustmentsCardProps> = ({
  bookingId,
  adjustments,
  settlement,
  onUpdated,
}) => {
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (adjustments.length === 0) return null;

  const handleRespond = async (adjId: string, action: 'CONFIRM' | 'DISPUTE') => {
    setErrorMsg(null);
    setSubmittingId(adjId);
    const res = await bookingService.customerRespondAdjustment(bookingId, adjId, {
      action,
      note: noteById[adjId]?.trim() || undefined,
    });
    setSubmittingId(null);
    if (res.success) {
      onUpdated();
    } else {
      setErrorMsg(res.error?.message ?? 'Không thể gửi phản hồi lúc này.');
    }
  };

  return (
    <div className={styles.sectionCard}>
      <Stack gap="sm">
        <Heading level={3} className={styles.cardTitle}>
          Đối chiếu phụ thu / giảm trừ ({adjustments.length})
        </Heading>

        {settlement && (
          <div
            style={{
              padding: '8px 12px',
              borderRadius: 8,
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: 8,
            }}
          >
            <Text variant="caption">
              Giá khóa gốc: <strong>{settlement.lockedBaseTotalVnd.toLocaleString('vi-VN')} đ</strong>
            </Text>
            <Text variant="caption">
              Điều chỉnh đã chốt: <strong>{formatVnd(settlement.adjustmentTotalVnd)}</strong>
            </Text>
            <Text variant="caption">
              Tổng thanh toán: <strong>{settlement.finalTotalVnd.toLocaleString('vi-VN')} đ</strong>
            </Text>
          </div>
        )}

        {errorMsg && <Alert type="error" showIcon message={errorMsg} />}

        {adjustments.map((adj) => {
          const meta = STATUS_META[adj.status] ?? { color: 'default', label: adj.status };
          const canRespond =
            adj.status === PriceAdjustmentStatus.PENDING_CUSTOMER ||
            adj.status === PriceAdjustmentStatus.DRAFT;

          return (
            <div
              key={adj.id}
              style={{
                padding: '10px 12px',
                borderRadius: 8,
                border: '1px solid var(--border-default, #e2e8f0)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <Text weight="semibold">
                  {formatVnd(adj.amountVnd)} · {adj.reason}
                </Text>
                <Tag color={meta.color}>{meta.label}</Tag>
              </div>

              {adj.customerNote && (
                <Text variant="caption">Phản hồi của bạn: {adj.customerNote}</Text>
              )}

              {adj.status === PriceAdjustmentStatus.DISPUTED && (
                <Alert
                  type="warning"
                  showIcon
                  message="Đang tranh chấp — Chờ điều phối viên xử lý"
                  description="Chuyến xe vẫn tiếp tục vận chuyển; điều phối viên sẽ liên hệ chốt lại mức phí trước khi hoàn tất đơn."
                />
              )}

              {canRespond && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <Input
                    value={noteById[adj.id] ?? ''}
                    onChange={(e) =>
                      setNoteById((prev) => ({ ...prev, [adj.id]: e.target.value }))
                    }
                    placeholder="Ghi chú thêm (bắt buộc nếu bạn muốn khiếu nại/trao đổi lại)..."
                  />
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Button
                      htmlType="button"
                      variant="primary"
                      size="small"
                      loading={submittingId === adj.id}
                      onClick={() => handleRespond(adj.id, 'CONFIRM')}
                      icon={<Check size={14} aria-hidden="true" />}
                    >
                      Đồng ý điều chỉnh
                    </Button>
                    <Button
                      htmlType="button"
                      variant="danger"
                      size="small"
                      loading={submittingId === adj.id}
                      onClick={() => handleRespond(adj.id, 'DISPUTE')}
                      icon={<MessageSquareWarning size={14} aria-hidden="true" />}
                    >
                      Không đồng ý (Tranh chấp)
                    </Button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </Stack>
    </div>
  );
};
