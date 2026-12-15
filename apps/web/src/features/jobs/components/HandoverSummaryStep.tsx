import React, { useRef, useState } from 'react';
import { Alert } from 'antd';
import { AlertTriangle, CheckCircle2, ClipboardCheck, RefreshCw, UserCheck, Users } from 'lucide-react';
import {
  EndpointContact,
  EndpointPresence,
  EvidenceType,
  InspectionCheckpoint,
  ItemInspectionModel,
  ItemModel,
  LocalEvidenceRecord,
  isConditionDegraded,
} from '@student-moving/shared';
import { Box, Button, FormField, Input, Stack, Text } from '@/design-system';
import { SignatureCanvas, SignatureCanvasHandle } from './SignatureCanvas';

export interface TeamContributionStat {
  staffId: string;
  displayName: string;
  itemCount: number;
  evidenceCount: number;
}

export interface HandoverSummaryStepProps {
  items: ItemModel[];
  inspections: ItemInspectionModel[];
  evidences: LocalEvidenceRecord[];
  confirmedByName: string;
  defaultSignerName: string;
  dropoffPresence?: EndpointPresence;
  dropoffContact?: EndpointContact | null;
  isOffline?: boolean;
  conflictCount?: number;
  pendingSyncCount?: number;
  teamStats?: TeamContributionStat[];
  isRefreshingTeam?: boolean;
  onRefreshTeamData?: () => Promise<void> | void;
  onComplete: (payload: {
    confirmedByName: string;
    signerName?: string;
    note?: string;
    signatureDataUrl?: string;
  }) => Promise<void> | void;
  disabled?: boolean;
}

export const HandoverSummaryStep: React.FC<HandoverSummaryStepProps> = ({
  items,
  inspections,
  evidences,
  confirmedByName,
  defaultSignerName,
  dropoffPresence = EndpointPresence.CUSTOMER,
  dropoffContact = null,
  isOffline = false,
  conflictCount = 0,
  pendingSyncCount = 0,
  teamStats = [],
  isRefreshingTeam = false,
  onRefreshTeamData,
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

  const isUnattendedDropoff = dropoffPresence === EndpointPresence.UNATTENDED;
  const hasDeliveryPhoto = evidences.some(
    (e) => e.type === EvidenceType.DELIVERY || e.type === EvidenceType.OTHER
  );
  const signoffBlocked =
    disabled ||
    isOffline ||
    conflictCount > 0 ||
    pendingSyncCount > 0 ||
    (isUnattendedDropoff && !hasDeliveryPhoto);

  const validateSigner = (val: string): string | null => {
    if (isUnattendedDropoff) return null;
    if (val.trim().length < 2) {
      return 'Họ tên sinh viên / người nhận ký phải có ít nhất 2 ký tự.';
    }
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUnattendedDropoff) {
      if (!hasDeliveryPhoto) {
        setSubmitError('Bàn giao không tiếp xúc yêu cầu chụp ít nhất 1 ảnh bằng chứng tại điểm giao.');
        return;
      }
      try {
        setSubmitting(true);
        setSubmitError(null);
        await onComplete({
          confirmedByName: confirmedByName.trim() || 'Nhân viên hiện trường',
          note: note.trim() || undefined,
        });
      } catch (error) {
        setSubmitError(error instanceof Error ? error.message : 'Không thể hoàn tất biên bản bàn giao.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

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
            {teamStats.length > 0 && (
              <Stack gap="xs" style={{ marginTop: 4 }}>
                <Text variant="caption" weight="semibold" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  <Users size={14} aria-hidden="true" />
                  <span>Đóng góp theo nhân viên ({teamStats.length} người):</span>
                </Text>
                {teamStats.map((stat) => (
                  <Text key={stat.staffId} variant="caption">
                    • {stat.displayName}: {stat.itemCount} món đồ · {stat.evidenceCount} ảnh
                  </Text>
                ))}
              </Stack>
            )}
            {onRefreshTeamData && (
              <div style={{ marginTop: 4 }}>
                <Button
                  htmlType="button"
                  variant="secondary"
                  size="small"
                  loading={isRefreshingTeam}
                  disabled={isOffline || disabled}
                  onClick={() => onRefreshTeamData()}
                  icon={<RefreshCw size={14} aria-hidden="true" />}
                  style={{ minHeight: 40 }}
                >
                  Đồng bộ &amp; gộp dữ liệu nhóm
                </Button>
              </div>
            )}
            {isOffline && (
              <Alert
                type="warning"
                showIcon
                message="Cần kết nối mạng để gộp dữ liệu trước khi ký"
                description="Vui lòng kết nối mạng (ra xe hoặc bật 4G) và đồng bộ dữ liệu nhóm trước khi khách hàng ký xác nhận."
              />
            )}
            {conflictCount > 0 && (
              <Alert
                type="error"
                showIcon
                message={`Còn ${conflictCount} xung đột kiểm định chưa xử lý`}
                description="Vui lòng chọn giữ bản đồng đội hoặc ghi đè ở thông báo phía trên trước khi ký hoàn tất."
              />
            )}
            {pendingSyncCount > 0 && (
              <Alert
                type="warning"
                showIcon
                message={`Còn ${pendingSyncCount} thao tác/ảnh của đơn này chưa đồng bộ lên máy chủ`}
                description="Vui lòng bấm 'Đồng bộ & gộp dữ liệu nhóm' để đẩy hết dữ liệu lên máy chủ trước khi khách hàng ký xác nhận hoàn tất."
              />
            )}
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

            {isUnattendedDropoff ? (
              <>
                <Alert
                  type={hasDeliveryPhoto ? 'info' : 'error'}
                  showIcon
                  message="Bàn giao không tiếp xúc (Xác nhận bằng ảnh hiện trường)"
                  description={
                    hasDeliveryPhoto
                      ? 'Đầu giao không có người nhận trực tiếp. Hệ thống sử dụng ảnh bàn giao đã chụp để hoàn tất và gửi khách xác nhận từ xa.'
                      : 'Vui lòng quay lại bước Giao hàng để chụp ít nhất 1 ảnh bằng chứng (DELIVERY) trước khi hoàn tất.'
                  }
                />
              </>
            ) : (
              <>
                {dropoffPresence === EndpointPresence.REPRESENTATIVE && dropoffContact && (
                  <Alert
                    type="info"
                    showIcon
                    message={`Người đại diện nhận hộ: ${dropoffContact.name} (${dropoffContact.phone})`}
                    description="Người đại diện được khách ủy quyền ký xác nhận thay trên thiết bị."
                  />
                )}
                <FormField
                  label={
                    dropoffPresence === EndpointPresence.REPRESENTATIVE
                      ? 'Họ tên người đại diện ký nhận (Signer)'
                      : 'Họ tên sinh viên / người nhận ký (Signer)'
                  }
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
                    placeholder="Nhập họ tên người ký nhận"
                    disabled={signoffBlocked || submitting}
                    style={{ minHeight: 44 }}
                  />
                </FormField>
              </>
            )}

            <FormField label="Ghi chú bàn giao (tùy chọn)">
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ví dụ: Đã bàn giao đầy đủ tại phòng trọ mới..."
                disabled={signoffBlocked || submitting}
                style={{ minHeight: 44 }}
              />
            </FormField>

            {!isUnattendedDropoff && (
              <SignatureCanvas
                ref={sigRef}
                error={signatureError}
                disabled={signoffBlocked || submitting}
                onChange={(drawn) => {
                  if (drawn && signatureError) setSignatureError(null);
                }}
              />
            )}

            <Button
              htmlType="submit"
              variant="primary"
              loading={submitting}
              disabled={signoffBlocked}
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
