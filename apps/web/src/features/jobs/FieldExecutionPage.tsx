import React, { useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  MapPin,
  Navigation,
  Phone,
  Plus,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorSummary,
  ErrorSummaryItem,
  EvidencePhotoItem,
  EvidencePhotoPicker,
  FieldShell,
  FormField,
  Input,
  LocalSaveBadge,
  OfflineBanner,
  SignaturePad,
  Stack,
  StatusBadge,
} from '@/design-system';
import {
  EvidenceType,
  InspectionCheckpoint,
  ItemCondition,
  ItemModel,
  JobModel,
  JobStatus,
} from '@student-moving/shared';
import styles from './FieldExecutionPage.module.css';

export interface FieldExecutionPageProps {
  job: JobModel;
  onBack: () => void;
  onQueueMutation: (type: string, payload: unknown) => void;
  isOffline: boolean;
}

interface LocalSaveFeedback {
  label: string;
  savedAt: string;
}

const TOTAL_STEPS = 4;

function clampStep(step: number): number {
  return Math.min(TOTAL_STEPS, Math.max(1, step));
}

function getInitialStep(job: JobModel): number {
  if (job.status === JobStatus.COMPLETED || job.status === JobStatus.ABANDONED) {
    return 4;
  }
  if (job.status === JobStatus.DELIVERY_INSPECTION) {
    return 3;
  }
  if (
    job.pickupCheckinAt ||
    job.status === JobStatus.IN_PROGRESS ||
    job.status === JobStatus.PICKUP_COMPLETED ||
    job.status === JobStatus.IN_TRANSIT
  ) {
    return 2;
  }
  return 1;
}

export const FieldExecutionPage: React.FC<FieldExecutionPageProps> = ({
  job: initialJob,
  onBack,
  onQueueMutation,
  isOffline,
}) => {
  const signerFieldId = useId();
  const newItemFieldId = useId();
  const summaryRef = useRef<HTMLDivElement>(null);

  const [job, setJob] = useState<JobModel>(initialJob);
  const [step, setStep] = useState<number>(() => getInitialStep(initialJob));
  const [newItemName, setNewItemName] = useState('');
  const [signerName, setSignerName] = useState(
    initialJob.completionReceipt?.confirmedByName ||
      initialJob.booking?.customer?.displayName ||
      'Sinh viên nhận bàn giao'
  );
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  const [pickupPhotos, setPickupPhotos] = useState<EvidencePhotoItem[]>([]);
  const [deliveryPhotos, setDeliveryPhotos] = useState<EvidencePhotoItem[]>([]);
  const [localSave, setLocalSave] = useState<LocalSaveFeedback | null>(null);
  const [stepErrors, setStepErrors] = useState<ErrorSummaryItem[]>([]);
  const [signerError, setSignerError] = useState<string | undefined>(undefined);
  const [signatureError, setSignatureError] = useState<string | undefined>(undefined);
  const [isAbandonDialogOpen, setIsAbandonDialogOpen] = useState(false);

  const isTerminal =
    job.status === JobStatus.COMPLETED || job.status === JobStatus.ABANDONED;

  const customerName = job.booking?.customer?.displayName || 'Sinh viên';
  const customerPhone = job.booking?.customer?.phone || '0901234567';

  const markLocalSaved = (label: string) => {
    setLocalSave({
      label,
      savedAt: new Date().toISOString(),
    });
  };

  const goToStep = (nextStep: number) => {
    setStepErrors([]);
    setStep(clampStep(nextStep));
  };

  const handleCheckIn = () => {
    if (isTerminal) return;
    const now = new Date().toISOString();
    setJob((prev) => ({
      ...prev,
      status: prev.status === JobStatus.ASSIGNED ? JobStatus.IN_PROGRESS : prev.status,
      pickupCheckinAt: prev.pickupCheckinAt || now,
    }));

    onQueueMutation('CHECK_IN', {
      jobId: job.id,
      checkedInAt: now,
    });

    markLocalSaved('Đã lưu check-in trên thiết bị');
    goToStep(2);
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (isTerminal) return;
    const trimmed = newItemName.trim();
    if (!trimmed) return;

    const now = new Date().toISOString();
    const newItem: ItemModel = {
      id: `local-item-${Date.now()}`,
      jobId: job.id,
      name: trimmed,
      quantity: 1,
      createdAt: now,
      updatedAt: now,
      inspections: [],
    };

    setJob((prev) => ({
      ...prev,
      items: [...(prev.items || []), newItem],
    }));

    onQueueMutation('CREATE_ITEM', {
      jobId: job.id,
      itemId: newItem.id,
      name: newItem.name,
      quantity: 1,
    });

    setNewItemName('');
    markLocalSaved(`Đã lưu món đồ "${newItem.name}" trên thiết bị`);
  };

  const handleUpdateInspection = (
    itemId: string,
    checkpoint: InspectionCheckpoint,
    condition: ItemCondition
  ) => {
    if (isTerminal) return;
    const now = new Date().toISOString();

    setJob((prev) => {
      const items = (prev.items || []).map((item) => {
        if (item.id === itemId) {
          const currentInspections = item.inspections || [];
          const filtered = currentInspections.filter((i) => i.checkpoint !== checkpoint);
          return {
            ...item,
            inspections: [
              ...filtered,
              {
                id: `insp-${Date.now()}`,
                itemId,
                checkpoint,
                quantity: item.quantity,
                condition,
                note: null,
                inspectedAt: now,
                createdAt: now,
                updatedAt: now,
              },
            ],
          };
        }
        return item;
      });
      return { ...prev, items };
    });

    onQueueMutation('INSPECT_ITEM', {
      itemId,
      checkpoint,
      condition,
      inspectedAt: now,
    });

    markLocalSaved('Đã lưu đánh giá kiểm kê trên thiết bị');
  };

  const handlePhotosChange = (
    checkpointStep: 2 | 3,
    nextPhotos: EvidencePhotoItem[],
    prevPhotos: EvidencePhotoItem[]
  ) => {
    if (checkpointStep === 2) {
      setPickupPhotos(nextPhotos);
    } else {
      setDeliveryPhotos(nextPhotos);
    }

    if (nextPhotos.length > prevPhotos.length) {
      const added = nextPhotos[nextPhotos.length - 1];
      onQueueMutation('ATTACH_EVIDENCE', {
        jobId: job.id,
        type: checkpointStep === 2 ? EvidenceType.PICKUP : EvidenceType.DELIVERY,
        photoId: added.id,
        format: added.format,
        capturedAt: added.createdAt,
      });
      markLocalSaved('Đã lưu ảnh bằng chứng trên thiết bị');
    }
  };

  const handleCompleteJob = () => {
    if (isTerminal) return;

    const trimmedSigner = signerName.trim();
    const errors: ErrorSummaryItem[] = [];

    if (!trimmedSigner) {
      const msg = 'Vui lòng nhập họ tên người ký xác nhận.';
      setSignerError(msg);
      errors.push({ field: 'Họ tên người ký xác nhận', fieldId: signerFieldId, message: msg });
    } else {
      setSignerError(undefined);
    }

    if (!signatureDataUrl) {
      const msg = 'Vui lòng ký trực tiếp vào khung chữ ký điện tử trước khi hoàn tất.';
      setSignatureError(msg);
      errors.push({ field: 'Chữ ký điện tử', message: msg });
    } else {
      setSignatureError(undefined);
    }

    if (errors.length > 0) {
      setStepErrors(errors);
      if (typeof window !== 'undefined') {
        window.requestAnimationFrame(() => summaryRef.current?.focus());
      }
      return;
    }

    const now = new Date().toISOString();
    setStepErrors([]);
    setJob((prev) => ({
      ...prev,
      status: JobStatus.COMPLETED,
      deliveryAt: now,
    }));

    onQueueMutation('COMPLETE_JOB', {
      jobId: job.id,
      confirmedByName: trimmedSigner,
      confirmedAt: now,
      signatureDataUrl,
    });

    markLocalSaved('Đã lưu biên bản hoàn tất trên thiết bị');
    goToStep(4);
  };

  const handleConfirmAbandon = (reason?: string) => {
    const trimmedReason = (reason || '').trim();
    if (trimmedReason.length < 5) return;

    const now = new Date().toISOString();
    setJob((prev) => ({
      ...prev,
      status: JobStatus.ABANDONED,
      abandonedReason: trimmedReason,
    }));

    onQueueMutation('ABANDON_JOB', {
      jobId: job.id,
      abandonedReason: trimmedReason,
      abandonedAt: now,
    });

    setIsAbandonDialogOpen(false);
    markLocalSaved('Đã lưu trạng thái bỏ dở công việc trên thiết bị');
    goToStep(4);
  };

  const jobContext = (
    <div className={styles.jobContextRow}>
      <div className={styles.jobContextMeta}>
        <div className={styles.jobIdLine}>
          <span className={styles.jobCode}>#{job.id.slice(0, 8)}</span>
          <StatusBadge status={job.status} />
        </div>
        <div className={styles.customerLine}>
          <strong>Khách:</strong> {customerName} · {customerPhone}
        </div>
      </div>

      <div className={styles.stepNavRow} aria-label="Tiến độ thực hiện">
        {[1, 2, 3, 4].map((num) => {
          const isActive = step === num;
          const isDone = num < step || job.status === JobStatus.COMPLETED;
          const chipClass = [
            styles.stepChip,
            isActive ? styles.stepChipActive : isDone ? styles.stepChipDone : '',
          ]
            .filter(Boolean)
            .join(' ');
          return (
            <span key={num} className={chipClass}>
              B{num}
            </span>
          );
        })}
      </div>
    </div>
  );

  const stepTitle =
    step === 1
      ? 'Check-in điểm lấy đồ'
      : step === 2
      ? 'Kiểm kê tài sản lúc lấy đồ'
      : step === 3
      ? 'Đối chiếu bàn giao tại điểm đến'
      : 'Ký nhận và hoàn tất dịch vụ';

  const stepDescription =
    step === 1
      ? 'Xác nhận đã có mặt tại địa chỉ sinh viên yêu cầu chuyển đồ.'
      : step === 2
      ? 'Ghi nhận danh sách đồ đạc, tình trạng ban đầu và ảnh bằng chứng.'
      : step === 3
      ? 'Đối chiếu đồ đạc tại nơi ở mới và chụp ảnh bàn giao.'
      : 'Sinh viên ký tên xác nhận lên màn hình để hoàn tất công việc.';

  const secondaryActions = (
    <div className={styles.dockActionGroup}>
      {isTerminal || step === 1 ? (
        <Button
          variant="secondary"
          touchSize="field"
          onClick={onBack}
          icon={<ArrowLeft size={17} aria-hidden="true" />}
        >
          Danh sách
        </Button>
      ) : (
        <Button
          variant="secondary"
          touchSize="field"
          onClick={() => goToStep(step - 1)}
          icon={<ArrowLeft size={17} aria-hidden="true" />}
        >
          Bước trước
        </Button>
      )}
    </div>
  );

  const primaryAction = isTerminal ? (
    <Button
      variant="primary"
      touchSize="field"
      disabled
      icon={<CheckCircle2 size={18} aria-hidden="true" />}
    >
      {job.status === JobStatus.COMPLETED ? 'Đã hoàn tất dịch vụ' : 'Công việc đã hủy'}
    </Button>
  ) : step === 1 ? (
    <Button
      variant="primary"
      touchSize="field"
      onClick={handleCheckIn}
      icon={<ArrowRight size={18} aria-hidden="true" />}
    >
      Xác nhận đến nơi &amp; Kiểm kê
    </Button>
  ) : step === 2 ? (
    <Button
      variant="primary"
      touchSize="field"
      onClick={() => goToStep(3)}
      icon={<ArrowRight size={18} aria-hidden="true" />}
    >
      Hoàn tất lấy đồ &amp; Bàn giao
    </Button>
  ) : step === 3 ? (
    <Button
      variant="primary"
      touchSize="field"
      onClick={() => goToStep(4)}
      icon={<ArrowRight size={18} aria-hidden="true" />}
    >
      Đến bước ký nhận
    </Button>
  ) : (
    <Button
      variant="primary"
      touchSize="field"
      onClick={handleCompleteJob}
      icon={<CheckCircle2 size={18} aria-hidden="true" />}
    >
      Ký nhận &amp; Hoàn tất Job
    </Button>
  );

  const currentItems = job.items || [];
  const activeCheckpoint =
    step === 2 ? InspectionCheckpoint.PICKUP : InspectionCheckpoint.DELIVERY;

  return (
    <div className={styles.fieldExecutionRoot}>
      <FieldShell
        jobContext={jobContext}
        stepNumber={clampStep(step)}
        totalSteps={TOTAL_STEPS}
        stepTitle={stepTitle}
        stepDescription={stepDescription}
        secondaryActions={secondaryActions}
        primaryAction={primaryAction}
      >
        <Stack gap="md">
          <OfflineBanner isOffline={isOffline} />

          {localSave ? (
            <LocalSaveBadge label={localSave.label} savedAt={localSave.savedAt} />
          ) : null}

          {stepErrors.length > 0 ? (
            <ErrorSummary
              summaryRef={summaryRef}
              title="Cần bổ sung thông tin trước khi hoàn tất"
              errors={stepErrors}
            />
          ) : null}

          {job.status === JobStatus.COMPLETED ? (
            <div className={styles.completedBanner} role="status">
              <div className={styles.completedHeader}>
                <h3 className={styles.completedTitle}>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <span>Công việc chuyển trọ đã hoàn tất</span>
                </h3>
                <StatusBadge status={JobStatus.COMPLETED} />
              </div>
              <p className={styles.completedMeta}>
                Người ký nhận: <strong>{signerName}</strong>
                {job.deliveryAt
                  ? ` · Lúc ${new Date(job.deliveryAt).toLocaleTimeString('vi-VN')}`
                  : ''}
              </p>
              <LocalSaveBadge label="Đã lưu biên bản nghiệm thu trên thiết bị" />
            </div>
          ) : null}

          {job.status === JobStatus.ABANDONED ? (
            <div className={styles.abandonedBanner} role="alert">
              <div className={styles.completedHeader}>
                <h3 className={styles.abandonedTitle}>
                  <AlertTriangle size={18} aria-hidden="true" />
                  <span>Công việc đã được đánh dấu bỏ dở</span>
                </h3>
                <StatusBadge status={JobStatus.ABANDONED} />
              </div>
              {job.abandonedReason ? (
                <p className={styles.completedMeta}>
                  Lý do: <strong>{job.abandonedReason}</strong>
                </p>
              ) : null}
            </div>
          ) : null}

          {step === 1 ? (
            <section className={styles.sectionCard}>
              <h3 className={styles.sectionTitle}>Thông tin điểm lấy &amp; giao</h3>

              <div className={styles.addressBlock}>
                <div className={styles.addressRow}>
                  <MapPin size={18} className={styles.addressIcon} aria-hidden="true" />
                  <div>
                    <span className={styles.addressLabel}>Điểm lấy đồ</span>
                    <span className={styles.addressValue}>
                      {job.booking?.pickupAddress || 'KTX Khu A, ĐHQG TP.HCM'}
                    </span>
                  </div>
                </div>

                <div className={styles.addressRow}>
                  <MapPin size={18} className={styles.addressIcon} aria-hidden="true" />
                  <div>
                    <span className={styles.addressLabel}>Điểm giao đồ</span>
                    <span className={styles.addressValue}>
                      {job.booking?.dropoffAddress || 'Chưa cập nhật điểm giao'}
                    </span>
                  </div>
                </div>
              </div>

              <div className={styles.checkinCallRow}>
                <Button
                  variant="secondary"
                  touchSize="field"
                  href={`tel:${customerPhone}`}
                  icon={<Phone size={18} aria-hidden="true" />}
                  aria-label={`Gọi khách hàng ${customerName}`}
                >
                  Gọi khách: {customerPhone}
                </Button>
              </div>

              <p className={styles.gpsHint}>
                <Navigation size={15} aria-hidden="true" />
                <span>
                  Thời điểm check-in và tọa độ hiện trường được ghi nhận cục bộ ngay cả khi ngoại tuyến.
                </span>
              </p>
            </section>
          ) : null}

          {step === 2 || step === 3 ? (
            <>
              <section className={styles.sectionCard}>
                <div className={styles.sectionHeader}>
                  <h3 className={styles.sectionTitle}>
                    Danh sách đồ đạc ({step === 2 ? 'Lấy đồ' : 'Bàn giao'})
                  </h3>
                  <StatusBadge
                    status={step === 2 ? JobStatus.IN_PROGRESS : JobStatus.DELIVERY_INSPECTION}
                    label={`${currentItems.length} món`}
                  />
                </div>

                {currentItems.length === 0 ? (
                  <EmptyState
                    title="Chưa có món đồ trong danh sách"
                    description={
                      step === 2
                        ? 'Thêm đồ đạc phát sinh bên dưới để kiểm kê tình trạng trước khi vận chuyển.'
                        : 'Chưa có dữ liệu đồ đạc từ bước kiểm kê.'
                    }
                  />
                ) : (
                  <div className={styles.itemList}>
                    {currentItems.map((item) => {
                      const currentInsp = (item.inspections || []).find(
                        (i) => i.checkpoint === activeCheckpoint
                      );

                      return (
                        <div key={item.id} className={styles.itemCard}>
                          <div className={styles.itemTopRow}>
                            <div>
                              <p className={styles.itemName}>{item.name}</p>
                              <div className={styles.itemQty}>Số lượng: {item.quantity}</div>
                            </div>
                            <StatusBadge
                              status={currentInsp?.condition || ItemCondition.UNKNOWN}
                              label={currentInsp ? undefined : 'Chưa kiểm tra'}
                            />
                          </div>

                          <div className={styles.inspectionActions}>
                            <Button
                              touchSize="field"
                              variant={
                                currentInsp?.condition === ItemCondition.GOOD
                                  ? 'primary'
                                  : 'secondary'
                              }
                              disabled={isTerminal}
                              className={styles.inspectionButton}
                              icon={<CheckCircle2 size={16} aria-hidden="true" />}
                              onClick={() =>
                                handleUpdateInspection(
                                  item.id,
                                  activeCheckpoint,
                                  ItemCondition.GOOD
                                )
                              }
                            >
                              Tốt
                            </Button>

                            <Button
                              touchSize="field"
                              variant={
                                currentInsp?.condition === ItemCondition.MINOR_DAMAGE
                                  ? 'primary'
                                  : 'secondary'
                              }
                              disabled={isTerminal}
                              className={styles.inspectionButton}
                              icon={<AlertTriangle size={16} aria-hidden="true" />}
                              onClick={() =>
                                handleUpdateInspection(
                                  item.id,
                                  activeCheckpoint,
                                  ItemCondition.MINOR_DAMAGE
                                )
                              }
                            >
                              Trầy xước
                            </Button>

                            <Button
                              touchSize="field"
                              variant={
                                currentInsp?.condition === ItemCondition.DAMAGED
                                  ? 'danger'
                                  : 'secondary'
                              }
                              disabled={isTerminal}
                              className={styles.inspectionButton}
                              icon={<XCircle size={16} aria-hidden="true" />}
                              onClick={() =>
                                handleUpdateInspection(
                                  item.id,
                                  activeCheckpoint,
                                  ItemCondition.DAMAGED
                                )
                              }
                            >
                              Hư hại
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {step === 2 && !isTerminal ? (
                  <form onSubmit={handleAddItem} className={styles.addItemForm}>
                    <div className={styles.addItemInputWrap}>
                      <FormField id={newItemFieldId} label="Thêm đồ phát sinh">
                        <Input
                          size="large"
                          placeholder="VD: Quạt cây, giá sách, thùng carton..."
                          value={newItemName}
                          onChange={(e) => setNewItemName(e.target.value)}
                        />
                      </FormField>
                    </div>
                    <Button
                      variant="secondary"
                      touchSize="field"
                      htmlType="submit"
                      disabled={!newItemName.trim()}
                      className={styles.addItemButton}
                      icon={<Plus size={18} aria-hidden="true" />}
                    >
                      Thêm đồ
                    </Button>
                  </form>
                ) : null}
              </section>

              <section className={styles.sectionCard}>
                <EvidencePhotoPicker
                  label={
                    step === 2
                      ? 'Ảnh bằng chứng lúc lấy đồ'
                      : 'Ảnh bằng chứng lúc bàn giao'
                  }
                  photos={step === 2 ? pickupPhotos : deliveryPhotos}
                  disabled={isTerminal}
                  onChange={(next) =>
                    handlePhotosChange(
                      step as 2 | 3,
                      next,
                      step === 2 ? pickupPhotos : deliveryPhotos
                    )
                  }
                />
              </section>
            </>
          ) : null}

          {step === 4 ? (
            <section className={styles.sectionCard}>
              <h3 className={styles.sectionTitle}>Xác nhận của sinh viên / người nhận</h3>

              <FormField
                id={signerFieldId}
                label="Họ tên người ký xác nhận"
                required
                error={signerError}
              >
                <Input
                  size="large"
                  value={signerName}
                  onChange={(e) => {
                    setSignerName(e.target.value);
                    if (signerError && e.target.value.trim()) {
                      setSignerError(undefined);
                    }
                  }}
                  placeholder="Nhập họ và tên người nhận..."
                  disabled={isTerminal}
                />
              </FormField>

              <SignaturePad
                label="Chữ ký xác nhận bàn giao"
                value={signatureDataUrl}
                disabled={isTerminal}
                onChange={(dataUrl) => {
                  setSignatureDataUrl(dataUrl);
                  if (dataUrl) {
                    setSignatureError(undefined);
                    markLocalSaved('Đã lưu chữ ký trên thiết bị');
                  }
                }}
              />

              {signatureError ? (
                <p className={styles.signatureError} role="alert">
                  {signatureError}
                </p>
              ) : null}
            </section>
          ) : null}

          {!isTerminal ? (
            <section
              className={styles.incidentCard}
              aria-label="Xử lý sự cố ngoài hiện trường"
            >
              <div className={styles.incidentTextGroup}>
                <span className={styles.incidentTitle}>Không thể tiếp tục công việc?</span>
                <span className={styles.incidentDescription}>
                  Chỉ sử dụng khi khách hủy tại chỗ hoặc phát sinh sự cố bất khả kháng.
                </span>
              </div>

              <Button
                variant="danger"
                touchSize="field"
                icon={<ShieldAlert size={18} aria-hidden="true" />}
                onClick={() => setIsAbandonDialogOpen(true)}
              >
                Bỏ dở công việc
              </Button>
            </section>
          ) : null}
        </Stack>
      </FieldShell>

      <ConfirmDialog
        open={isAbandonDialogOpen}
        severity="danger"
        title="Xác nhận bỏ dở công việc"
        description="Thao tác này sẽ đánh dấu công việc là Đã hủy và đồng bộ về điều phối viên. Vui lòng ghi rõ lý do hiện trường."
        requireReason
        minReasonLength={5}
        reasonLabel="Lý do bỏ dở công việc"
        reasonPlaceholder="VD: Khách vắng mặt quá 30 phút và không liên lạc được..."
        confirmText="Xác nhận bỏ dở"
        cancelText="Quay lại"
        onConfirm={handleConfirmAbandon}
        onCancel={() => setIsAbandonDialogOpen(false)}
      />
    </div>
  );
};
