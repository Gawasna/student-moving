import React, { useRef, useState } from 'react';
import { Alert } from 'antd';
import { AlertTriangle, CheckCircle2, ClipboardCheck, UserCheck } from 'lucide-react';
import {
  InspectionCheckpoint,
  ItemInspectionModel,
  ItemModel,
  LocalEvidenceRecord,
  isConditionDegraded,
} from '@student-moving/shared';
import { Box, Button, FormField, Input, Stack, Text } from '@/design-system';
import { SignatureCanvas, SignatureCanvasHandle } from './SignatureCanvas';

export interface HandoverSummaryStepProps {
  items: ItemModel[];
  inspections: ItemInspectionModel[];
  evidences: LocalEvidenceRecord[];
  confirmedByName: string;
  defaultSignerName: string;
  onComplete: (payload: {
    confirmedByName: string;
    signerName: string;
    note?: string;
    signatureDataUrl: string;
  }) => Promise<void> | void;
  disabled?: boolean;
}

export const HandoverSummaryStep: React.FC<HandoverSummaryStepProps> = ({
  items,
  inspections,
  evidences,
  confirmedByName,
  defaultSignerName,
  onComplete,
  disabled = false,
}) => {
  const sigRef = useRef<SignatureCanvasHandle | null>(null);
  const [signerName, setSignerName] = useState(defaultSignerName);
  const [note, setNote] = useState('');
  const [signerError, setSignerError] = useState<string | null>(null);
  const [signatureError, setSignatureError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const degradedItems = items.filter((item) => {
    const pickup = inspections.find(
      (i) => i.itemId === item.id && i.checkpoint === InspectionCheckpoint.PICKUP
    );
    const delivery = inspections.find(
      (i) => i.itemId === item.id && i.checkpoint === InspectionCheckpoint.DELIVERY
    );
    return isConditionDegraded(pickup?.condition, delivery?.condition);
  });

  const validateSigner = (val: string): string | null => {
    if (val.trim().length < 2) {
      return 'Họ tên sinh viên / người nhận ký phải có ít nhất 2 ký tự.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const sErr = validateSigner(signerName);
    const hasDrawn = sigRef.current?.hasStrokes() ?? false;
    const sigErr = hasDrawn ? null : 'Vui lòng ký xác nhận vào khung chữ ký điện tử.';

    setSignerError(sErr);
    setSignatureError(sigErr);

    if (sErr || sigErr) {
      setSubmitError(sErr || sigErr);
      return;
    }

    const signatureDataUrl = sigRef.current?.toDataUrl() ?? '';
    if (!signatureDataUrl) {
      setSignatureError('Không thể đọc dữ liệu chữ ký, vui lòng ký lại.');
      setSubmitError('Không thể đọc dữ liệu chữ ký, vui lòng ký lại.');
      return;
    }

    try {
      setSubmitting(true);
      setSubmitError(null);
      await onComplete({
        confirmedByName: confirmedByName.trim() || 'Nhân viên hiện trường',
        signerName: signerName.trim(),
        note: note.trim() || undefined,
        signatureDataUrl,
      });
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Không thể hoàn tất biên bản bàn giao.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <Stack gap="md">
        <Box padding="md">
          <Stack gap="xs">
            <Text variant="body" weight="semibold" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <ClipboardCheck size={18} aria-hidden="true" />
              <span>Tóm tắt biên bản bàn giao</span>
            </Text>
            <Text variant="body-sm">
              Tổng số đồ đạc kiểm kê: <strong>{items.length} món</strong> · Ảnh bằng chứng:{' '}
              <strong>{evidences.length} ảnh</strong>
            </Text>
            {degradedItems.length > 0 && (
              <Alert
                type="warning"
                showIcon
                icon={<AlertTriangle size={16} aria-hidden="true" />}
                message={`Có ${degradedItems.length} món đồ bị suy giảm tình trạng khi bàn giao`}
                description={degradedItems.map((d) => d.name).join(', ')}
              />
            )}
          </Stack>
        </Box>

        {submitError && <Alert type="error" message={submitError} showIcon />}

        <Box padding="md">
          <Stack gap="md">
            <FormField label="Nhân viên bàn giao (Confirmed by)">
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 'var(--ds-space-2)',
                  padding: '8px 12px',
                  borderRadius: 'var(--ds-radius-sm)',
                  backgroundColor: 'var(--ds-color-bg-subtle)',
                  border: 'var(--ds-border-default)',
                  minHeight: 44,
                }}
              >
                <UserCheck size={16} aria-hidden="true" />
                <Text weight="medium">{confirmedByName}</Text>
              </div>
            </FormField>

            <FormField
              label="Họ tên sinh viên / người nhận ký (Signer)"
              error={signerError ?? undefined}
              required
            >
              <Input
                value={signerName}
                onChange={(e) => {
                  setSignerName(e.target.value);
                  if (signerError) setSignerError(validateSigner(e.target.value));
                }}
                onBlur={() => setSignerError(validateSigner(signerName))}
                placeholder="Nhập họ tên sinh viên ký nhận"
                disabled={disabled || submitting}
                style={{ minHeight: 44 }}
              />
            </FormField>

            <FormField label="Ghi chú bàn giao (tùy chọn)">
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ví dụ: Đã bàn giao đầy đủ tại phòng trọ mới..."
                disabled={disabled || submitting}
                style={{ minHeight: 44 }}
              />
            </FormField>

            <SignatureCanvas
              ref={sigRef}
              error={signatureError}
              disabled={disabled || submitting}
              onChange={(drawn) => {
                if (drawn && signatureError) setSignatureError(null);
              }}
            />

            <Button
              htmlType="submit"
              variant="primary"
              loading={submitting}
              disabled={disabled}
              icon={<CheckCircle2 size={18} aria-hidden="true" />}
              style={{ minHeight: 48, width: '100%' }}
            >
              Xác nhận & Hoàn tất
            </Button>
          </Stack>
        </Box>
      </Stack>
    </form>
  );
};
