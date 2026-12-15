import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Input, InputNumber, Modal, Select, Skeleton, message } from 'antd';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  MapPin,
  MessageSquare,
  Navigation,
  Phone,
  ShieldAlert,
} from 'lucide-react';
import {
  DelayStatus,
  EndpointPresence,
  EvidenceReviewStatus,
  EvidenceType,
  InspectionCheckpoint,
  ItemCondition,
  ItemModel,
  JobIncidentStatus,
  JobModel,
  JobStatus,
  STAFF_DELAY_REASONS,
  SyncStatus,
  isStaffChatAllowedForJobStatus,
} from '@student-moving/shared';
import {
  Box,
  Button,
  ConfirmDialog,
  EmptyState,
  FieldShell,
  LocalSaveBadge,
  OfflineBanner,
  Stack,
  StatusBadge,
} from '@/design-system';
import { useDexieLiveQuery } from '@/hooks/useDexieLiveQuery';
import { localDb } from '@/services/db';
import { authFetch } from '@/services/http';
import { bookingService } from '@/services/booking.service';
import { fieldExecutionService } from '@/services/field-execution.service';
import { CameraError, mediaStorageService } from '@/services/media-storage.service';
import { patchStaffUiState, readStaffUiState } from '@/routes/staff/workspace/staffUiState';
import { CameraPreviewDialog } from './components/CameraPreviewDialog';
import { DeleteItemModal } from './components/DeleteItemModal';
import { HandoverSummaryStep } from './components/HandoverSummaryStep';
import { InspectionCard } from './components/InspectionCard';
import { InventoryQuickAddForm } from './components/InventoryQuickAddForm';
import { ReconciliationAdjustmentPanel } from './components/ReconciliationAdjustmentPanel';
import styles from './FieldExecutionPage.module.css';

export interface FieldExecutionPageProps {
  job: JobModel;
  staffId?: string;
  staffDisplayName?: string;
  authToken?: string;
  onBack: () => void;
  onTriggerSync?: () => void | Promise<void>;
  onOpenCustomerChat?: (customerId: string) => void;
  isOffline: boolean;
}

const TOTAL_STEPS = 4;

function clampStep(step: number): number {
  return Math.min(TOTAL_STEPS, Math.max(1, step));
}

function getInitialStep(job: JobModel): number {
  if (job.status === JobStatus.COMPLETED || job.status === JobStatus.ABANDONED) {
    return 4;
  }
  if (job.status === JobStatus.DELIVERY_INSPECTION || job.status === JobStatus.IN_TRANSIT) {
    return 3;
  }
  if (
    job.pickupCheckinAt ||
    job.status === JobStatus.IN_PROGRESS ||
    job.status === JobStatus.PICKUP_COMPLETED
  ) {
    return 2;
  }
  return 1;
}

export const FieldExecutionPage: React.FC<FieldExecutionPageProps> = ({
  job: propJob,
  staffId,
  staffDisplayName,
  authToken,
  onBack,
  onTriggerSync,
  onOpenCustomerChat,
  isOffline,
}) => {
  const [step, setStep] = useState<number>(() => {
    const saved = readStaffUiState(staffId).executionStepByJobId[propJob.id];
    return typeof saved === 'number' ? clampStep(saved) : getInitialStep(propJob);
  });

  useEffect(() => {
    patchStaffUiState(staffId, {
      executionStepByJobId: { [propJob.id]: step },
    });
  }, [staffId, propJob.id, step]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [deletingItem, setDeletingItem] = useState<ItemModel | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isIncidentModalOpen, setIsIncidentModalOpen] = useState(false);
  const [incidentReason, setIncidentReason] = useState('Xe gặp sự cố kỹ thuật / thủng lốp');
  const [incidentNote, setIncidentNote] = useState('');
  const [isSubmittingIncident, setIsSubmittingIncident] = useState(false);
  const [localIncidentReported, setLocalIncidentReported] = useState(false);
  const [isDelayModalOpen, setIsDelayModalOpen] = useState(false);
  const [delayReason, setDelayReason] = useState<string>(STAFF_DELAY_REASONS.at(0) ?? '');
  const [delayMinutes, setDelayMinutes] = useState<number>(15);
  const [isSubmittingDelay, setIsSubmittingDelay] = useState(false);
  const [isRefreshingTeam, setIsRefreshingTeam] = useState(false);
  const [localSave, setLocalSave] = useState<{ label: string; savedAt: string } | null>(null);

  const [capturePreview, setCapturePreview] = useState<{
    itemId: string | null;
    imageDataUrl: string;
    mimeType: string;
    suggestedType: EvidenceType;
    coordinates: { latitude: number; longitude: number } | null;
  } | null>(null);

  const [evidenceUrls, setEvidenceUrls] = useState<Record<string, string>>({});
  const [softWarning, setSoftWarning] = useState<{
    title: string;
    description: string;
    confirmText: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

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

  const { data: conflictOps = [] } = useDexieLiveQuery(
    () => fieldExecutionService.getConflictOperations(propJob.id),
    [propJob.id],
    []
  );

  const { data: jobSyncOps = [] } = useDexieLiveQuery(
    () => localDb.syncQueue.where('jobId').equals(propJob.id).toArray(),
    [propJob.id],
    []
  );

  const activeJob = bundle.job ?? propJob;
  const items = bundle.items;
  const inspections = bundle.inspections;
  const evidences = bundle.evidences;

  const staffNameMap = useMemo(() => {
    const map: Record<string, string> = {};
    if (activeJob.assignedStaff) {
      map[activeJob.assignedStaff.id] = activeJob.assignedStaff.displayName;
    }
    for (const st of activeJob.assignedStaffList || []) {
      map[st.id] = st.displayName;
    }
    if (staffId && staffDisplayName && !map[staffId]) {
      map[staffId] = staffDisplayName;
    }
    return map;
  }, [activeJob.assignedStaff, activeJob.assignedStaffList, staffId, staffDisplayName]);

  const teamStats = useMemo(() => {
    const members =
      activeJob.assignedStaffList && activeJob.assignedStaffList.length > 0
        ? activeJob.assignedStaffList
        : activeJob.assignedStaff
          ? [activeJob.assignedStaff]
          : [];
    return members.map((st) => ({
      staffId: st.id,
      displayName: st.displayName,
      itemCount: items.filter((it) => it.createdByStaffId === st.id).length,
      evidenceCount: evidences.filter((ev) => ev.capturedByStaffId === st.id).length,
    }));
  }, [activeJob.assignedStaff, activeJob.assignedStaffList, items, evidences]);

  const isTerminal =
    activeJob.status === JobStatus.COMPLETED || activeJob.status === JobStatus.ABANDONED;
  const hasOpenIncident =
    localIncidentReported || activeJob.activeIncident?.status === JobIncidentStatus.OPEN;
  const isExecutionLocked = isTerminal || hasOpenIncident;

  useEffect(() => {
    if (isOffline || isTerminal) return;
    if (
      activeJob.status !== JobStatus.IN_PROGRESS &&
      activeJob.status !== JobStatus.IN_TRANSIT
    ) {
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;

    let cancelled = false;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (cancelled) return;
        void bookingService.updateJobEta(activeJob.id, {
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        });
      },
      () => {
        // Best-effort GPS: ignore denied or unavailable location
      },
      { enableHighAccuracy: false, timeout: 5000, maximumAge: 60000 }
    );
    return () => {
      cancelled = true;
    };
  }, [activeJob.id, activeJob.status, isOffline, isTerminal]);
  const localSyncStatus = bundle.job?.localSyncStatus ?? SyncStatus.LOCAL;
  const customerName = activeJob.booking?.customer?.displayName || 'Sinh viên';
  const customerPhone = activeJob.booking?.customer?.phone || '0901234567';

  const markLocalSaved = (label: string, triggerAutoSync = true) => {
    setLocalSave({ label, savedAt: new Date().toISOString() });
    if (triggerAutoSync && !isOffline && onTriggerSync) {
      void onTriggerSync();
    }
  };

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
    if (isTerminal) return;
    try {
      setActionError(null);
      await fieldExecutionService.checkInJobOffline(activeJob.id);
      markLocalSaved('Đã lưu check-in trên thiết bị');
      setStep(2);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Check-in thất bại');
    }
  };

  const handleAddItem = async (name: string, quantity: number) => {
    setActionError(null);
    await fieldExecutionService.createItemOffline(activeJob.id, name, quantity, staffId);
    markLocalSaved('Đã lưu món đồ mới trên thiết bị');
  };

  const handleUpdateItem = async (
    itemId: string,
    updates: { quantity?: number; weightKg?: number | null }
  ) => {
    try {
      setActionError(null);
      await fieldExecutionService.updateItemOffline(activeJob.id, itemId, updates);
      markLocalSaved('Đã cập nhật đồ đạc trên thiết bị');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể cập nhật đồ đạc');
    }
  };

  const handleConfirmDeleteItem = async () => {
    if (!deletingItem) return;
    try {
      setIsDeleting(true);
      setActionError(null);
      await fieldExecutionService.deleteItemOffline(activeJob.id, deletingItem.id);
      setDeletingItem(null);
      markLocalSaved('Đã cập nhật danh mục trên thiết bị');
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
    if (isTerminal) return;
    try {
      setActionError(null);
      await fieldExecutionService.inspectItemOffline(
        activeJob.id,
        itemId,
        checkpoint,
        condition,
        note,
        staffId
      );
      markLocalSaved('Đã lưu kiểm định trên thiết bị');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể lưu kiểm định');
    }
  };

  const handleDeleteLocalEvidence = async (evidenceId: string) => {
    try {
      setActionError(null);
      const target = evidences.find((ev) => ev.id === evidenceId);
      const isSyncedRemote =
        Boolean(target?.isUploaded) || target?.localSyncStatus === SyncStatus.SYNCED;
      if (isSyncedRemote) {
        if (isOffline) {
          setActionError('Cần có kết nối mạng để xóa ảnh đã đồng bộ lên máy chủ.');
          return;
        }
        const res = await bookingService.deleteJobEvidence(activeJob.id, evidenceId);
        if (!res.success) {
          setActionError(res.error?.message || 'Không thể xóa ảnh trên máy chủ.');
          return;
        }
        await fieldExecutionService.deleteLocalEvidence(activeJob.id, evidenceId, {
          allowSynced: true,
        });
        markLocalSaved('Đã xóa ảnh bằng chứng', false);
        return;
      }
      await fieldExecutionService.deleteLocalEvidence(activeJob.id, evidenceId);
      markLocalSaved('Đã xóa ảnh chưa đồng bộ', false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể xóa ảnh.');
    }
  };

  const handleCapturePhoto = async (itemId: string | null, suggestedType: EvidenceType) => {
    if (isTerminal) return;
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
      staffId,
      type: selectedType,
      data: capturePreview.imageDataUrl,
      mimeType: capturePreview.mimeType,
      latitude: capturePreview.coordinates?.latitude ?? null,
      longitude: capturePreview.coordinates?.longitude ?? null,
    });
    setCapturePreview(null);
    markLocalSaved('Đã lưu ảnh bằng chứng vào bộ nhớ máy');
  };

  const fetchLatestServerJob = async (): Promise<JobModel | undefined> => {
    const res = await authFetch(`/api/jobs/${encodeURIComponent(activeJob.id)}`, { actor: 'staff' });
    if (!res.ok) return undefined;
    const json = (await res.json()) as { success?: boolean; data?: JobModel };
    return json.success && json.data ? json.data : undefined;
  };

  const handleRefreshTeamData = async () => {
    if (isOffline) return;
    try {
      setIsRefreshingTeam(true);
      setActionError(null);
      await Promise.resolve(onTriggerSync?.());
      const latest = await fetchLatestServerJob();
      if (latest) {
        await fieldExecutionService.seedOrMergeServerJobs([latest]);
        markLocalSaved('Đã đồng bộ và gộp dữ liệu mới nhất từ nhóm', false);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể đồng bộ dữ liệu nhóm');
    } finally {
      setIsRefreshingTeam(false);
    }
  };

  const handleResolveConflictKeepServer = async (operationId: string) => {
    if (isOffline) {
      setActionError('Cần có kết nối mạng để tải lại dữ liệu mới nhất từ máy chủ.');
      return;
    }
    try {
      setActionError(null);
      const latest = await fetchLatestServerJob();
      if (!latest) {
        setActionError('Không thể tải bản mới nhất từ máy chủ. Vui lòng thử lại.');
        return;
      }
      await fieldExecutionService.resolveInspectionConflictKeepServer(activeJob.id, operationId, latest);
      markLocalSaved('Đã tải lại dữ liệu mới nhất từ máy chủ', false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể xử lý xung đột');
    }
  };

  const handleResolveConflictOverwrite = async (operationId: string) => {
    try {
      setActionError(null);
      await fieldExecutionService.resolveInspectionConflictOverwrite(activeJob.id, operationId);
      if (!isOffline) {
        await Promise.resolve(onTriggerSync?.());
      }
      markLocalSaved('Đã chọn ghi đè bằng bản kiểm định của bạn', false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể ghi đè kiểm định');
    }
  };

  const rejectedEvidences = useMemo(
    () => evidences.filter((ev) => ev.reviewStatus === EvidenceReviewStatus.REJECTED),
    [evidences]
  );

  const executeStartTransit = async () => {
    try {
      setActionError(null);
      if (activeJob.status === JobStatus.IN_PROGRESS) {
        await fieldExecutionService.advanceJobStatusOffline(activeJob.id, JobStatus.PICKUP_COMPLETED);
        await fieldExecutionService.advanceJobStatusOffline(activeJob.id, JobStatus.IN_TRANSIT);
      } else if (activeJob.status === JobStatus.PICKUP_COMPLETED) {
        await fieldExecutionService.advanceJobStatusOffline(activeJob.id, JobStatus.IN_TRANSIT);
      }
      markLocalSaved('Đã hoàn tất lấy hàng & bắt đầu vận chuyển');
      setStep(3);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể bắt đầu vận chuyển');
    }
  };

  const handleStartTransit = async () => {
    const warnings: string[] = [];
    const hasPickupPhoto = evidences.some(
      (ev) => ev.type === EvidenceType.PICKUP || ev.type === EvidenceType.DAMAGE
    );
    if (
      activeJob.booking?.pickupPresence === EndpointPresence.UNATTENDED &&
      !hasPickupPhoto
    ) {
      setActionError(
        'Pickup không tiếp xúc yêu cầu chụp ít nhất 1 ảnh bằng chứng hiện trạng trước khi rời điểm lấy.'
      );
      return;
    }
    if (!hasPickupPhoto) {
      warnings.push('Chưa có ảnh chụp lúc lấy hàng (PICKUP).');
    }
    const uninspectedPickupCount = items.filter(
      (item) => !inspectionLookup.get(item.id)?.pickup
    ).length;
    if (uninspectedPickupCount > 0) {
      warnings.push(`Còn ${uninspectedPickupCount} món chưa kiểm định lúc lấy hàng.`);
    }

    if (warnings.length > 0) {
      setSoftWarning({
        title: 'Thiếu dữ liệu đối chiếu điểm lấy',
        description: `${warnings.join(' ')} Bạn vẫn có thể tiếp tục bắt đầu vận chuyển nếu tình huống hiện trường cần thiết.`,
        confirmText: 'Vẫn bắt đầu vận chuyển',
        onConfirm: executeStartTransit,
      });
      return;
    }

    await executeStartTransit();
  };

  const handleArriveAtDelivery = async () => {
    try {
      setActionError(null);
      if (activeJob.status === JobStatus.IN_TRANSIT) {
        await fieldExecutionService.advanceJobStatusOffline(
          activeJob.id,
          JobStatus.DELIVERY_INSPECTION
        );
      }
      markLocalSaved('Đã ghi nhận tới điểm giao & mở kiểm tra bàn giao');
      setStep(3);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể chuyển sang kiểm tra bàn giao');
    }
  };

  const handleGoToHandover = () => {
    const warnings: string[] = [];
    const hasDeliveryPhoto = evidences.some((ev) => ev.type === EvidenceType.DELIVERY);
    if (!hasDeliveryPhoto) {
      warnings.push('Chưa có ảnh chụp lúc bàn giao (DELIVERY).');
    }
    const uninspectedDeliveryCount = items.filter(
      (item) => !inspectionLookup.get(item.id)?.delivery
    ).length;
    if (uninspectedDeliveryCount > 0) {
      warnings.push(`Còn ${uninspectedDeliveryCount} món chưa kiểm định lúc bàn giao.`);
    }

    if (warnings.length > 0) {
      setSoftWarning({
        title: 'Thiếu dữ liệu đối chiếu bàn giao',
        description: `${warnings.join(' ')} Bạn vẫn có thể chuyển sang bước ký nhận nếu cần.`,
        confirmText: 'Vẫn sang ký nhận',
        onConfirm: async () => {
          setStep(4);
        },
      });
      return;
    }

    setStep(4);
  };

  const handleCompleteJob = async (payload: {
    confirmedByName: string;
    signerName?: string;
    note?: string;
    signatureDataUrl?: string;
  }) => {
    setActionError(null);
    await fieldExecutionService.completeJobOffline(activeJob.id, {
      ...payload,
      dropoffPresence: activeJob.booking?.dropoffPresence,
    });
    markLocalSaved(
      activeJob.booking?.dropoffPresence === EndpointPresence.UNATTENDED
        ? 'Đã lưu biên bản hoàn tất không tiếp xúc trên thiết bị'
        : 'Đã lưu biên bản hoàn tất & chữ ký trên thiết bị',
      false
    );
    setStep(4);
    if (!isOffline && onTriggerSync) {
      await onTriggerSync();
      const refreshedLocal = await localDb.jobs.get(activeJob.id);
      if (refreshedLocal && refreshedLocal.status !== JobStatus.COMPLETED) {
        setActionError(
          'Không thể hoàn tất dịch vụ lúc này (có khoản điều chỉnh giá chưa được điều phối viên chốt). Vui lòng chờ điều phối viên duyệt rồi bấm Hoàn tất lại.'
        );
      }
    }
  };

  const handleReportIncident = async () => {
    const trimmedReason = incidentReason.trim();
    if (trimmedReason.length < 3) {
      message.error('Vui lòng nhập lý do sự cố (tối thiểu 3 ký tự).');
      return;
    }
    setIsSubmittingIncident(true);
    const res = await bookingService.reportJobIncident(activeJob.id, {
      reason: trimmedReason,
      note: incidentNote.trim() || null,
    });
    setIsSubmittingIncident(false);
    if (res.success) {
      setLocalIncidentReported(true);
      setIsIncidentModalOpen(false);
      setIncidentNote('');
      message.success('Đã gửi báo cáo sự cố. Tiến độ chuyến tạm khóa để chờ điều phối viên xử lý.');
      onTriggerSync?.();
    } else {
      setActionError(res.error?.message || 'Không thể gửi báo cáo sự cố.');
    }
  };

  const jobContext = (
    <div className={styles.jobContextRow}>
      <div className={styles.jobContextMeta}>
        <div className={styles.jobIdLine}>
          <span className={styles.jobCode}>#{activeJob.id.slice(0, 8)}</span>
          <StatusBadge status={activeJob.status} />
          <StatusBadge status={localSyncStatus} />
        </div>
        <div className={styles.customerLine}>
          <strong>Khách:</strong> {customerName} · {customerPhone}
        </div>
      </div>

      <div className={styles.stepNavRow} aria-label="Tiến độ thực hiện">
        {[1, 2, 3, 4].map((num) => {
          const isActive = step === num;
          const isDone = num < step || activeJob.status === JobStatus.COMPLETED;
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
        ? 'Kiểm kê & Kiểm định (Pickup)'
        : step === 3
          ? activeJob.status === JobStatus.IN_TRANSIT
            ? 'Đang vận chuyển đến điểm giao'
            : 'Đối chiếu bàn giao (Delivery)'
          : activeJob.status === JobStatus.COMPLETED
            ? 'Đã hoàn tất công việc'
            : 'Ký nhận & Hoàn tất dịch vụ';

  const stepDescription =
    step === 1
      ? 'Xác nhận đã có mặt tại địa chỉ sinh viên yêu cầu chuyển đồ.'
      : step === 2
        ? 'Ghi nhận danh sách đồ đạc, đánh giá tình trạng và chụp ảnh hiện trường.'
        : step === 3
          ? activeJob.status === JobStatus.IN_TRANSIT
            ? 'Xác nhận khi xe đã tới địa chỉ giao hàng để bắt đầu kiểm tra bàn giao.'
            : 'Đối chiếu tình trạng lúc giao hàng so với lúc nhận đồ.'
          : 'Thu thập chữ ký điện tử của sinh viên và hoàn tất biên bản.';

  const canChatWithCustomer = Boolean(
    onOpenCustomerChat &&
      activeJob.booking?.customerId &&
      isStaffChatAllowedForJobStatus(activeJob.status)
  );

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
          onClick={() => setStep(clampStep(step - 1))}
          icon={<ArrowLeft size={17} aria-hidden="true" />}
        >
          Bước trước
        </Button>
      )}
      {canChatWithCustomer && activeJob.booking?.customerId ? (
        <Button
          variant="secondary"
          touchSize="field"
          disabled={isOffline}
          onClick={() => onOpenCustomerChat?.(activeJob.booking!.customerId)}
          icon={<MessageSquare size={17} aria-hidden="true" />}
        >
          Chat khách hàng
        </Button>
      ) : null}
    </div>
  );

  const primaryAction = isExecutionLocked ? (
    <Button
      variant="primary"
      touchSize="field"
      disabled
      icon={<CheckCircle2 size={18} aria-hidden="true" />}
    >
      {hasOpenIncident && !isTerminal
        ? 'Đang chờ điều phối xử lý sự cố'
        : activeJob.status === JobStatus.COMPLETED
          ? 'Đã hoàn tất dịch vụ'
          : 'Công việc đã hủy'}
    </Button>
  ) : step === 1 ? (
    <Button
      variant="primary"
      touchSize="field"
      onClick={handleCheckIn}
      icon={<ArrowRight size={18} aria-hidden="true" />}
    >
      Xác nhận Check-in
    </Button>
  ) : step === 2 ? (
    <Button
      variant="primary"
      touchSize="field"
      onClick={handleStartTransit}
      icon={<ArrowRight size={18} aria-hidden="true" />}
    >
      Hoàn tất lấy &amp; Bắt đầu vận chuyển
    </Button>
  ) : step === 3 ? (
    activeJob.status === JobStatus.IN_TRANSIT ? (
      <Button
        variant="primary"
        touchSize="field"
        onClick={handleArriveAtDelivery}
        icon={<MapPin size={18} aria-hidden="true" />}
      >
        Đã tới điểm giao &amp; Kiểm tra
      </Button>
    ) : (
      <Button
        variant="primary"
        touchSize="field"
        onClick={handleGoToHandover}
        icon={<ArrowRight size={18} aria-hidden="true" />}
      >
        Đến bước ký nhận
      </Button>
    )
  ) : undefined;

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

          {!isTerminal && rejectedEvidences.length > 0 && (
            <Alert
              type="warning"
              showIcon
              message={`Có ${rejectedEvidences.length} ảnh bằng chứng bị điều phối viên từ chối đối soát`}
              description={rejectedEvidences
                .map((ev) => `${ev.type}: ${ev.reviewNote || 'Cần chụp bổ sung'}`)
                .join(' · ')}
            />
          )}

          {localSyncStatus === SyncStatus.CONFLICT && conflictOps.length === 0 && (
            <Alert
              type="error"
              showIcon
              message="Phát hiện xung đột đồng bộ (Version Conflict)"
              description="Dữ liệu công việc trên máy chủ đã thay đổi. Vui lòng kiểm tra hàng đợi đồng bộ hoặc làm mới dữ liệu."
            />
          )}

          {jobSyncOps
            .filter(
              (op) =>
                op.status === SyncStatus.FAILED ||
                (op.status === SyncStatus.PENDING_RETRY && Boolean(op.errorMessage))
            )
            .map((op) => (
              <Alert
                key={op.operationId}
                type="error"
                showIcon
                message={
                  op.status === SyncStatus.FAILED
                    ? 'Đồng bộ thất bại (đạt số lần thử lại tối đa)'
                    : `Đồng bộ gặp lỗi (lần thử ${op.retryCount})`
                }
                description={op.errorMessage || 'Không thể đồng bộ thao tác này lên máy chủ.'}
                action={
                  <Button
                    size="small"
                    variant="secondary"
                    disabled={isOffline}
                    onClick={() => onTriggerSync?.()}
                  >
                    Thử lại
                  </Button>
                }
              />
            ))}

          {conflictOps.map((op) => {
            const isInspectConflict = op.type === 'INSPECT_ITEM';
            return (
              <Alert
                key={op.operationId}
                type="warning"
                showIcon
                message={
                  isInspectConflict
                    ? 'Xung đột kiểm định đồ đạc với nhân viên khác'
                    : 'Xung đột trạng thái công việc trên máy chủ'
                }
                description={
                  op.errorMessage ||
                  (isInspectConflict
                    ? 'Mục này đã được đồng đội kiểm định khác trên máy chủ.'
                    : 'Dữ liệu công việc trên máy chủ đã thay đổi. Vui lòng tải lại bản mới nhất rồi thực hiện lại thao tác nếu vẫn hợp lệ.')
                }
                action={
                  <Stack gap="xs">
                    <Button
                      size="small"
                      variant="secondary"
                      disabled={isOffline}
                      onClick={() => handleResolveConflictKeepServer(op.operationId)}
                    >
                      {isInspectConflict ? 'Giữ bản đồng đội' : 'Tải lại bản máy chủ'}
                    </Button>
                    {isInspectConflict ? (
                      <Button
                        size="small"
                        variant="danger"
                        onClick={() => handleResolveConflictOverwrite(op.operationId)}
                      >
                        Ghi đè bản của tôi
                      </Button>
                    ) : null}
                  </Stack>
                }
              />
            );
          })}

          {(activeJob.booking?.rideAlong ||
            (activeJob.booking?.pickupPresence &&
              activeJob.booking.pickupPresence !== EndpointPresence.CUSTOMER) ||
            (activeJob.booking?.dropoffPresence &&
              activeJob.booking.dropoffPresence !== EndpointPresence.CUSTOMER)) && (
            <Alert
              type="info"
              showIcon
              message={
                activeJob.booking?.rideAlong
                  ? 'Khách đi cùng xe (Ride-along)'
                  : 'Lưu ý hiện diện khách hàng'
              }
              description={
                [
                  activeJob.booking?.pickupPresence === EndpointPresence.REPRESENTATIVE &&
                  activeJob.booking?.pickupContact
                    ? `Đầu lấy: Đại diện ${activeJob.booking.pickupContact.name} (${activeJob.booking.pickupContact.phone})`
                    : activeJob.booking?.pickupPresence === EndpointPresence.UNATTENDED
                      ? 'Đầu lấy: Không tiếp xúc (bắt buộc chụp ảnh hiện trạng trước khi rời đi)'
                      : null,
                  activeJob.booking?.dropoffPresence === EndpointPresence.REPRESENTATIVE &&
                  activeJob.booking?.dropoffContact
                    ? `Đầu giao: Đại diện ${activeJob.booking.dropoffContact.name} (${activeJob.booking.dropoffContact.phone})`
                    : activeJob.booking?.dropoffPresence === EndpointPresence.UNATTENDED
                      ? 'Đầu giao: Không tiếp xúc (xác nhận bằng ảnh bàn giao, không cần chữ ký)'
                      : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || 'Khách di chuyển cùng xe tới điểm giao.'
              }
            />
          )}

          {(actionError || loadError) && (
            <Alert
              type="error"
              showIcon
              message={actionError || loadError?.message || 'Đã xảy ra lỗi'}
            />
          )}

          {!isTerminal && !activeJob.pickupCheckinAt && (
            <Alert
              type={
                activeJob.delayStatus === DelayStatus.DELAYED
                  ? 'error'
                  : activeJob.delayStatus === DelayStatus.AT_RISK
                    ? 'warning'
                    : 'info'
              }
              showIcon
              message={
                activeJob.delayStatus === DelayStatus.DELAYED
                  ? 'Đơn đã quá giờ hẹn lấy hàng'
                  : activeJob.delayStatus === DelayStatus.AT_RISK
                    ? 'Sắp tới giờ hẹn lấy hàng (cảnh báo sắp trễ)'
                    : 'Theo dõi giờ hẹn lấy hàng'
              }
              description={
                activeJob.staffDelayReason
                  ? `Đã giải trình: ${activeJob.staffDelayReason} (+${activeJob.estimatedDelayMinutes ?? 0} phút)`
                  : activeJob.etaAt
                    ? `Dự kiến tới điểm lấy: ${new Date(activeJob.etaAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
                    : undefined
              }
              action={
                <Button
                  size="small"
                  variant="secondary"
                  disabled={isOffline}
                  onClick={() => setIsDelayModalOpen(true)}
                >
                  Giải trình trễ
                </Button>
              }
            />
          )}

          {activeJob.status === JobStatus.COMPLETED ? (
            <div className={styles.completedBanner} role="status">
              <div className={styles.completedHeader}>
                <h3 className={styles.completedTitle}>
                  <CheckCircle2 size={18} aria-hidden="true" />
                  <span>Công việc chuyển trọ đã hoàn tất</span>
                </h3>
                <StatusBadge status={JobStatus.COMPLETED} />
              </div>
              <p className={styles.completedMeta}>
                Nhân viên bàn giao: <strong>{bundle.receipt?.confirmedByName || staffDisplayName || 'Nhân viên'}</strong>
                {bundle.signature ? (
                  <>
                    {' '}· Người ký nhận: <strong>{bundle.signature.signerName}</strong>
                  </>
                ) : null}
                {activeJob.deliveryAt
                  ? ` · Lúc ${new Date(activeJob.deliveryAt).toLocaleTimeString('vi-VN')}`
                  : ''}
              </p>
              <LocalSaveBadge label="Đã lưu biên bản nghiệm thu trên thiết bị" />
            </div>
          ) : null}

          {activeJob.status === JobStatus.ABANDONED ? (
            <div className={styles.abandonedBanner} role="alert">
              <div className={styles.completedHeader}>
                <h3 className={styles.abandonedTitle}>
                  <AlertTriangle size={18} aria-hidden="true" />
                  <span>Công việc đã được đánh dấu bỏ dở</span>
                </h3>
                <StatusBadge status={JobStatus.ABANDONED} />
              </div>
              {activeJob.abandonedReason ? (
                <p className={styles.completedMeta}>
                  Lý do: <strong>{activeJob.abandonedReason}</strong>
                </p>
              ) : null}
            </div>
          ) : null}

          {isLoading ? (
            <Box padding="md">
              <Skeleton active paragraph={{ rows: 4 }} />
            </Box>
          ) : (
            <>
              {step === 1 && (
                <section className={styles.sectionCard}>
                  <h3 className={styles.sectionTitle}>Thông tin điểm lấy &amp; giao</h3>

                  <div className={styles.addressBlock}>
                    <div className={styles.addressRow}>
                      <MapPin size={18} className={styles.addressIcon} aria-hidden="true" />
                      <div>
                        <span className={styles.addressLabel}>Điểm lấy đồ</span>
                        <span className={styles.addressValue}>
                          {activeJob.booking?.pickupAddress || 'Chưa cập nhật điểm lấy'}
                        </span>
                      </div>
                    </div>

                    <div className={styles.addressRow}>
                      <MapPin size={18} className={styles.addressIcon} aria-hidden="true" />
                      <div>
                        <span className={styles.addressLabel}>Điểm giao đồ</span>
                        <span className={styles.addressValue}>
                          {activeJob.booking?.dropoffAddress || 'Chưa cập nhật điểm giao'}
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
              )}

              {step === 2 && (
                <Stack gap="md">
                  {!isExecutionLocked && <InventoryQuickAddForm onAdd={handleAddItem} />}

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
                          onDeleteLocalEvidence={handleDeleteLocalEvidence}
                          onRequestDelete={(it) => setDeletingItem(it)}
                          onUpdateItem={handleUpdateItem}
                          staffNameMap={staffNameMap}
                          disabled={isExecutionLocked}
                        />
                      );
                    })
                  )}

                  {!isExecutionLocked && (
                    <Button
                      htmlType="button"
                      variant="secondary"
                      touchSize="field"
                      onClick={() => handleCapturePhoto(null, EvidenceType.OTHER)}
                      icon={<Camera size={18} aria-hidden="true" />}
                    >
                      Chụp ảnh tổng quan hiện trường
                    </Button>
                  )}

                  {!isExecutionLocked && (
                    <ReconciliationAdjustmentPanel jobId={activeJob.id} isOnline={!isOffline} />
                  )}
                </Stack>
              )}

              {step === 3 && (
                <Stack gap="md">
                  {activeJob.status === JobStatus.IN_TRANSIT ? (
                    <Box padding="md" radius="md" border="default" surface="raised">
                      <Stack gap="sm">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <Navigation size={18} aria-hidden="true" />
                          <strong>Đang trên đường vận chuyển đến điểm giao</strong>
                        </div>
                        <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
                          {activeJob.etaAt
                            ? `Dự kiến đến nơi lúc ${new Date(activeJob.etaAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}. `
                            : ''}
                          Khi tới điểm trả đồ, hãy bấm &quot;Đã tới điểm giao &amp; Kiểm tra&quot; bên dưới để ghi nhận thời điểm đến thực tế và mở danh sách đối chiếu.
                        </p>
                      </Stack>
                    </Box>
                  ) : items.length === 0 ? (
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
                          onDeleteLocalEvidence={handleDeleteLocalEvidence}
                          staffNameMap={staffNameMap}
                          disabled={isExecutionLocked}
                        />
                      );
                    })
                  )}
                </Stack>
              )}

              {step === 4 && !isTerminal && (
                <HandoverSummaryStep
                  items={items}
                  inspections={inspections}
                  evidences={evidences}
                  confirmedByName={
                    staffDisplayName || activeJob.assignedStaff?.displayName || 'Nhân viên hiện trường'
                  }
                  defaultSignerName={
                    activeJob.booking?.dropoffPresence === EndpointPresence.REPRESENTATIVE &&
                    activeJob.booking?.dropoffContact?.name
                      ? activeJob.booking.dropoffContact.name
                      : activeJob.booking?.customer?.displayName || ''
                  }
                  dropoffPresence={activeJob.booking?.dropoffPresence}
                  dropoffContact={activeJob.booking?.dropoffContact ?? null}
                  isOffline={isOffline}
                  conflictCount={conflictOps.length}
                  pendingSyncCount={
                    jobSyncOps.filter(
                      (op) => op.status !== SyncStatus.SYNCED && op.status !== SyncStatus.CONFLICT
                    ).length
                  }
                  teamStats={teamStats}
                  isRefreshingTeam={isRefreshingTeam}
                  onRefreshTeamData={handleRefreshTeamData}
                  onComplete={handleCompleteJob}
                  disabled={isExecutionLocked}
                />
              )}

              {hasOpenIncident && !isTerminal ? (
                <Alert
                  type="warning"
                  showIcon
                  message="Chuyến đang tạm khóa do có sự cố đang chờ xử lý"
                  description={
                    activeJob.activeIncident?.reason
                      ? `Lý do: ${activeJob.activeIncident.reason}. Vui lòng chờ điều phối viên điều phối nhân sự thay thế hoặc hủy chuyến.`
                      : 'Vui lòng chờ điều phối viên điều phối nhân sự thay thế hoặc hủy chuyến.'
                  }
                />
              ) : null}

              {!isTerminal && !hasOpenIncident ? (
                <section
                  className={styles.incidentCard}
                  aria-label="Báo cáo sự cố ngoài hiện trường"
                >
                  <div className={styles.incidentTextGroup}>
                    <span className={styles.incidentTitle}>Gặp sự cố ngoài hiện trường?</span>
                    <span className={styles.incidentDescription}>
                      Báo cáo ngay để điều phối viên thay người (Reassign) hoặc xử lý hủy chuyến.
                    </span>
                  </div>

                  <Button
                    variant="danger"
                    touchSize="field"
                    icon={<ShieldAlert size={18} aria-hidden="true" />}
                    disabled={isOffline}
                    onClick={() => setIsIncidentModalOpen(true)}
                  >
                    Báo cáo sự cố
                  </Button>
                </section>
              ) : null}
            </>
          )}
        </Stack>
      </FieldShell>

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

      <ConfirmDialog
        open={Boolean(softWarning)}
        severity="warning"
        title={softWarning?.title || ''}
        description={softWarning?.description || ''}
        confirmText={softWarning?.confirmText || 'Tiếp tục'}
        cancelText="Quay lại kiểm tra"
        onConfirm={async () => {
          const fn = softWarning?.onConfirm;
          setSoftWarning(null);
          if (fn) await fn();
        }}
        onCancel={() => setSoftWarning(null)}
      />

      <Modal
        title="Báo cáo sự cố ngoài hiện trường"
        open={isIncidentModalOpen}
        onCancel={() => setIsIncidentModalOpen(false)}
        okText="Gửi báo cáo sự cố"
        cancelText="Quay lại"
        okButtonProps={{ danger: true }}
        confirmLoading={isSubmittingIncident}
        onOk={handleReportIncident}
      >
        <Stack gap="sm">
          <Alert
            type="warning"
            showIcon
            message="Tiến độ chuyến sẽ tạm khóa cho tới khi điều phối viên điều người thay thế hoặc chốt hủy chuyến."
          />
          <div>
            <label style={{ fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Loại sự cố
            </label>
            <Input
              value={incidentReason}
              onChange={(e) => setIncidentReason(e.target.value)}
              placeholder="VD: Xe thủng lốp, tai nạn, nhân sự gặp sự cố..."
            />
          </div>
          <div>
            <label style={{ fontWeight: 600, display: 'block', marginBottom: 4 }}>
              Ghi chú chi tiết (không bắt buộc)
            </label>
            <Input.TextArea
              rows={3}
              value={incidentNote}
              onChange={(e) => setIncidentNote(e.target.value)}
              placeholder="Vị trí hiện tại hoặc tình trạng hàng hóa..."
            />
          </div>
        </Stack>
      </Modal>

      <Modal
        title="Giải trình trễ giờ hẹn lấy hàng"
        open={isDelayModalOpen}
        onCancel={() => setIsDelayModalOpen(false)}
        okText="Gửi giải trình"
        cancelText="Đóng"
        confirmLoading={isSubmittingDelay}
        onOk={async () => {
          setIsSubmittingDelay(true);
          const res = await bookingService.submitStaffDelayExplanation(activeJob.id, {
            reason: delayReason,
            estimatedDelayMinutes: delayMinutes,
          });
          setIsSubmittingDelay(false);
          if (res.success) {
            message.success('Đã gửi giải trình trễ lên điều phối viên.');
            setIsDelayModalOpen(false);
          } else {
            message.error(res.error?.message || 'Không thể gửi giải trình trễ.');
          }
        }}
      >
        <Stack gap="sm">
          <div>
            <div style={{ marginBottom: 4, fontWeight: 500 }}>Lý do trễ</div>
            <Select
              style={{ width: '100%' }}
              value={delayReason}
              onChange={(val) => setDelayReason(val)}
              options={STAFF_DELAY_REASONS.map((r) => ({ label: r, value: r }))}
            />
          </div>
          <div>
            <div style={{ marginBottom: 4, fontWeight: 500 }}>Hoặc nhập chi tiết</div>
            <Input
              value={delayReason}
              onChange={(e) => setDelayReason(e.target.value)}
              placeholder="Nhập lý do cụ thể..."
            />
          </div>
          <div>
            <div style={{ marginBottom: 4, fontWeight: 500 }}>Dự kiến trễ thêm (phút)</div>
            <InputNumber
              min={1}
              max={480}
              value={delayMinutes}
              onChange={(val) => setDelayMinutes(typeof val === 'number' ? val : 15)}
              style={{ width: '100%' }}
            />
          </div>
        </Stack>
      </Modal>
    </div>
  );
};
