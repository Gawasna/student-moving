import React, { useState } from 'react';
import { Alert, Tag } from 'antd';
import { AlertTriangle, Camera, Check, Pencil, Trash2, WifiOff, X } from 'lucide-react';
import {
  EvidenceReviewStatus,
  EvidenceType,
  InspectionCheckpoint,
  ItemCondition,
  ItemInspectionModel,
  ItemModel,
  ItemReconciliationStatus,
  ItemSource,
  LocalEvidenceRecord,
  SyncStatus,
  isConditionDegraded,
} from '@student-moving/shared';
import { Box, Button, Input, Stack, Text } from '@/design-system';
import { DamageBadge } from './DamageBadge';
import styles from '../FieldExecutionPage.module.css';

export interface InspectionCardProps {
  item: ItemModel;
  mode: InspectionCheckpoint;
  pickupInspection?: ItemInspectionModel;
  deliveryInspection?: ItemInspectionModel;
  evidences: LocalEvidenceRecord[];
  evidenceUrls: Record<string, string>;
  onSelectCondition: (
    itemId: string,
    checkpoint: InspectionCheckpoint,
    condition: ItemCondition,
    note?: string
  ) => void;
  onCapturePhoto: (itemId: string, suggestedType: EvidenceType) => void;
  onDeleteLocalEvidence?: (evidenceId: string) => void;
  onRequestDelete?: (item: ItemModel) => void;
  onUpdateItem?: (
    itemId: string,
    updates: { quantity?: number; weightKg?: number | null }
  ) => void;
  staffNameMap?: Record<string, string>;
  disabled?: boolean;
}

const CONDITION_BUTTONS: Array<{ value: ItemCondition; label: string }> = [
  { value: ItemCondition.GOOD, label: 'Tốt' },
  { value: ItemCondition.MINOR_DAMAGE, label: 'Trầy xước' },
  { value: ItemCondition.DAMAGED, label: 'Hư hại' },
  { value: ItemCondition.UNKNOWN, label: 'Chưa rõ' },
];

export const InspectionCard: React.FC<InspectionCardProps> = ({
  item,
  mode,
  pickupInspection,
  deliveryInspection,
  evidences,
  evidenceUrls,
  onSelectCondition,
  onCapturePhoto,
  onDeleteLocalEvidence,
  onRequestDelete,
  onUpdateItem,
  staffNameMap,
  disabled = false,
}) => {
  const activeInspection = mode === InspectionCheckpoint.PICKUP ? pickupInspection : deliveryInspection;
  const [note, setNote] = useState(activeInspection?.note ?? '');
  const [isEditing, setIsEditing] = useState(false);
  const [editQty, setEditQty] = useState(String(item.quantity));
  const [editWeight, setEditWeight] = useState(
    item.weightKg !== null && item.weightKg !== undefined ? String(item.weightKg) : ''
  );

  React.useEffect(() => {
    setNote(activeInspection?.note ?? '');
  }, [activeInspection?.note, mode]);

  React.useEffect(() => {
    setEditQty(String(item.quantity));
    setEditWeight(item.weightKg !== null && item.weightKg !== undefined ? String(item.weightKg) : '');
  }, [item.quantity, item.weightKg]);

  const isBookingItem = item.source === ItemSource.BOOKING;
  const isMissing = item.reconciliationStatus === ItemReconciliationStatus.MISSING;

  const handleSaveEdit = () => {
    if (!onUpdateItem) return;
    const parsedQty = Math.floor(Number(editQty));
    const minQty = isBookingItem ? 0 : 1;
    if (!Number.isFinite(parsedQty) || parsedQty < minQty) return;

    const trimmedWeight = editWeight.trim();
    const parsedWeight = trimmedWeight === '' ? null : Number(trimmedWeight);
    if (parsedWeight !== null && (!Number.isFinite(parsedWeight) || parsedWeight < 0)) return;

    onUpdateItem(item.id, { quantity: parsedQty, weightKg: parsedWeight });
    setIsEditing(false);
  };

  const degraded =
    mode === InspectionCheckpoint.DELIVERY &&
    isConditionDegraded(pickupInspection?.condition, deliveryInspection?.condition);

  return (
    <Box
      padding="md"
      className={`${styles.inspectionCard} ${degraded ? styles.inspectionCardDegraded : ''}`}
    >
      <Stack gap="sm">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-2)' }}>
          <div>
            <Text variant="body" weight="semibold">
              {item.quantity}x {item.name}
              {item.weightKg != null ? ` (~${item.weightKg} kg)` : ''}
            </Text>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 4 }}>
              {isBookingItem ? (
                <Tag color="blue">Khách khai: {item.declaredQuantity ?? item.quantity}</Tag>
              ) : (
                <Tag color="purple">Phát sinh</Tag>
              )}
              {isMissing && <Tag color="red">Thiếu / Không có</Tag>}
              {item.reconciliationStatus === ItemReconciliationStatus.ADJUSTED && (
                <Tag color="orange">Đã chỉnh SL</Tag>
              )}
            </div>
            {staffNameMap && (item.createdByStaffId || activeInspection?.inspectedByStaffId) && (
              <Text variant="caption" style={{ display: 'block', marginTop: 2 }}>
                {item.createdByStaffId && staffNameMap[item.createdByStaffId]
                  ? `Tạo: ${staffNameMap[item.createdByStaffId]}`
                  : ''}
                {item.createdByStaffId &&
                staffNameMap[item.createdByStaffId] &&
                activeInspection?.inspectedByStaffId &&
                staffNameMap[activeInspection.inspectedByStaffId]
                  ? ' · '
                  : ''}
                {activeInspection?.inspectedByStaffId &&
                staffNameMap[activeInspection.inspectedByStaffId]
                  ? `Kiểm định: ${staffNameMap[activeInspection.inspectedByStaffId]}`
                  : ''}
              </Text>
            )}
            <div style={{ marginTop: 4 }}>
              <DamageBadge
                condition={activeInspection?.condition ?? ItemCondition.UNKNOWN}
                degraded={degraded}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            {onUpdateItem && mode === InspectionCheckpoint.PICKUP && (
              <Button
                htmlType="button"
                variant="default"
                size="small"
                aria-label={`Sửa ${item.name}`}
                onClick={() => setIsEditing((prev) => !prev)}
                disabled={disabled}
                icon={<Pencil size={15} aria-hidden="true" />}
                style={{ minWidth: 44, minHeight: 44 }}
              >
                Sửa
              </Button>
            )}
            {onRequestDelete && mode === InspectionCheckpoint.PICKUP && (!isBookingItem || !isMissing) && (
              <Button
                htmlType="button"
                variant="default"
                size="small"
                aria-label={isBookingItem ? `Báo thiếu ${item.name}` : `Xóa ${item.name}`}
                onClick={() => onRequestDelete(item)}
                disabled={disabled}
                icon={<Trash2 size={16} aria-hidden="true" />}
                style={{ minWidth: 44, minHeight: 44 }}
              >
                {isBookingItem ? 'Báo thiếu' : 'Xóa'}
              </Button>
            )}
          </div>
        </div>

        {isEditing && mode === InspectionCheckpoint.PICKUP && (
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              alignItems: 'center',
              padding: '8px 10px',
              borderRadius: 8,
              background: 'var(--bg-subtle, #f8fafc)',
              border: '1px solid var(--border-default, #e2e8f0)',
            }}
          >
            <Input
              type="number"
              min={isBookingItem ? 0 : 1}
              value={editQty}
              onChange={(e) => setEditQty(e.target.value)}
              placeholder="Số lượng"
              style={{ width: 92 }}
              aria-label="Số lượng thực tế"
            />
            <Input
              type="number"
              min={0}
              step="0.5"
              value={editWeight}
              onChange={(e) => setEditWeight(e.target.value)}
              placeholder="Cân nặng (kg)"
              style={{ width: 120 }}
              aria-label="Cân nặng ước tính (kg)"
            />
            <Button
              htmlType="button"
              variant="primary"
              size="small"
              onClick={handleSaveEdit}
              icon={<Check size={14} aria-hidden="true" />}
            >
              Lưu
            </Button>
            <Button
              htmlType="button"
              variant="default"
              size="small"
              onClick={() => setIsEditing(false)}
              icon={<X size={14} aria-hidden="true" />}
            >
              Hủy
            </Button>
          </div>
        )}

        {mode === InspectionCheckpoint.DELIVERY && (
          <div className={styles.parallelComparison}>
            <div>
              <Text variant="caption" weight="medium">
                Lúc lấy đồ (Pickup):
              </Text>
              <div style={{ marginTop: 4 }}>
                <DamageBadge condition={pickupInspection?.condition ?? ItemCondition.UNKNOWN} />
              </div>
            </div>
            <div>
              <Text variant="caption" weight="medium">
                Lúc bàn giao (Delivery):
              </Text>
              <div style={{ marginTop: 4 }}>
                <DamageBadge
                  condition={deliveryInspection?.condition ?? ItemCondition.UNKNOWN}
                  degraded={degraded}
                />
              </div>
            </div>
          </div>
        )}

        {degraded && (
          <Alert
            type="error"
            showIcon
            icon={<AlertTriangle size={16} aria-hidden="true" />}
            message="Cảnh báo suy giảm tình trạng tài sản!"
            description="Tình trạng lúc bàn giao xấu hơn lúc nhận đồ. Vui lòng chụp ảnh hư hại để làm bằng chứng đối chiếu."
            action={
              <Button
                htmlType="button"
                variant="danger"
                size="small"
                onClick={() => onCapturePhoto(item.id, EvidenceType.DAMAGE)}
                disabled={disabled}
                icon={<Camera size={14} aria-hidden="true" />}
                style={{ minHeight: 44 }}
              >
                Chụp ảnh hư hại ngay
              </Button>
            }
          />
        )}

        <div className={styles.conditionGrid} role="group" aria-label={`Đánh giá tình trạng ${item.name}`}>
          {CONDITION_BUTTONS.map((btn) => {
            const isActive = activeInspection?.condition === btn.value;
            return (
              <Button
                key={btn.value}
                htmlType="button"
                variant={isActive ? 'primary' : 'default'}
                size="small"
                className={styles.conditionButton}
                disabled={disabled}
                onClick={() => onSelectCondition(item.id, mode, btn.value, note)}
              >
                {btn.label}
              </Button>
            );
          })}
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center', flexWrap: 'wrap' }}>
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onBlur={() => {
              if (activeInspection && note !== (activeInspection.note ?? '')) {
                onSelectCondition(item.id, mode, activeInspection.condition, note);
              }
            }}
            placeholder="Ghi chú tình trạng (tùy chọn)..."
            disabled={disabled}
            style={{ flex: '1 1 180px', minHeight: 44 }}
          />
          <Button
            htmlType="button"
            variant="default"
            onClick={() =>
              onCapturePhoto(
                item.id,
                mode === InspectionCheckpoint.PICKUP ? EvidenceType.PICKUP : EvidenceType.DELIVERY
              )
            }
            disabled={disabled}
            icon={<Camera size={18} aria-hidden="true" />}
            style={{ minHeight: 48 }}
          >
            Chụp ảnh
          </Button>
        </div>

        {evidences.length > 0 && (
          <>
            <div className={styles.thumbnailStrip}>
              {evidences.map((ev) => {
                const src = evidenceUrls[ev.id];
                const isRejected = ev.reviewStatus === EvidenceReviewStatus.REJECTED;
                const isVerified = ev.reviewStatus === EvidenceReviewStatus.VERIFIED;
                const canDeleteLocal =
                  !disabled &&
                  Boolean(onDeleteLocalEvidence) &&
                  !ev.isUploaded &&
                  ev.localSyncStatus !== SyncStatus.SYNCED;
                return (
                  <div
                    key={ev.id}
                    style={{
                      position: 'relative',
                      display: 'inline-block',
                      borderRadius: 'var(--ds-radius-sm)',
                      outline: isRejected ? '2px solid var(--ds-color-danger, #dc2626)' : undefined,
                    }}
                  >
                    {canDeleteLocal && (
                      <button
                        type="button"
                        aria-label="Xóa ảnh chụp nhầm"
                        title="Xóa ảnh chưa đồng bộ"
                        onClick={() => onDeleteLocalEvidence?.(ev.id)}
                        style={{
                          position: 'absolute',
                          top: 2,
                          right: 2,
                          zIndex: 2,
                          width: 20,
                          height: 20,
                          borderRadius: '50%',
                          border: 'none',
                          background: 'rgba(15, 23, 42, 0.78)',
                          color: '#ffffff',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        <X size={12} aria-hidden="true" />
                      </button>
                    )}
                    {src ? (
                      <img
                        src={src}
                        alt={`Bằng chứng ${ev.type}`}
                        className={styles.thumbnailItem}
                      />
                    ) : (
                      <div
                        className={styles.thumbnailItem}
                        title={
                          ev.storageKey && !ev.localFileKey
                            ? 'Ảnh từ thiết bị khác — cần mạng để tải'
                            : ev.type
                        }
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 2,
                          padding: 4,
                          textAlign: 'center',
                          fontSize: '10px',
                          lineHeight: 1.2,
                          color: 'var(--color-text-secondary)',
                          background: 'var(--ds-color-surface-subtle, #f3f4f6)',
                        }}
                      >
                        {ev.storageKey && !ev.localFileKey ? (
                          <>
                            <WifiOff size={14} aria-hidden="true" />
                            <span>Cần mạng</span>
                          </>
                        ) : (
                          ev.type
                        )}
                      </div>
                    )}
                    {(isRejected || isVerified) && (
                      <Tag
                        color={isRejected ? 'error' : 'success'}
                        style={{
                          position: 'absolute',
                          bottom: 2,
                          left: 2,
                          margin: 0,
                          fontSize: 10,
                          lineHeight: '14px',
                          padding: '0 4px',
                        }}
                      >
                        {isRejected ? 'Chụp lại' : 'Đã duyệt'}
                      </Tag>
                    )}
                  </div>
                );
              })}
            </div>
            {evidences
              .filter((ev) => ev.reviewStatus === EvidenceReviewStatus.REJECTED)
              .map((ev) => (
                <Alert
                  key={`rejected-${ev.id}`}
                  type="error"
                  showIcon
                  message="Ảnh đối soát bị từ chối — cần chụp bổ sung"
                  description={ev.reviewNote || 'Điều phối viên yêu cầu chụp lại ảnh rõ hơn.'}
                />
              ))}
          </>
        )}
      </Stack>
    </Box>
  );
};
