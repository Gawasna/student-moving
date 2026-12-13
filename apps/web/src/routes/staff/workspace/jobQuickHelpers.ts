import { JobModel, JobStatus } from '@student-moving/shared';

export type StaffJobFilterGroup = 'ALL' | 'ACTIVE' | 'ASSIGNED' | 'COMPLETED' | 'ABANDONED';

const ACTIVE_STATUS_SET = new Set<string>([
  JobStatus.IN_PROGRESS,
  JobStatus.PICKUP_COMPLETED,
  JobStatus.IN_TRANSIT,
  JobStatus.DELIVERY_INSPECTION,
]);

const COMPLETED_STATUS_SET = new Set<string>([
  JobStatus.COMPLETED,
  JobStatus.CLIENT_CONFIRMED,
  JobStatus.CLOSED,
]);

export function isActiveJobStatus(status: JobStatus | string): boolean {
  return ACTIVE_STATUS_SET.has(status);
}

export function isCompletedJobStatus(status: JobStatus | string): boolean {
  return COMPLETED_STATUS_SET.has(status);
}

export function matchesJobFilterGroup(job: JobModel, group: StaffJobFilterGroup): boolean {
  if (group === 'ALL') return true;
  if (group === 'ACTIVE') return isActiveJobStatus(job.status);
  if (group === 'ASSIGNED') return job.status === JobStatus.ASSIGNED;
  if (group === 'COMPLETED') return isCompletedJobStatus(job.status);
  if (group === 'ABANDONED') return job.status === JobStatus.ABANDONED;
  return true;
}

export function pickPriorityJob(jobs: JobModel[]): JobModel | null {
  const activeJob = jobs.find((job) => isActiveJobStatus(job.status));
  if (activeJob) return activeJob;

  const assignedJobs = jobs
    .filter((job) => job.status === JobStatus.ASSIGNED)
    .sort((a, b) => {
      const timeA = new Date(a.scheduledAt || a.booking?.preferredTime || 0).getTime();
      const timeB = new Date(b.scheduledAt || b.booking?.preferredTime || 0).getTime();
      return timeA - timeB;
    });

  return assignedJobs[0] ?? null;
}

export function getNextStepHint(status: JobStatus | string): string {
  switch (status) {
    case JobStatus.ASSIGNED:
      return 'Chờ check-in tại điểm đón';
    case JobStatus.IN_PROGRESS:
      return 'Đang kiểm kê tại điểm đón';
    case JobStatus.PICKUP_COMPLETED:
      return 'Đã xong điểm đón · Sẵn sàng vận chuyển';
    case JobStatus.IN_TRANSIT:
      return 'Đang vận chuyển đến điểm giao';
    case JobStatus.DELIVERY_INSPECTION:
      return 'Đang kiểm tra bàn giao';
    case JobStatus.COMPLETED:
    case JobStatus.CLIENT_CONFIRMED:
    case JobStatus.CLOSED:
      return 'Đã hoàn tất bàn giao';
    case JobStatus.DISPUTED:
      return 'Đang xử lý khiếu nại hậu kiểm';
    case JobStatus.ABANDONED:
      return 'Công việc đã hủy';
    default:
      return 'Sẵn sàng thực hiện';
  }
}

export function formatJobSchedule(isoString?: string | null): string {
  if (!isoString) return 'Hôm nay';
  try {
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return 'Hôm nay';
    const timePart = date.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
    const datePart = date.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
    return `${timePart} · ${datePart}`;
  } catch {
    return 'Hôm nay';
  }
}

export function buildDirectionsUrl(
  lat?: number | null,
  lng?: number | null,
  address?: string | null
): string | null {
  if (typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)) {
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  }
  const trimmed = address?.trim();
  if (!trimmed) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(trimmed)}`;
}

export function getPrimaryDestination(job: JobModel): {
  label: string;
  address: string;
  directionsUrl: string | null;
} {
  const isDeliveryPhase =
    job.status === JobStatus.PICKUP_COMPLETED ||
    job.status === JobStatus.IN_TRANSIT ||
    job.status === JobStatus.DELIVERY_INSPECTION;

  if (isDeliveryPhase) {
    const address = job.booking?.dropoffAddress || 'Chưa cập nhật địa chỉ giao';
    return {
      label: 'Điểm giao',
      address,
      directionsUrl: buildDirectionsUrl(
        job.booking?.dropoffLat,
        job.booking?.dropoffLng,
        job.booking?.dropoffAddress
      ),
    };
  }

  const address = job.booking?.pickupAddress || 'Chưa cập nhật địa chỉ đón';
  return {
    label: 'Điểm đón',
    address,
    directionsUrl: buildDirectionsUrl(
      job.booking?.pickupLat,
      job.booking?.pickupLng,
      job.booking?.pickupAddress
    ),
  };
}
