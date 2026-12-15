import React, { useEffect, useState } from 'react';
import { Alert, message } from 'antd';
import {
  ArrowLeft,
  Banknote,
  Calendar,
  Clock,
  MapPin,
  Package,
  Phone,
  Truck,
  User,
} from 'lucide-react';
import { CustomerBookingDetailDto, DelayStatus } from '@student-moving/shared';
import {
  Button,
  ErrorState,
  Heading,
  Inline,
  LoadingState,
  OfflineBanner,
  PageHeader,
  PageShell,
  Stack,
  StatusBadge,
  Text,
} from '@/design-system';
import { bookingService } from '../../services/booking.service';
import { BookingDocumentSheet } from '../../features/booking-document/BookingDocumentSheet';
import { BookingTimeline } from './components/BookingTimeline';
import { CancelBookingModal } from './components/CancelBookingModal';
import { CompletionReceiptCard } from './components/CompletionReceiptCard';
import { CustomerChecklistCard } from './components/CustomerChecklistCard';
import { CustomerDisputeCard } from './components/CustomerDisputeCard';
import { CustomerPriceAdjustmentsCard } from './components/CustomerPriceAdjustmentsCard';
import styles from './BookingsPage.module.css';

export interface BookingDetailPageProps {
  bookingId: string;
  isOffline: boolean;
  onBack: () => void;
  onUnauthorized: () => void;
}

export const BookingDetailPage: React.FC<BookingDetailPageProps> = ({
  bookingId,
  isOffline,
  onBack,
  onUnauthorized,
}) => {
  const [booking, setBooking] = useState<CustomerBookingDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorState, setErrorState] = useState<{
    message: string;
    isAccessOrNotFound: boolean;
  } | null>(null);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [isDocSheetOpen, setIsDocSheetOpen] = useState(false);
  const [isConfirming, setIsConfirming] = useState(false);
  const [isReportingDelay, setIsReportingDelay] = useState(false);

  const loadDetail = async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) {
      setIsLoading(true);
      setErrorState(null);
    }

    const res = await bookingService.getBookingDetail(bookingId);
    if (!opts?.silent) {
      setIsLoading(false);
    }

    if (res.success && res.data) {
      setBooking(res.data);
      return;
    }

    if (res.error?.unauthorized) {
      onUnauthorized();
      return;
    }

    if (opts?.silent) return;

    const isAccessOrNotFound =
      res.error?.statusCode === 403 ||
      res.error?.statusCode === 404 ||
      res.error?.code === 'FORBIDDEN' ||
      res.error?.code === 'NOT_FOUND';

    setErrorState({
      message: res.error?.message || 'Không thể tải thông tin chi tiết đơn đặt lịch.',
      isAccessOrNotFound,
    });
  };

  useEffect(() => {
    loadDetail();
  }, [bookingId]);

  useEffect(() => {
    const handleUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<{ bookingId?: string }>).detail;
      if (!detail?.bookingId || detail.bookingId === bookingId) {
        void loadDetail({ silent: true });
      }
    };
    window.addEventListener('booking:updated', handleUpdated);
    window.addEventListener('focus', handleUpdated);
    return () => {
      window.removeEventListener('booking:updated', handleUpdated);
      window.removeEventListener('focus', handleUpdated);
    };
  }, [bookingId]);

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString('vi-VN', {
      dateStyle: 'full',
      timeStyle: 'short',
    });

  const canCancel =
    booking &&
    (booking.status === 'CREATED' ||
      booking.status === 'PENDING_CUSTOMER_CONFIRM' ||
      booking.status === 'CONFIRMED');
  const canEditDocument =
    booking && booking.status !== 'CONVERTED' && booking.status !== 'CANCELLED';
  const isPendingCustomerConfirm = booking?.status === 'PENDING_CUSTOMER_CONFIRM';
  const isConvertedActive =
    booking &&
    booking.status === 'CONVERTED' &&
    booking.tracking.phase !== 'COMPLETED';
  const canReportDelay = Boolean(
    booking &&
      booking.status === 'CONVERTED' &&
      (booking.tracking.jobStatus === 'ASSIGNED' || booking.tracking.jobStatus === 'IN_PROGRESS') &&
      !booking.tracking.pickupCheckinAt &&
      booking.tracking.scheduledAt &&
      Date.now() >= new Date(booking.tracking.scheduledAt).getTime(),
  );
  const etaLabel = booking?.tracking.etaAt
    ? new Date(booking.tracking.etaAt).toLocaleTimeString('vi-VN', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  return (
    <PageShell maxWidth={960}>
      <OfflineBanner
        isOffline={isOffline}
        message="Bạn đang ngoại tuyến. Dữ liệu trạng thái đơn cần kết nối mạng để làm mới."
      />

      <PageHeader
        title={booking ? `Chi tiết đơn #${booking.id.slice(0, 8)}` : 'Chi tiết đơn đặt lịch'}
        description="Theo dõi trạng thái xử lý thực tế và thông tin nhân viên phụ trách."
        actions={
          <Button
            variant="secondary"
            onClick={onBack}
            className={styles.touchButton}
            icon={<ArrowLeft size={16} aria-hidden="true" />}
          >
            Quay lại danh sách
          </Button>
        }
      />

      {isLoading ? (
        <LoadingState type="skeleton" rows={6} />
      ) : errorState ? (
        <Stack gap="md">
          <ErrorState
            title={
              errorState.isAccessOrNotFound
                ? 'Không thể truy cập đơn đặt lịch'
                : 'Lỗi tải thông tin đơn'
            }
            message={errorState.message}
            onRetry={errorState.isAccessOrNotFound ? undefined : loadDetail}
          />
          <div>
            <Button variant="primary" onClick={onBack} className={styles.touchButton}>
              Quay lại danh sách đơn
            </Button>
          </div>
        </Stack>
      ) : booking ? (
        <div className={styles.detailGrid}>
          {/* Left Column: Timeline & Route Details */}
          <Stack gap="md">
            <div className={styles.sectionCard}>
              <Stack gap="md">
                <Inline justify="space-between" align="center" className={styles.timelineHeader}>
                  <Heading level={3} className={styles.cardTitle}>
                    Tiến trình thực hiện
                  </Heading>
                  <StatusBadge status={booking.tracking.phase} label={booking.tracking.phaseLabel} />
                </Inline>

                <BookingTimeline
                  tracking={booking.tracking}
                  createdAt={booking.createdAt}
                  cancelledAt={booking.cancelledAt}
                  cancellationReason={booking.cancellationReason}
                />

                {etaLabel && isConvertedActive && (
                  <Inline gap="xs" align="center">
                    <Clock size={15} className={styles.metaIcon} aria-hidden="true" />
                    <Text variant="secondary">
                      {booking.tracking.phase === 'IN_TRANSIT'
                        ? 'Dự kiến tới điểm giao:'
                        : 'Dự kiến tới điểm lấy:'}
                    </Text>
                    <Text weight="semibold">{etaLabel}</Text>
                  </Inline>
                )}

                {booking.tracking.delayStatus === DelayStatus.DELAYED && (
                  <Alert
                    type="warning"
                    showIcon
                    message="Chuyến xe đang bị trễ so với lịch hẹn"
                    description={
                      booking.tracking.coordinatorNotifiedCustomerAt && booking.tracking.staffDelayReason
                        ? `Lý do: ${booking.tracking.staffDelayReason}${etaLabel ? ` — Dự kiến mới: ${etaLabel}` : ''}`
                        : 'Điều phối viên đang kiểm tra và sẽ cập nhật lại thời gian cụ thể cho bạn.'
                    }
                  />
                )}
              </Stack>
            </div>

            {booking.tracking.phase === 'COMPLETED' &&
              booking.tracking.completionReceipt && (
                <CompletionReceiptCard receipt={booking.tracking.completionReceipt} />
              )}

            {booking.tracking.jobId && (
              <CustomerDisputeCard
                jobId={booking.tracking.jobId}
                jobStatus={booking.tracking.jobStatus}
                items={booking.checklist?.items}
                disputes={booking.disputes}
                isOffline={isOffline}
                onUpdated={() => void loadDetail()}
                onUnauthorized={onUnauthorized}
              />
            )}

            {booking.adjustments && booking.adjustments.length > 0 && (
              <CustomerPriceAdjustmentsCard
                bookingId={booking.id}
                adjustments={booking.adjustments}
                settlement={booking.settlement}
                onUpdated={() => void loadDetail()}
              />
            )}

            {booking.checklist && <CustomerChecklistCard checklist={booking.checklist} />}

            <div className={styles.sectionCard}>
              <Stack gap="sm">
                <Heading level={3} className={styles.cardTitle}>
                  Thông tin lộ trình &amp; đồ đạc
                </Heading>

                <div className={styles.infoRow}>
                  <Inline gap="xs" align="center">
                    <MapPin size={15} className={styles.pinIconPrimary} aria-hidden="true" />
                    <Text variant="secondary">Điểm lấy đồ</Text>
                  </Inline>
                  <Text weight="medium" className={styles.infoValueRight}>
                    {booking.pickupAddress}
                  </Text>
                </div>

                <div className={styles.infoRow}>
                  <Inline gap="xs" align="center">
                    <MapPin size={15} className={styles.pinIconSuccess} aria-hidden="true" />
                    <Text variant="secondary">Điểm trả đồ</Text>
                  </Inline>
                  <Text weight="medium" className={styles.infoValueRight}>
                    {booking.dropoffAddress}
                  </Text>
                </div>

                <div className={styles.infoRow}>
                  <Inline gap="xs" align="center">
                    <Calendar size={15} className={styles.metaIcon} aria-hidden="true" />
                    <Text variant="secondary">Thời gian hẹn</Text>
                  </Inline>
                  <Text weight="semibold">{formatDate(booking.preferredTime)}</Text>
                </div>

                <div className={styles.infoRow}>
                  <Inline gap="xs" align="center">
                    <Package size={15} className={styles.metaIcon} aria-hidden="true" />
                    <Text variant="secondary">Khối lượng ước tính</Text>
                  </Inline>
                  <Text weight="semibold">{booking.estimatedVolume} m³</Text>
                </div>

                <div className={styles.infoRow}>
                  <Inline gap="xs" align="center">
                    <Banknote size={15} className={styles.metaIcon} aria-hidden="true" />
                    <Text variant="secondary">
                      {booking.finalPrice != null ? 'Chi phí đã chốt' : 'Dự toán chi phí'}
                    </Text>
                  </Inline>
                  <Text weight="semibold" className={styles.infoValueRight}>
                    {booking.finalPrice != null || booking.estimatedPrice != null
                      ? `${(booking.finalPrice ?? booking.estimatedPrice ?? 0).toLocaleString('vi-VN')}đ (Chặng 1: ${
                          booking.approachDistanceKm && booking.approachDistanceKm > 0
                            ? `${booking.approachDistanceKm} km`
                            : 'Miễn phí'
                        } | Chặng 2: ${booking.transitDistanceKm ?? 0} km)`
                      : 'Chưa có tọa độ bản đồ — Điều phối viên sẽ tính phí và xác nhận lại sau'}
                  </Text>
                </div>

                {booking.pricingNote && (
                  <div className={styles.infoRow}>
                    <Text variant="secondary">Ghi chú báo giá</Text>
                    <Text weight="medium" className={styles.infoValueRight}>
                      {booking.pricingNote}
                    </Text>
                  </div>
                )}
              </Stack>
            </div>
          </Stack>

          {/* Right Column: Assigned Staff & Safe Actions */}
          <Stack gap="md">
            <div className={styles.staffCard}>
              <Stack gap="sm">
                <Inline gap="xs" align="center">
                  <Truck size={18} className={styles.pinIconPrimary} aria-hidden="true" />
                  <Heading level={3} className={styles.cardTitle}>
                    Phân bổ vận chuyển
                  </Heading>
                </Inline>

                {(() => {
                  const staffMembers =
                    booking.tracking.assignedStaffList && booking.tracking.assignedStaffList.length > 0
                      ? booking.tracking.assignedStaffList
                      : booking.tracking.assignedStaff
                        ? [
                            {
                              id: 'primary',
                              displayName: booking.tracking.assignedStaff.displayName,
                              phone: booking.tracking.assignedStaff.phone,
                            },
                          ]
                        : [];
                  if (staffMembers.length === 0) {
                    return (
                      <Text variant="secondary" className={styles.smallText}>
                        Điều phối viên đang sắp xếp xe và nhân viên phù hợp với lịch hẹn của bạn.
                      </Text>
                    );
                  }
                  return (
                    <Stack gap="sm">
                      {staffMembers.map((member) => (
                        <Stack key={member.id} gap="xs">
                          <Inline gap="xs" align="center">
                            <User size={15} className={styles.metaIcon} aria-hidden="true" />
                            <Text weight="semibold">{member.displayName}</Text>
                          </Inline>
                          <Inline gap="xs" align="center">
                            <Phone size={15} className={styles.pinIconPrimary} aria-hidden="true" />
                            <a href={`tel:${member.phone}`} className={styles.staffPhoneLink}>
                              {member.phone}
                            </a>
                          </Inline>
                        </Stack>
                      ))}
                      <Text variant="secondary" className={styles.captionText}>
                        Tổng đài hỗ trợ: <a href="tel:19001234">1900 1234</a>
                      </Text>
                    </Stack>
                  );
                })()}
              </Stack>
            </div>

            <div className={styles.sectionCard}>
              <Stack gap="sm">
                <Heading level={3} className={styles.cardTitle}>
                  Thao tác đơn hàng
                </Heading>

                {isPendingCustomerConfirm && (
                  <Alert
                    type="warning"
                    showIcon
                    message="Điều phối viên đã gửi tờ đơn chờ bạn xác nhận"
                    description="Vui lòng kiểm tra thông tin lộ trình & báo giá. Bạn có thể xác nhận chốt đơn hoặc tự chỉnh sửa lại."
                  />
                )}

                {isPendingCustomerConfirm && (
                  <Button
                    variant="accent"
                    loading={isConfirming}
                    disabled={isOffline || isConfirming}
                    onClick={async () => {
                      setIsConfirming(true);
                      const res = await bookingService.confirmBookingDocument(booking.id, undefined, 'customer');
                      setIsConfirming(false);
                      if (res.error?.unauthorized) {
                        onUnauthorized();
                        return;
                      }
                      if (res.success) {
                        loadDetail();
                      }
                    }}
                    className={styles.cancelButton}
                  >
                    Xác nhận chốt đơn
                  </Button>
                )}

                {canEditDocument && (
                  <Button
                    variant="secondary"
                    disabled={isOffline}
                    onClick={() => setIsDocSheetOpen(true)}
                    className={styles.cancelButton}
                  >
                    Mở &amp; Sửa tờ đơn
                  </Button>
                )}

                {isConvertedActive && (
                  <Alert
                    type="info"
                    showIcon
                    message="Không thể tự hủy trực tuyến"
                    description="Đơn chuyển trọ đã được điều phối nhân viên. Vui lòng liên hệ tổng đài để được hỗ trợ điều chỉnh"
                  />
                )}

                {canReportDelay && (
                  <Button
                    variant="secondary"
                    loading={isReportingDelay}
                    disabled={isOffline || isReportingDelay}
                    onClick={async () => {
                      setIsReportingDelay(true);
                      const res = await bookingService.reportCustomerDelay(booking.id);
                      setIsReportingDelay(false);
                      if (res.error?.unauthorized) {
                        onUnauthorized();
                        return;
                      }
                      if (res.success) {
                        message.success('Đã gửi thông báo chưa thấy xe tới điều phối viên.');
                        void loadDetail();
                      } else {
                        message.error(res.error?.message || 'Không thể gửi báo trễ.');
                      }
                    }}
                    className={styles.cancelButton}
                  >
                    {booking.tracking.customerDelayReportedAt
                      ? 'Nhắc lại: Chưa thấy xe tới'
                      : 'Báo xe chưa tới / Báo trễ'}
                  </Button>
                )}

                {canCancel && (
                  <div className={styles.dangerSection}>
                    <Text variant="secondary" className={styles.smallText}>
                      Bạn có thể hủy lịch miễn phí trước khi đơn được điều phối nhân viên hiện trường.
                    </Text>
                    <Button
                      variant="danger"
                      onClick={() => setIsCancelModalOpen(true)}
                      disabled={isOffline}
                      className={styles.cancelButton}
                    >
                      Hủy lịch đặt
                    </Button>
                    {isOffline && (
                      <span className={styles.offlineCancelHint}>
                        Cần kết nối mạng để thực hiện hủy lịch đặt.
                      </span>
                    )}
                  </div>
                )}

                {booking.status === 'CANCELLED' && (
                  <Text variant="secondary" className={styles.smallText}>
                    Đơn này đã được hủy. Bạn có thể tạo lịch đặt mới bất cứ lúc nào.
                  </Text>
                )}

                {booking.tracking.phase === 'COMPLETED' && (
                  <Text variant="secondary" className={styles.smallText}>
                    Chuyến chuyển trọ đã hoàn tất thành công. Cảm ơn bạn đã sử dụng Student Moving.
                  </Text>
                )}
              </Stack>
            </div>
          </Stack>
        </div>
      ) : null}

      {booking && (
        <CancelBookingModal
          open={isCancelModalOpen}
          bookingId={booking.id}
          isOffline={isOffline}
          onClose={() => setIsCancelModalOpen(false)}
          onSuccess={() => {
            setIsCancelModalOpen(false);
            loadDetail();
          }}
          onUnauthorized={onUnauthorized}
        />
      )}

      {booking && (
        <BookingDocumentSheet
          open={isDocSheetOpen}
          actorRole="customer"
          bookingId={booking.id}
          onClose={() => setIsDocSheetOpen(false)}
          onSaved={() => {
            setIsDocSheetOpen(false);
            loadDetail();
          }}
          onUnauthorized={onUnauthorized}
        />
      )}
    </PageShell>
  );
};
