import React, { useEffect, useState } from 'react';
import { Calendar, MapPin, Package, Plus, ArrowRight } from 'lucide-react';
import { CustomerBookingDetailDto } from '@student-moving/shared';
import {
  Button,
  EmptyState,
  ErrorState,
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
import styles from './BookingsPage.module.css';

export type BookingFilterKey = 'ALL' | 'ACTIVE' | 'COMPLETED' | 'CANCELLED';

export interface MyBookingsPageProps {
  isOffline: boolean;
  onSelectBooking: (id: string) => void;
  onNavigateCreateBooking: () => void;
  onUnauthorized: () => void;
}

function getCustomerStatusBadge(booking: CustomerBookingDetailDto): { status: string; label: string } {
  if (booking.status === 'CANCELLED') {
    return { status: 'CANCELLED', label: 'Đã hủy' };
  }
  if (booking.tracking.phase === 'COMPLETED') {
    return { status: 'COMPLETED', label: 'Hoàn tất' };
  }
  if (booking.status === 'CONVERTED') {
    return { status: 'CONVERTED', label: 'Đang triển khai' };
  }
  if (booking.status === 'PENDING_CUSTOMER_CONFIRM') {
    return { status: 'PENDING_CUSTOMER_CONFIRM', label: 'Chờ bạn xác nhận' };
  }
  if (booking.status === 'CONFIRMED') {
    return { status: 'CONFIRMED', label: 'Đã xác nhận' };
  }
  return { status: 'CREATED', label: 'Chờ điều phối' };
}

export const MyBookingsPage: React.FC<MyBookingsPageProps> = ({
  isOffline,
  onSelectBooking,
  onNavigateCreateBooking,
  onUnauthorized,
}) => {
  const [bookings, setBookings] = useState<CustomerBookingDetailDto[]>([]);
  const [filter, setFilter] = useState<BookingFilterKey>('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadBookings = async (opts?: { silent?: boolean }) => {
    if (!opts?.silent) {
      setIsLoading(true);
      setErrorMessage(null);
    }

    const res = await bookingService.listMyBookings();
    if (!opts?.silent) {
      setIsLoading(false);
    }

    if (res.success && res.data) {
      setBookings(res.data);
      return;
    }

    if (res.error?.unauthorized) {
      onUnauthorized();
      return;
    }

    if (!opts?.silent) {
      setErrorMessage(res.error?.message || 'Không thể tải danh sách đơn đặt lịch.');
    }
  };

  useEffect(() => {
    loadBookings();
  }, []);

  useEffect(() => {
    const handleRefresh = () => {
      void loadBookings({ silent: true });
    };
    window.addEventListener('booking:updated', handleRefresh);
    window.addEventListener('focus', handleRefresh);
    return () => {
      window.removeEventListener('booking:updated', handleRefresh);
      window.removeEventListener('focus', handleRefresh);
    };
  }, []);

  const filteredBookings = bookings.filter((b) => {
    if (filter === 'ALL') return true;
    if (filter === 'CANCELLED') return b.status === 'CANCELLED';
    if (filter === 'COMPLETED') return b.tracking.phase === 'COMPLETED';
    return b.status !== 'CANCELLED' && b.tracking.phase !== 'COMPLETED';
  });

  const filters: Array<{ key: BookingFilterKey; label: string }> = [
    { key: 'ALL', label: 'Tất cả' },
    { key: 'ACTIVE', label: 'Đang xử lý' },
    { key: 'COMPLETED', label: 'Đã hoàn thành' },
    { key: 'CANCELLED', label: 'Đã hủy' },
  ];

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString('vi-VN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

  return (
    <PageShell maxWidth={920}>
      <OfflineBanner
        isOffline={isOffline}
        message="Bạn đang ngoại tuyến. Vui lòng kết nối Internet để cập nhật trạng thái đơn chuyển trọ mới nhất."
      />

      <PageHeader
        title="Đơn Chuyển Trọ Của Tôi"
        description="Theo dõi tiến trình điều phối, thời gian vận chuyển và kiểm tra biên bản nghiệm thu các lịch đặt."
        actions={
          <Button
            variant="accent"
            onClick={onNavigateCreateBooking}
            className={styles.touchButton}
            icon={<Plus size={16} aria-hidden="true" />}
          >
            Đặt chuyển trọ mới
          </Button>
        }
      />

      <div className={styles.filterBar} role="tablist" aria-label="Bộ lọc trạng thái đơn">
        {filters.map((item) => (
          <Button
            key={item.key}
            variant={filter === item.key ? 'primary' : 'secondary'}
            onClick={() => setFilter(item.key)}
            className={styles.filterButton}
            role="tab"
            aria-selected={filter === item.key}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {isLoading ? (
        <Stack gap="md">
          <LoadingState type="skeleton" rows={4} />
          <LoadingState type="skeleton" rows={3} />
        </Stack>
      ) : errorMessage ? (
        <ErrorState
          title="Không thể tải danh sách đơn"
          message={errorMessage}
          onRetry={loadBookings}
        />
      ) : bookings.length === 0 ? (
        <EmptyState
          title="Bạn chưa có lịch chuyển trọ nào"
          description="Tạo yêu cầu đặt xe chuyển trọ đầu tiên để được điều phối viên liên hệ xác nhận nhanh chóng."
          action={
            <Button
              variant="accent"
              onClick={onNavigateCreateBooking}
              className={styles.touchButton}
            >
              Đặt chuyển trọ ngay
            </Button>
          }
        />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          title="Không có đơn nào trong mục này"
          description="Thử chuyển sang bộ lọc khác để xem các yêu cầu chuyển trọ của bạn."
          action={
            <Button
              variant="secondary"
              onClick={() => setFilter('ALL')}
              className={styles.touchButton}
            >
              Xem tất cả đơn
            </Button>
          }
        />
      ) : (
        <div className={styles.bookingList}>
          {filteredBookings.map((booking) => {
            const badge = getCustomerStatusBadge(booking);
            return (
              <article key={booking.id} className={styles.bookingCard}>
                <div className={styles.bookingCardHeader}>
                  <Inline gap="sm" align="center">
                    <Text variant="secondary" className={styles.captionText}>
                      Mã đơn:
                    </Text>
                    <span className={styles.bookingCode}>#{booking.id.slice(0, 8)}</span>
                  </Inline>
                  <StatusBadge status={badge.status} label={badge.label} />
                </div>

                <div className={styles.addressBlock}>
                  <div className={styles.addressRow}>
                    <MapPin size={16} className={styles.pinIconPrimary} aria-hidden="true" />
                    <div>
                      <Text variant="secondary" className={styles.addressLabel}>
                        Điểm lấy đồ
                      </Text>
                      <Text weight="medium">{booking.pickupAddress}</Text>
                    </div>
                  </div>
                  <div className={styles.addressRow}>
                    <MapPin size={16} className={styles.pinIconSuccess} aria-hidden="true" />
                    <div>
                      <Text variant="secondary" className={styles.addressLabel}>
                        Điểm trả đồ
                      </Text>
                      <Text weight="medium">{booking.dropoffAddress}</Text>
                    </div>
                  </div>
                </div>

                <div className={styles.bookingMetaGrid}>
                  <Inline gap="xs" align="center">
                    <Calendar size={15} className={styles.metaIcon} aria-hidden="true" />
                    <Text variant="secondary" className={styles.smallText}>
                      Giờ hẹn: <strong>{formatDate(booking.preferredTime)}</strong>
                    </Text>
                  </Inline>
                  <Inline gap="xs" align="center">
                    <Package size={15} className={styles.metaIcon} aria-hidden="true" />
                    <Text variant="secondary" className={styles.smallText}>
                      Khối lượng ước tính: <strong>{booking.estimatedVolume} m³</strong>
                    </Text>
                  </Inline>
                </div>

                <div className={styles.bookingCardFooter}>
                  <Text variant="secondary" className={styles.smallText}>
                    Tiến trình: <strong>{booking.tracking.phaseLabel}</strong>
                  </Text>
                  <Button
                    variant="secondary"
                    onClick={() => onSelectBooking(booking.id)}
                    className={styles.detailButton}
                  >
                    <span>Xem chi tiết</span>
                    <ArrowRight size={15} aria-hidden="true" />
                  </Button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </PageShell>
  );
};
