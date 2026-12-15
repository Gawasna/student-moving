import React, { useRef, useState } from 'react';
import { Modal, Select } from 'antd';
import { Camera, Check, MapPin, RotateCcw } from 'lucide-react';
import { EvidenceType } from '@student-moving/shared';
import { Button, FormField, Stack, Text } from '@/design-system';

export interface CameraPreviewDialogProps {
  open: boolean;
  imageDataUrl: string | null;
  defaultType: EvidenceType;
  itemName?: string;
  coordinates?: { latitude: number; longitude: number } | null;
  onRetake: () => void;
  onSave: (type: EvidenceType) => Promise<void> | void;
  onCancel: () => void;
}

const EVIDENCE_TYPE_OPTIONS: Array<{ value: EvidenceType; label: string }> = [
  { value: EvidenceType.PICKUP, label: 'Hiện trạng lấy đồ (Pickup)' },
  { value: EvidenceType.DELIVERY, label: 'Hiện trạng bàn giao (Delivery)' },
  { value: EvidenceType.DAMAGE, label: 'Ghi nhận hư hại / trầy xước (Damage)' },
  { value: EvidenceType.OTHER, label: 'Bằng chứng khác (Other)' },
];

export const CameraPreviewDialog: React.FC<CameraPreviewDialogProps> = ({
  open,
  imageDataUrl,
  defaultType,
  itemName,
  coordinates,
  onRetake,
  onSave,
  onCancel,
}) => {
  const [selectedType, setSelectedType] = useState<EvidenceType>(defaultType);
  const [saving, setSaving] = useState(false);
  const saveInFlightRef = useRef(false);

  React.useEffect(() => {
    setSelectedType(defaultType);
    saveInFlightRef.current = false;
  }, [defaultType, open]);

  const handleConfirmSave = async () => {
    if (saveInFlightRef.current || saving) return;
    saveInFlightRef.current = true;
    try {
      setSaving(true);
      await onSave(selectedType);
    } finally {
      saveInFlightRef.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onCancel={onCancel}
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <Camera size={18} aria-hidden="true" />
          <span>Xem trước ảnh bằng chứng</span>
        </span>
      }
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <Button
            htmlType="button"
            variant="default"
            onClick={onRetake}
            disabled={saving}
            icon={<RotateCcw size={16} aria-hidden="true" />}
            style={{ minHeight: 44 }}
          >
            Chụp lại
          </Button>
          <Button
            htmlType="button"
            variant="primary"
            onClick={handleConfirmSave}
            loading={saving}
            disabled={saving}
            icon={<Check size={16} aria-hidden="true" />}
            style={{ minHeight: 44 }}
          >
            Lưu ảnh bằng chứng
          </Button>
        </div>
      }
    >
      <Stack gap="md">
        {itemName && (
          <Text variant="body" weight="medium">
            Đồ đạc: {itemName}
          </Text>
        )}

        {imageDataUrl && (
          <img
            src={imageDataUrl}
            alt="Ảnh xem trước hiện trường"
            style={{
              width: '100%',
              maxHeight: 280,
              objectFit: 'contain',
              borderRadius: 'var(--ds-radius-md)',
              border: 'var(--ds-border-default)',
              backgroundColor: 'var(--ds-color-bg-subtle)',
            }}
          />
        )}

        <FormField label="Phân loại bằng chứng">
          <Select
            value={selectedType}
            onChange={(val) => setSelectedType(val)}
            options={EVIDENCE_TYPE_OPTIONS}
            style={{ width: '100%' }}
          />
        </FormField>

        <Text variant="caption" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <MapPin size={14} aria-hidden="true" />
          <span>
            {coordinates
              ? `GPS: ${coordinates.latitude.toFixed(5)}, ${coordinates.longitude.toFixed(5)}`
              : 'Không có tọa độ GPS (sẽ lưu kèm thời gian chụp)'}
          </span>
        </Text>
      </Stack>
    </Modal>
  );
};
