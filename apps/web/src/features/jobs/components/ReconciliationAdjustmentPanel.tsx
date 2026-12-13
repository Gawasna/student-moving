import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Select, Tag } from 'antd';
import { Calculator, CheckCircle2, Plus, Send, UserCheck } from 'lucide-react';
import {
  EconomyCostCategory,
  EconomySettlementSummary,
  PriceAdjustmentModel,
  PriceAdjustmentStatus,
  SuggestedBulkyAdjustment,
} from '@student-moving/shared';
import { Box, Button, Input, Stack, Text } from '@/design-system';
import { bookingService } from '@/services/booking.service';

const CATEGORY_OPTIONS: Array<{ value: EconomyCostCategory; label: string }> = [
  { value: 'BULKY_ITEM', label: 'Đồ cồng kềnh' },
  { value: 'LABOR', label: 'Nhân công bốc xếp' },
  { value: 'FRICTION', label: 'Địa hình (lầu / hẻm)' },
  { value: 'TRANSPORT', label: 'Vận chuyển' },
  { value: 'OTHER', label: 'Phát sinh khác' },
];

const STATUS_TAG: Record<PriceAdjustmentStatus, { color: string; label: string }> = {
  DRAFT: { color: 'default', label: 'Nháp' },
  PENDING_CUSTOMER: { color: 'gold', label: 'Chờ khách xác nhận' },
  PENDING_COORDINATOR: { color: 'processing', label: 'Chờ điều phối duyệt' },
  APPROVED: { color: 'success', label: 'Đã chốt' },
  DISPUTED: { color: 'error', label: 'Đang tranh chấp' },
  REJECTED: { color: 'default', label: 'Đã hủy' },
};

function formatVnd(amount: number): string {
  const prefix = amount > 0 ? '+' : '';
  return `${prefix}${amount.toLocaleString('vi-VN')} đ`;
}

export interface ReconciliationAdjustmentPanelProps {
  jobId: string;
  isOnline: boolean;
}

export const ReconciliationAdjustmentPanel: React.FC<ReconciliationAdjustmentPanelProps> = ({
  jobId,
  isOnline,
}) => {
  const [adjustments, setAdjustments] = useState<PriceAdjustmentModel[]>([]);
  const [settlement, setSettlement] = useState<EconomySettlementSummary | null>(null);
  const [suggestions, setSuggestions] = useState<SuggestedBulkyAdjustment[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [category, setCategory] = useState<EconomyCostCategory>('BULKY_ITEM');
  const [amountInput, setAmountInput] = useState('');
  const [reasonInput, setReasonInput] = useState('');
  const [targetStatus, setTargetStatus] = useState<PriceAdjustmentStatus>(
    PriceAdjustmentStatus.PENDING_CUSTOMER
  );
  const [signerNameByAdj, setSignerNameByAdj] = useState<Record<string, string>>({});

  const loadAdjustments = useCallback(async () => {
    if (!isOnline) return;
    setLoading(true);
    const res = await bookingService.getJobAdjustments(jobId);
    setLoading(false);
    if (res.success && res.data) {
      setAdjustments(res.data.adjustments);
      setSettlement(res.data.settlement);
      setErrorMsg(null);
    }
  }, [jobId, isOnline]);

  useEffect(() => {
    void loadAdjustments();
  }, [loadAdjustments]);

  const handleSuggest = async () => {
    setErrorMsg(null);
    setLoading(true);
    const res = await bookingService.suggestJobAdjustments(jobId);
    setLoading(false);
    if (res.success && res.data) {
      setSuggestions(res.data);
    } else {
      setErrorMsg(res.error?.message ?? 'Không thể tính gợi ý chênh lệch.');
    }
  };

  const handleApplySuggestion = async (s: SuggestedBulkyAdjustment) => {
    setErrorMsg(null);
    const res = await bookingService.createJobAdjustment(jobId, {
      category: 'BULKY_ITEM',
      amountVnd: s.amountVnd,
      reason: s.reason,
      sourceItemId: s.sourceItemId ?? null,
      isAutoSuggested: true,
      targetStatus,
    });
    if (res.success && res.data) {
      setAdjustments(res.data.adjustments);
      setSettlement(res.data.settlement);
      setSuggestions((prev) => prev.filter((item) => item.bulkyItemType !== s.bulkyItemType));
    } else {
      setErrorMsg(res.error?.message ?? 'Không thể tạo đề xuất điều chỉnh.');
    }
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountVnd = Math.round(Number(amountInput));
    if (!Number.isFinite(amountVnd) || amountVnd === 0) {
      setErrorMsg('Số tiền điều chỉnh phải khác 0 (dương = phụ thu, âm = giảm trừ).');
      return;
    }
    if (reasonInput.trim().length < 3) {
      setErrorMsg('Lý do phải có ít nhất 3 ký tự.');
      return;
    }
    setErrorMsg(null);
    const res = await bookingService.createJobAdjustment(jobId, {
      category,
      amountVnd,
      reason: reasonInput.trim(),
      isAutoSuggested: false,
      targetStatus,
    });
    if (res.success && res.data) {
      setAdjustments(res.data.adjustments);
      setSettlement(res.data.settlement);
      setAmountInput('');
      setReasonInput('');
    } else {
      setErrorMsg(res.error?.message ?? 'Không thể thêm khoản điều chỉnh.');
    }
  };

  const handleStaffDeviceConfirm = async (adjId: string) => {
    setErrorMsg(null);
    const signerName = signerNameByAdj[adjId]?.trim();
    const res = await bookingService.staffConfirmAdjustmentOnDevice(jobId, adjId, {
      signerName: signerName || undefined,
    });
    if (res.success && res.data) {
      setAdjustments(res.data.adjustments);
      setSettlement(res.data.settlement);
    } else {
      setErrorMsg(res.error?.message ?? 'Không thể ghi nhận xác nhận tại chỗ.');
    }
  };

  const handleSendToCustomer = async (adjId: string) => {
    setErrorMsg(null);
    const res = await bookingService.updateJobAdjustment(jobId, adjId, {
      status: PriceAdjustmentStatus.PENDING_CUSTOMER,
    });
    if (res.success && res.data) {
      setAdjustments(res.data.adjustments);
      setSettlement(res.data.settlement);
    } else {
      setErrorMsg(res.error?.message ?? 'Không thể gửi yêu cầu cho khách.');
    }
  };

  const hasDisputed = adjustments.some((a) => a.status === PriceAdjustmentStatus.DISPUTED);

  return (
    <Box
      padding="md"
      style={{
        borderRadius: 12,
        border: '1px solid var(--border-default, #e2e8f0)',
        background: 'var(--bg-surface, #ffffff)',
      }}
    >
      <Stack gap="sm">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div>
            <Text variant="body" weight="semibold">
              Đối chiếu & Phụ thu / Giảm trừ khi ra xe
            </Text>
            <Text variant="caption" style={{ display: 'block' }}>
              Đồng bộ checklist xong (khi ra xe có mạng), gợi ý chênh lệch hoặc thêm khoản phát sinh để Khách / Điều phối viên xác nhận.
            </Text>
          </div>
          <Button
            htmlType="button"
            variant="default"
            size="small"
            onClick={handleSuggest}
            disabled={!isOnline || loading}
            icon={<Calculator size={15} aria-hidden="true" />}
          >
            Tính gợi ý chênh lệch
          </Button>
        </div>

        {!isOnline && (
          <Alert
            type="warning"
            showIcon
            message="Đang ngoại tuyến"
            description="Ra xe có mạng để đồng bộ checklist và gửi đề xuất điều chỉnh giá."
          />
        )}

        {hasDisputed && (
          <Alert
            type="warning"
            showIcon
            message="Có khoản đang tranh chấp (DISPUTED)"
            description="Xe vẫn có thể xuất phát (IN_TRANSIT). Điều phối viên sẽ xử lý tranh chấp trước khi hoàn tất đơn."
          />
        )}

        {errorMsg && <Alert type="error" showIcon message={errorMsg} />}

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
              Đã duyệt: <strong>{formatVnd(settlement.adjustmentTotalVnd)}</strong>
            </Text>
            <Text variant="caption">
              Tổng sau chốt: <strong>{settlement.finalTotalVnd.toLocaleString('vi-VN')} đ</strong>
            </Text>
          </div>
        )}

        {suggestions.length > 0 && (
          <Stack gap="xs">
            <Text variant="caption" weight="semibold">
              Gợi ý tự động từ chênh lệch đồ cồng kềnh:
            </Text>
            {suggestions.map((s) => (
              <div
                key={s.bulkyItemType}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 8,
                  padding: '8px 10px',
                  borderRadius: 8,
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                }}
              >
                <div>
                  <Text variant="caption" weight="semibold">
                    {s.label}: {formatVnd(s.amountVnd)}
                  </Text>
                  <Text variant="caption" style={{ display: 'block' }}>
                    {s.reason}
                  </Text>
                </div>
                <Button
                  htmlType="button"
                  variant="primary"
                  size="small"
                  onClick={() => handleApplySuggestion(s)}
                  disabled={!isOnline}
                >
                  Áp dụng
                </Button>
              </div>
            ))}
          </Stack>
        )}

        <form onSubmit={handleCreateManual} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Text variant="caption" weight="semibold">
            Thêm khoản điều chỉnh thủ công (dương = phụ thu, âm = giảm trừ):
          </Text>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <Select
              value={category}
              onChange={(val) => setCategory(val)}
              options={CATEGORY_OPTIONS}
              style={{ minWidth: 160 }}
            />
            <Input
              type="number"
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="Số tiền (VND, vd 100000 hoặc -50000)"
              style={{ flex: 1, minWidth: 180 }}
            />
            <Select
              value={targetStatus}
              onChange={(val) => setTargetStatus(val)}
              options={[
                { value: PriceAdjustmentStatus.PENDING_CUSTOMER, label: 'Gửi khách xác nhận' },
                { value: PriceAdjustmentStatus.PENDING_COORDINATOR, label: 'Báo điều phối viên' },
              ]}
              style={{ minWidth: 170 }}
            />
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <Input
              value={reasonInput}
              onChange={(e) => setReasonInput(e.target.value)}
              placeholder="Lý do phát sinh / giảm trừ..."
              style={{ flex: 1 }}
            />
            <Button
              htmlType="submit"
              variant="primary"
              size="small"
              disabled={!isOnline}
              icon={<Plus size={14} aria-hidden="true" />}
            >
              Thêm
            </Button>
          </div>
        </form>

        {adjustments.length > 0 && (
          <Stack gap="xs">
            <Text variant="caption" weight="semibold">
              Danh sách điều chỉnh ({adjustments.length}):
            </Text>
            {adjustments.map((adj) => {
              const badge = STATUS_TAG[adj.status] ?? { color: 'default', label: adj.status };
              const canConfirmOnDevice =
                adj.status === PriceAdjustmentStatus.DRAFT ||
                adj.status === PriceAdjustmentStatus.PENDING_CUSTOMER ||
                adj.status === PriceAdjustmentStatus.DISPUTED;
              return (
                <div
                  key={adj.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: 8,
                    border: '1px solid var(--border-default, #e2e8f0)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Text variant="body" weight="semibold">
                      {formatVnd(adj.amountVnd)} · {adj.reason}
                    </Text>
                    <Tag color={badge.color}>{badge.label}</Tag>
                  </div>
                  {adj.customerNote && (
                    <Text variant="caption">Ghi chú khách: {adj.customerNote}</Text>
                  )}
                  {canConfirmOnDevice && isOnline && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                      <Input
                        value={signerNameByAdj[adj.id] ?? ''}
                        onChange={(e) =>
                          setSignerNameByAdj((prev) => ({ ...prev, [adj.id]: e.target.value }))
                        }
                        placeholder="Tên khách ký xác nhận tại chỗ (tùy chọn)"
                        style={{ flex: 1, minWidth: 180 }}
                      />
                      <Button
                        htmlType="button"
                        variant="primary"
                        size="small"
                        onClick={() => handleStaffDeviceConfirm(adj.id)}
                        icon={<UserCheck size={14} aria-hidden="true" />}
                      >
                        Khách xác nhận tại chỗ
                      </Button>
                      {adj.status !== PriceAdjustmentStatus.PENDING_CUSTOMER && (
                        <Button
                          htmlType="button"
                          variant="default"
                          size="small"
                          onClick={() => handleSendToCustomer(adj.id)}
                          icon={<Send size={14} aria-hidden="true" />}
                        >
                          Gửi app Khách
                        </Button>
                      )}
                    </div>
                  )}
                  {adj.status === PriceAdjustmentStatus.APPROVED && (
                    <Text variant="caption" style={{ color: '#15803d', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <CheckCircle2 size={14} aria-hidden="true" /> Đã được điều phối viên chốt vào tổng đơn.
                    </Text>
                  )}
                </div>
              );
            })}
          </Stack>
        )}
      </Stack>
    </Box>
  );
};
