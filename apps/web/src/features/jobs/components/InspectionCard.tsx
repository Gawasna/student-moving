import React, { useState } from 'react';
import { Alert } from 'antd';
import { AlertTriangle, Camera, Trash2 } from 'lucide-react';
import {
  EvidenceType,
  InspectionCheckpoint,
  ItemCondition,
  ItemInspectionModel,
  ItemModel,
  LocalEvidenceRecord,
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
  onRequestDelete?: (item: ItemModel) => void;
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
  onRequestDelete,
  staffNameMap,
  disabled = false,
}) => {
  const activeInspection = mode === InspectionCheckpoint.PICKUP ? pickupInspection : deliveryInspection;
  const [note, setNote] = useState(activeInspection?.note ?? '');

  React.useEffect(() => {
    setNote(activeInspection?.note ?? '');
  }, [activeInspection?.note, mode]);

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
            </Text>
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

          {onRequestDelete && mode === InspectionCheckpoint.PICKUP && (
            <Button
              htmlType="button"
              variant="default"
              size="small"
              aria-label={`Xóa ${item.name}`}
              onClick={() => onRequestDelete(item)}
              disabled={disabled}
              icon={<Trash2 size={16} aria-hidden="true" />}
              style={{ minWidth: 44, minHeight: 44 }}
            >
              Xóa
            </Button>
          )}
        </div>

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
          <div className={styles.thumbnailStrip}>
            {evidences.map((ev) => {
              const src = evidenceUrls[ev.id];
              return src ? (
                <img
                  key={ev.id}
                  src={src}
                  alt={`Bằng chứng ${ev.type}`}
                  className={styles.thumbnailItem}
                />
              ) : (
                <div
                  key={ev.id}
                  className={styles.thumbnailItem}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 'var(--font-size-caption)',
                    color: 'var(--color-text-secondary)',
                  }}
                >
                  {ev.type}
                </div>
              );
            })}
          </div>
        )}
      </Stack>
    </Box>
  );
};
