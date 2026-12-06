import React, { useState } from 'react';
import { BookingModel, BookingStatus } from '@student-moving/shared';
import { Box, Stack, Inline, Text, Heading, Button, StatusBadge } from '@/design-system';
import { CheckCircle2, Copy, Check, MapPin, Calendar, Box as BoxIcon, Phone, Clock } from 'lucide-react';
import styles from '../CustomerBookingPage.module.css';

export interface BookingSuccessCardProps {
  booking: BookingModel;
  onReset: () => void;
  onNavigateBookings?: () => void;
}

export const BookingSuccessCard: React.FC<BookingSuccessCardProps> = ({
  booking,
  onReset,
  onNavigateBookings,
}) => {
  const [copied, setCopied] = useState(false);

  const handleCopyCode = () => {
    if (booking.id) {
      navigator.clipboard.writeText(booking.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const formattedDate = new Date(booking.preferredTime).toLocaleString('vi-VN', {
    dateStyle: 'full',
    timeStyle: 'short',
  });

  return (
    <Box surface="default" border radius="md" className={styles.successCard}>
      <Stack gap="lg" align="stretch">
        <Stack gap="sm" align="center" className={styles.successHeader}>
          <div className={styles.successIconCircle}>
            <CheckCircle2 size={36} className={styles.successIcon} aria-hidden="true" />
          </div>

          <Heading level={2} className={styles.successTitle}>
            Đặt Dịch Vụ Chuyển Trọ Thành Công
          </Heading>

          <p className={styles.successLead}>
            Yêu cầu của bạn đã được ghi nhận vào hệ thống điều phối xe và nhân viên chuyển trọ sinh viên.
          </p>
        </Stack>

        {/* Booking Code Card */}
        <Box surface="subtle" border radius="md" className={styles.codeBox}>
          <Inline justify="space-between" align="center" wrap className={styles.codeRow}>
            <div className={styles.codeMeta}>
              <span className={styles.captionText}>
                MÃ ĐẶT LỊCH (BOOKING CODE)
              </span>
              <span className={styles.bookingCodeValue}>
                {booking.id}
              </span>
            </div>

            <Inline gap="xs" align="center" wrap>
              <StatusBadge status={booking.status || BookingStatus.CREATED} />
              <Button
                variant="secondary"
                size="small"
                onClick={handleCopyCode}
                className={styles.copyCodeBtn}
                aria-label="Sao chép mã đặt lịch"
                icon={copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              >
                {copied ? 'Đã chép' : 'Sao chép'}
              </Button>
            </Inline>
          </Inline>
        </Box>

        {/* Booking Details Breakdown */}
        <div className={styles.successDetailsGrid}>
          <Box surface="default" border radius="md" className={styles.detailSubCard}>
            <Stack gap="sm">
              <Text weight="semibold" variant="body-sm" className={styles.smallText}>
                Lộ trình chuyển trọ
              </Text>

              <Inline gap="xs" align="flex-start">
                <MapPin size={16} className={styles.routePinIconPickup} aria-hidden="true" />
                <div className={styles.detailContent}>
                  <span className={styles.microText}>
                    Địa chỉ đón (Nơi ở cũ):
                  </span>
                  <Text weight="medium" variant="body-sm" className={styles.detailValueText}>
                    {booking.pickupAddress}
                  </Text>
                </div>
              </Inline>

              <Inline gap="xs" align="flex-start">
                <MapPin size={16} className={styles.routePinIconPickup} aria-hidden="true" />
                <div className={styles.detailContent}>
                  <span className={styles.microText}>
                    Dự toán chi phí di chuyển:
                  </span>
                  <Text weight="semibold" variant="body-sm" className={styles.detailValueText}>
                    {booking.finalPrice != null || booking.estimatedPrice != null
                      ? `${(booking.finalPrice ?? booking.estimatedPrice ?? 0).toLocaleString('vi-VN')}đ (Chặng 1: ${
                          booking.approachDistanceKm && booking.approachDistanceKm > 0
                            ? `${booking.approachDistanceKm} km`
                            : 'Miễn phí'
                        } | Chặng 2: ${booking.transitDistanceKm ?? 0} km)`
                      : 'Chưa có tọa độ bản đồ — Điều phối viên sẽ tính phí và xác nhận lại sau'}
                  </Text>
                </div>
              </Inline>

              <Inline gap="xs" align="flex-start">
                <MapPin size={16} className={styles.routePinIconDropoff} aria-hidden="true" />
                <div className={styles.detailContent}>
                  <span className={styles.microText}>
                    Địa chỉ giao (Nơi ở mới):
                  </span>
                  <Text weight="medium" variant="body-sm" className={styles.detailValueText}>
                    {booking.dropoffAddress}
                  </Text>
                </div>
              </Inline>
            </Stack>
          </Box>

          <Box surface="default" border radius="md" className={styles.detailSubCard}>
            <Stack gap="sm">
              <Text weight="semibold" variant="body-sm" className={styles.smallText}>
                Thông số vận chuyển &amp; Liên hệ
              </Text>

              <Inline gap="xs" align="center" wrap className={styles.detailMetaRow}>
                <BoxIcon size={16} className={styles.detailMetaIcon} aria-hidden="true" />
                <Text variant="body-sm" className={styles.detailValueText}>
                  Khối lượng ước tính:
                </Text>
                <Text weight="semibold" variant="body-sm" className={styles.detailValueText}>
                  {booking.estimatedVolume} m³
                </Text>
              </Inline>

              <Inline gap="xs" align="center" wrap className={styles.detailMetaRow}>
                <Calendar size={16} className={styles.detailMetaIcon} aria-hidden="true" />
                <Text variant="body-sm" className={styles.detailValueText}>
                  Lịch hẹn đón:
                </Text>
                <Text weight="semibold" variant="body-sm" className={styles.detailValueText}>
                  {formattedDate}
                </Text>
              </Inline>

              {booking.customer && (
                <Inline gap="xs" align="center" wrap className={styles.detailMetaRow}>
                  <Phone size={16} className={styles.detailMetaIcon} aria-hidden="true" />
                  <Text variant="body-sm" className={styles.detailValueText}>
                    Điện thoại xác nhận:
                  </Text>
                  <Text weight="semibold" variant="body-sm" className={styles.detailValueText}>
                    {booking.customer.phone}
                  </Text>
                </Inline>
              )}
            </Stack>
          </Box>
        </div>

        {/* Next Steps Guidance */}
        <Box surface="subtle" border radius="md" className={styles.nextStepsBox}>
          <Stack gap="xs">
            <Inline gap="xs" align="center">
              <Clock size={16} className={styles.nextStepsIcon} aria-hidden="true" />
              <span className={styles.nextStepsTitle}>
                Quy trình tiếp theo:
              </span>
            </Inline>
            <ol className={styles.nextStepsList}>
              <li>Điều phối viên sẽ liên hệ qua điện thoại trước giờ hẹn để thẩm định địa hình tiếp cận và chốt phân công xe.</li>
              <li>Bạn vui lòng chuẩn bị đồ đạc và đóng gói sẵn trước thời điểm xe đón tối thiểu 15 phút.</li>
              <li>Khi nhân viên đến, bạn sẽ cùng nhân viên kiểm tra tình trạng đồ và ký xác nhận chuyển giao.</li>
            </ol>
          </Stack>
        </Box>

        <Inline justify="center" gap="md" className={styles.successActions}>
          {onNavigateBookings && (
            <Button
              variant="primary"
              onClick={onNavigateBookings}
              className={styles.successActionBtn}
            >
              Xem danh sách đơn của tôi
            </Button>
          )}
          <Button
            variant={onNavigateBookings ? 'secondary' : 'primary'}
            onClick={onReset}
            className={styles.successActionBtn}
          >
            Tạo Yêu Cầu Chuyển Trọ Khác
          </Button>
        </Inline>
      </Stack>
    </Box>
  );
};
