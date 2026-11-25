import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Skeleton } from 'antd';
import { ArrowLeft, ArrowRight, Camera, CheckCircle2, MapPin, WifiOff } from 'lucide-react';
import {
  EvidenceType,
  InspectionCheckpoint,
  ItemCondition,
  ItemModel,
  JobModel,
  JobStatus,
  SyncStatus,
} from '@student-moving/shared';
import {
  Box,
  Button,
  EmptyState,
  FieldShell,
  Inline,
  Stack,
  StatusBadge,
  Text,
} from '@/design-system';
import { useDexieLiveQuery } from '@/hooks/useDexieLiveQuery';
import { fieldExecutionService } from '@/services/field-execution.service';
import { CameraError, mediaStorageService } from '@/services/media-storage.service';
import { CameraPreviewDialog } from './components/CameraPreviewDialog';
import { DeleteItemModal } from './components/DeleteItemModal';
import { HandoverSummaryStep } from './components/HandoverSummaryStep';
import { InspectionCard } from './components/InspectionCard';
import { InventoryQuickAddForm } from './components/InventoryQuickAddForm';

export interface FieldExecutionPageProps {
  job: JobModel;
  staffDisplayName?: string;
  authToken?: string;
  onBack: () => void;
  onTriggerSync?: () => void;
  isOffline: boolean;
}

function getInitialStep(status: JobStatus): number {
  switch (status) {
    case JobStatus.ASSIGNED:
      return 1;
    case JobStatus.IN_PROGRESS:
    case JobStatus.PICKUP_COMPLETED:
      return 2;
    case JobStatus.IN_TRANSIT:
    case JobStatus.DELIVERY_INSPECTION:
      return 3;
    case JobStatus.COMPLETED:
      return 5;
    default:
      return 2;
  }
}

export const FieldExecutionPage: React.FC<FieldExecutionPageProps> = ({
  job: propJob,
  staffDisplayName,
  authToken,
  onBack,
  onTriggerSync,
  isOffline,
}) => {
  const [step, setStep] = useState<number>(() => getInitialStep(propJob.status));
  const [actionError, setActionError] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<ItemModel | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const [capturePreview, setCapturePreview] = useState<{
    itemId: string | null;
    imageDataUrl: string;
    mimeType: string;
    suggestedType: EvidenceType;
    coordinates: { latitude: number; longitude: number } | null;
  } | null>(null);

  const [evidenceUrls, setEvidenceUrls] = useState<Record<string, string>>({});

  const { data: bundle, isLoading, error: loadError } = useDexieLiveQuery(
    () => fieldExecutionService.getJobBundle(propJob.id),
    [propJob.id],
    {
      job: undefined,
      items: propJob.items ?? [],
      inspections: [],
      evidences: [],
      receipt: undefined,
      signature: undefined,
    }
  );

  const activeJob = bundle.job ?? propJob;
  const items = bundle.items;
  const inspections = bundle.inspections;
  const evidences = bundle.evidences;

  // Load object URLs for local blobs or authenticated remote evidence thumbnails
  useEffect(() => {
    let cancelled = false;
    const createdUrls: string[] = [];

    const loadUrls = async () => {
      const nextMap: Record<string, string> = {};
      for (const ev of evidences) {
        try {
          if (ev.localFileKey) {
            const { blob } = await mediaStorageService.readLocalMedia(ev.localFileKey);
            const url = URL.createObjectURL(blob);
            createdUrls.push(url);
            nextMap[ev.id] = url;
          } else if (ev.storageKey && authToken && !isOffline) {
            const url = await mediaStorageService.fetchAuthenticatedMediaUrl(ev.storageKey, authToken);
            createdUrls.push(url);
            nextMap[ev.id] = url;
          }
        } catch {
          // Ignore single thumbnail load errors
        }
      }
      if (!cancelled) {
        setEvidenceUrls(nextMap);
      }
    };

    loadUrls();
    return () => {
      cancelled = true;
      createdUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [evidences, authToken, isOffline]);

  const localSyncStatus = bundle.job?.localSyncStatus ?? SyncStatus.LOCAL;
  const isReadOnly = activeJob.status === JobStatus.ABANDONED;

  const inspectionLookup = useMemo(() => {
    const map = new Map<string, { pickup?: typeof inspections[number]; delivery?: typeof inspections[number] }>();
    for (const insp of inspections) {
      const entry = map.get(insp.itemId) ?? {};
      if (insp.checkpoint === InspectionCheckpoint.PICKUP) entry.pickup = insp;
      if (insp.checkpoint === InspectionCheckpoint.DELIVERY) entry.delivery = insp;
      map.set(insp.itemId, entry);
    }
    return map;
  }, [inspections]);

  const handleCheckIn = async () => {
    try {
      setActionError(null);
      await fieldExecutionService.checkInJobOffline(activeJob.id);
      setStep(2);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Check-in thất bại');
    }
  };

  const handleAddItem = async (name: string, quantity: number) => {
    setActionError(null);
    await fieldExecutionService.createItemOffline(activeJob.id, name, quantity);
  };

  const handleConfirmDeleteItem = async () => {
    if (!deletingItem) return;
    try {
      setIsDeleting(true);
      setActionError(null);
      await fieldExecutionService.deleteItemOffline(activeJob.id, deletingItem.id);
      setDeletingItem(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể xóa đồ đạc');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSelectCondition = async (
    itemId: string,
    checkpoint: InspectionCheckpoint,
    condition: ItemCondition,
    note?: string
  ) => {
    try {
      setActionError(null);
      await fieldExecutionService.inspectItemOffline(activeJob.id, itemId, checkpoint, condition, note);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể lưu kiểm định');
    }
  };

  const handleCapturePhoto = async (itemId: string | null, suggestedType: EvidenceType) => {
    try {
      setActionError(null);
      const photo = await mediaStorageService.capturePhoto({
        quality: 85,
        maxWidth: 1920,
        maxHeight: 1080,
      });
      const coords = await mediaStorageService.getCurrentCoordinates();
      const mimeType = photo.format === 'png' ? 'image/png' : 'image/jpeg';
      const dataUrl = photo.base64?.startsWith('data:')
        ? photo.base64
        : `data:${mimeType};base64,${photo.base64 || ''}`;

      setCapturePreview({
        itemId,
        imageDataUrl: dataUrl,
        mimeType,
        suggestedType,
        coordinates: coords,
      });
    } catch (err) {
      if (err instanceof CameraError && err.code === 'CAMERA_CANCELLED') {
        return;
      }
      setActionError(err instanceof Error ? err.message : 'Không thể truy cập camera');
    }
  };

  const handleSaveCapturedPhoto = async (selectedType: EvidenceType) => {
    if (!capturePreview) return;
    await fieldExecutionService.attachEvidenceOffline({
      jobId: activeJob.id,
      itemId: capturePreview.itemId,
      type: selectedType,
      data: capturePreview.imageDataUrl,
      mimeType: capturePreview.mimeType,
      latitude: capturePreview.coordinates?.latitude ?? null,
      longitude: capturePreview.coordinates?.longitude ?? null,
    });
    setCapturePreview(null);
  };

  const handleProceedToDelivery = async () => {
    try {
      setActionError(null);
      if (activeJob.status === JobStatus.IN_PROGRESS) {
        await fieldExecutionService.advanceJobStatusOffline(activeJob.id, JobStatus.PICKUP_COMPLETED);
        await fieldExecutionService.advanceJobStatusOffline(activeJob.id, JobStatus.IN_TRANSIT);
        await fieldExecutionService.advanceJobStatusOffline(activeJob.id, JobStatus.DELIVERY_INSPECTION);
      } else if (activeJob.status === JobStatus.PICKUP_COMPLETED) {
        await fieldExecutionService.advanceJobStatusOffline(activeJob.id, JobStatus.IN_TRANSIT);
        await fieldExecutionService.advanceJobStatusOffline(activeJob.id, JobStatus.DELIVERY_INSPECTION);
      } else if (activeJob.status === JobStatus.IN_TRANSIT) {
        await fieldExecutionService.advanceJobStatusOffline(activeJob.id, JobStatus.DELIVERY_INSPECTION);
      }
      setStep(3);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể chuyển sang bước bàn giao');
    }
  };

  const handleCompleteJob = async (payload: {
    confirmedByName: string;
    signerName: string;
    note?: string;
    signatureDataUrl: string;
  }) => {
    setActionError(null);
    await fieldExecutionService.completeJobOffline(activeJob.id, payload);
    setStep(5);
    if (!isOffline) {
      onTriggerSync?.();
    }
  };

  const jobContext = (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
      <div>
        <Inline gap="xs">
          <Text variant="caption" weight="medium">Mã Job:</Text>
          <Text variant="code">{activeJob.id.slice(0, 8)}</Text>
        </Inline>
        <div style={{ fontSize: 'var(--font-size-body-sm)', marginTop: 2 }}>
          <strong>Khách:</strong> {activeJob.booking?.customer?.displayName || 'Sinh viên'} (
          {activeJob.booking?.customer?.phone || 'N/A'})
        </div>
      </div>
      <Inline gap="xs">
        <StatusBadge status={activeJob.status} />
        <StatusBadge status={localSyncStatus} />
      </Inline>
    </div>
  );

  return (
    <FieldShell
      jobContext={jobContext}
      stepNumber={step}
      totalSteps={4}
      stepTitle={
        step === 1
          ? 'Check-in điểm lấy đồ'
          : step === 2
            ? 'Kiểm kê & Kiểm định (Pickup)'
            : step === 3
              ? 'Đối chiếu bàn giao (Delivery)'
              : step === 4
                ? 'Ký nhận & Hoàn tất dịch vụ'
                : 'Đã hoàn tất công việc'
      }
      stepDescription={
        step === 1
          ? 'Xác nhận đã có mặt tại địa chỉ lấy đồ.'
          : step === 2
            ? 'Tạo danh mục đồ đạc, đánh giá tình trạng và chụp ảnh hiện trường.'
            : step === 3
              ? 'Đối chiếu tình trạng lúc giao hàng so với lúc nhận đồ.'
              : step === 4
                ? 'Thu thập chữ ký điện tử của sinh viên và hoàn tất biên bản.'
                : 'Biên bản bàn giao đã được lưu an toàn.'
      }
      primaryAction={
        <Button
          variant="default"
          onClick={onBack}
          icon={<ArrowLeft size={16} aria-hidden="true" />}
          style={{ minHeight: 44 }}
        >
          Quay lại danh sách Job
        </Button>
      }
    >
      <Stack gap="md">
        {isOffline && (
          <Alert
            type="warning"
            showIcon
            icon={<WifiOff size={16} aria-hidden="true" />}
            message="Chế độ Ngoại tuyến (Offline-First)"
            description="Mọi thay đổi, ảnh hiện trường và chữ ký đang được lưu an toàn trên thiết bị và sẽ tự động đồng bộ khi có mạng."
          />
        )}

        {localSyncStatus === SyncStatus.CONFLICT && (
          <Alert
            type="error"
            showIcon
            message="Phát hiện xung đột đồng bộ (Version Conflict)"
            description="Dữ liệu công việc trên máy chủ đã thay đổi. Vui lòng kiểm tra hàng đợi đồng bộ hoặc làm mới dữ liệu."
          />
        )}

        {(actionError || loadError) && (
          <Alert
            type="error"
            showIcon
            message={actionError || loadError?.message || 'Đã xảy ra lỗi'}
          />
        )}

        {isReadOnly && (
          <Alert
            type="info"
            showIcon
            message="Công việc đã bị hủy (Abandoned)"
            description="Chế độ chỉ đọc: không thể thêm hoặc chỉnh sửa dữ liệu."
          />
        )}

        {isLoading ? (
          <Box padding="md">
            <Skeleton active paragraph={{ rows: 4 }} />
          </Box>
        ) : (
          <>
            {step === 1 && (
              <Box padding="lg">
                <Stack gap="md">
                  <Text as="h4" weight="semibold">Điểm lấy đồ: {activeJob.booking?.pickupAddress || 'Chưa cập nhật'}</Text>
                  <Text variant="body-sm">
                    Điểm giao đồ: {activeJob.booking?.dropoffAddress || 'Chưa cập nhật'}
                  </Text>
                  <Button
                    variant="primary"
                    onClick={handleCheckIn}
                    disabled={isReadOnly}
                    icon={<MapPin size={18} aria-hidden="true" />}
                    style={{ minHeight: 48 }}
                  >
                    Xác nhận Check-in điểm lấy đồ
                  </Button>
                </Stack>
              </Box>
            )}

            {step === 2 && (
              <Stack gap="md">
                {!isReadOnly && <InventoryQuickAddForm onAdd={handleAddItem} />}

                {items.length === 0 ? (
                  <EmptyState
                    title="Chưa có món đồ nào trong danh mục"
                    description="Hãy nhập tên và số lượng đồ đạc ở biểu mẫu phía trên để bắt đầu kiểm kê."
                  />
                ) : (
                  items.map((item) => {
                    const pair = inspectionLookup.get(item.id);
                    const itemEvidences = evidences.filter((e) => e.itemId === item.id);
                    return (
                      <InspectionCard
                        key={item.id}
                        item={item}
                        mode={InspectionCheckpoint.PICKUP}
                        pickupInspection={pair?.pickup}
                        deliveryInspection={pair?.delivery}
                        evidences={itemEvidences}
                        evidenceUrls={evidenceUrls}
                        onSelectCondition={handleSelectCondition}
                        onCapturePhoto={(id, suggested) => handleCapturePhoto(id, suggested)}
                        onRequestDelete={(it) => setDeletingItem(it)}
                        disabled={isReadOnly}
                      />
                    );
                  })
                )}

                <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                  <Button
                    htmlType="button"
                    variant="default"
                    onClick={() => handleCapturePhoto(null, EvidenceType.OTHER)}
                    disabled={isReadOnly}
                    icon={<Camera size={18} aria-hidden="true" />}
                    style={{ minHeight: 48, flex: '1 1 160px' }}
                  >
                    Chụp ảnh tổng quan
                  </Button>
                  <Button
                    htmlType="button"
                    variant="primary"
                    onClick={handleProceedToDelivery}
                    disabled={isReadOnly}
                    icon={<ArrowRight size={18} aria-hidden="true" />}
                    style={{ minHeight: 48, flex: '1 1 200px' }}
                  >
                    Chuyển sang đối chiếu bàn giao
                  </Button>
                </div>
              </Stack>
            )}

            {step === 3 && (
              <Stack gap="md">
                {items.length === 0 ? (
                  <EmptyState
                    title="Chưa có đồ đạc để đối chiếu"
                    description="Bạn có thể quay lại bước kiểm kê hoặc tiếp tục sang bước ký nhận hoàn tất."
                  />
                ) : (
                  items.map((item) => {
                    const pair = inspectionLookup.get(item.id);
                    const itemEvidences = evidences.filter((e) => e.itemId === item.id);
                    return (
                      <InspectionCard
                        key={item.id}
                        item={item}
                        mode={InspectionCheckpoint.DELIVERY}
                        pickupInspection={pair?.pickup}
                        deliveryInspection={pair?.delivery}
                        evidences={itemEvidences}
                        evidenceUrls={evidenceUrls}
                        onSelectCondition={handleSelectCondition}
                        onCapturePhoto={(id, suggested) => handleCapturePhoto(id, suggested)}
                        disabled={isReadOnly}
                      />
                    );
                  })
                )}

                <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                  <Button
                    htmlType="button"
                    variant="default"
                    onClick={() => setStep(2)}
                    style={{ minHeight: 48 }}
                  >
                    Quay lại kiểm kê Pickup
                  </Button>
                  <Button
                    htmlType="button"
                    variant="primary"
                    onClick={() => setStep(4)}
                    icon={<ArrowRight size={18} aria-hidden="true" />}
                    style={{ minHeight: 48, flex: 1 }}
                  >
                    Tiếp tục ký nhận bàn giao
                  </Button>
                </div>
              </Stack>
            )}

            {step === 4 && (
              <Stack gap="md">
                <Button
                  htmlType="button"
                  variant="default"
                  onClick={() => setStep(3)}
                  style={{ minHeight: 44, alignSelf: 'flex-start' }}
                >
                  Quay lại đối chiếu Delivery
                </Button>
                <HandoverSummaryStep
                  items={items}
                  inspections={inspections}
                  evidences={evidences}
                  confirmedByName={
                    staffDisplayName || activeJob.assignedStaff?.displayName || 'Nhân viên hiện trường'
                  }
                  defaultSignerName={activeJob.booking?.customer?.displayName || ''}
                  onComplete={handleCompleteJob}
                  disabled={isReadOnly}
                />
              </Stack>
            )}

            {step === 5 && (
              <Box padding="lg">
                <Stack gap="md" align="center">
                  <CheckCircle2 size={48} color="var(--color-success)" aria-hidden="true" />
                  <Text as="h3" weight="semibold">Hoàn tất bàn giao thành công</Text>
                  <Text variant="body-sm">
                    Biên bản bàn giao và chữ ký điện tử đã được lưu cục bộ ({localSyncStatus}).
                  </Text>
                  <Button variant="primary" onClick={onBack} style={{ minHeight: 48 }}>
                    Về danh sách công việc
                  </Button>
                </Stack>
              </Box>
            )}
          </>
        )}
      </Stack>

      <DeleteItemModal
        open={Boolean(deletingItem)}
        itemName={deletingItem?.name ?? ''}
        onConfirm={handleConfirmDeleteItem}
        onCancel={() => setDeletingItem(null)}
        loading={isDeleting}
      />

      <CameraPreviewDialog
        open={Boolean(capturePreview)}
        imageDataUrl={capturePreview?.imageDataUrl ?? null}
        defaultType={capturePreview?.suggestedType ?? EvidenceType.PICKUP}
        itemName={items.find((i) => i.id === capturePreview?.itemId)?.name}
        coordinates={capturePreview?.coordinates ?? null}
        onRetake={() => {
          const itemId = capturePreview?.itemId ?? null;
          const suggested = capturePreview?.suggestedType ?? EvidenceType.PICKUP;
          setCapturePreview(null);
          handleCapturePhoto(itemId, suggested);
        }}
        onSave={handleSaveCapturedPhoto}
        onCancel={() => setCapturePreview(null)}
      />
    </FieldShell>
  );
};
