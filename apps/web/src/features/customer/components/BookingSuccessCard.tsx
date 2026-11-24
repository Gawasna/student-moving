import React, { useState } from 'react';
import { BookingModel } from '@student-moving/shared';
import { Box, Stack, Inline, Text, Heading, Button, StatusBadge } from '@/design-system';
import { CheckCircle2, Copy, Check, MapPin, Calendar, Box as BoxIcon, Phone, Clock } from 'lucide-react';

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
    <Box surface="default" border radius="md" padding="var(--space-6, 24px)">
      <Stack gap="lg" align="stretch">
        <Stack gap="sm" align="center" style={{ textAlign: 'center' }}>
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: 'var(--color-success-subtle, #ecfdf5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <CheckCircle2 size={36} color="var(--color-success, #10b981)" />
          </div>

          <Heading level={2} style={{ color: 'var(--color-text, #0f172a)', margin: 0 }}>
            Đặt Dịch Vụ Chuyển Trọ Thành Công
          </Heading>

          <Text variant="secondary" style={{ maxWidth: 480, fontSize: 'var(--font-size-sm, 14px)' }}>
            Yêu cầu của bạn đã được ghi nhận vào hệ thống điều phối xe và nhân viên chuyển trọ sinh viên.
          </Text>
        </Stack>

        {/* Booking Code Card */}
        <Box
          surface="subtle"
          border
          radius="md"
          padding="var(--space-4, 16px)"
          style={{ background: 'var(--color-surface-subtle, #f8fafc)' }}
        >
          <Inline justify="space-between" align="center" style={{ flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <Text variant="secondary" style={{ fontSize: 'var(--font-size-xs, 12px)' }}>
                MÃ ĐẶT LỊCH (BOOKING CODE)
              </Text>
              <Text
                weight="semibold"
                style={{
                  fontSize: 'var(--font-size-base, 16px)',
                  fontFamily: 'monospace',
                  color: 'var(--color-primary, #2563eb)',
                }}
              >
                {booking.id}
              </Text>
            </div>

            <Inline gap="xs" align="center">
              <StatusBadge status="ACTIVE" label="CREATED (Đã ghi nhận)" />
              <Button
                variant="default"
                size="small"
                onClick={handleCopyCode}
                style={{ minHeight: '36px' }}
                aria-label="Sao chép mã đặt lịch"
              >
                {copied ? (
                  <>
                    <Check size={14} style={{ marginRight: '4px' }} /> Đã chép
                  </>
                ) : (
                  <>
                    <Copy size={14} style={{ marginRight: '4px' }} /> Sao chép
                  </>
                )}
              </Button>
            </Inline>
          </Inline>
        </Box>

        {/* Booking Details Breakdown */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: 'var(--space-4, 16px)',
          }}
        >
          <Box surface="default" border radius="md" padding="var(--space-4, 16px)">
            <Stack gap="sm">
              <Text weight="semibold" style={{ fontSize: 'var(--font-size-sm, 14px)' }}>
                Lộ trình chuyển trọ
              </Text>

              <Inline gap="xs" align="flex-start">
                <MapPin size={16} color="var(--color-primary, #2563eb)" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <Text variant="secondary" style={{ fontSize: '11px' }}>
                    Địa chỉ đón (Nơi ở cũ):
                  </Text>
                  <Text weight="medium" style={{ fontSize: 'var(--font-size-xs, 13px)' }}>
                    {booking.pickupAddress}
                  </Text>
                </div>
              </Inline>

              <Inline gap="xs" align="flex-start">
                <MapPin size={16} color="var(--color-success, #10b981)" style={{ flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <Text variant="secondary" style={{ fontSize: '11px' }}>
                    Địa chỉ giao (Nơi ở mới):
                  </Text>
                  <Text weight="medium" style={{ fontSize: 'var(--font-size-xs, 13px)' }}>
                    {booking.dropoffAddress}
                  </Text>
                </div>
              </Inline>
            </Stack>
          </Box>

          <Box surface="default" border radius="md" padding="var(--space-4, 16px)">
            <Stack gap="sm">
              <Text weight="semibold" style={{ fontSize: 'var(--font-size-sm, 14px)' }}>
                Thông số vận chuyển & Liên hệ
              </Text>

              <Inline gap="xs" align="center">
                <BoxIcon size={16} color="var(--color-text-secondary, #64748b)" />
                <Text variant="secondary" style={{ fontSize: 'var(--font-size-xs, 13px)' }}>
                  Khối lượng ước tính:
                </Text>
                <Text weight="semibold" style={{ fontSize: 'var(--font-size-xs, 13px)' }}>
                  {booking.estimatedVolume} m³
                </Text>
              </Inline>

              <Inline gap="xs" align="center">
                <Calendar size={16} color="var(--color-text-secondary, #64748b)" />
                <Text variant="secondary" style={{ fontSize: 'var(--font-size-xs, 13px)' }}>
                  Lịch hẹn đón:
                </Text>
                <Text weight="semibold" style={{ fontSize: 'var(--font-size-xs, 13px)' }}>
                  {formattedDate}
                </Text>
              </Inline>

              {booking.customer && (
                <Inline gap="xs" align="center">
                  <Phone size={16} color="var(--color-text-secondary, #64748b)" />
                  <Text variant="secondary" style={{ fontSize: 'var(--font-size-xs, 13px)' }}>
                    Điện thoại xác nhận:
                  </Text>
                  <Text weight="semibold" style={{ fontSize: 'var(--font-size-xs, 13px)' }}>
                    {booking.customer.phone}
                  </Text>
                </Inline>
              )}
            </Stack>
          </Box>
        </div>

        {/* Next Steps Guidance */}
        <Box
          surface="subtle"
          border
          radius="md"
          padding="var(--space-4, 16px)"
          style={{
            background: 'var(--color-warning-subtle, #fffbeb)',
            borderColor: 'var(--color-warning-border, #fef3c7)',
          }}
        >
          <Stack gap="xs">
            <Inline gap="xs" align="center">
              <Clock size={16} color="var(--color-warning, #d97706)" />
              <Text weight="semibold" style={{ color: 'var(--color-warning-text, #92400e)', fontSize: 'var(--font-size-sm, 14px)' }}>
                Quy trình tiếp theo:
              </Text>
            </Inline>
            <ol
              style={{
                margin: '4px 0 0 20px',
                padding: 0,
                fontSize: 'var(--font-size-xs, 13px)',
                color: 'var(--color-text-secondary, #475569)',
                lineHeight: 1.6,
              }}
            >
              <li>Điều phối viên sẽ liên hệ qua điện thoại trước giờ hẹn để thẩm định địa hình tiếp cận và chốt phân công xe.</li>
              <li>Bạn vui lòng chuẩn bị đồ đạc và đóng gói sẵn trước thời điểm xe đón tối thiểu 15 phút.</li>
              <li>Khi nhân viên đến, bạn sẽ cùng nhân viên kiểm tra tình trạng đồ và ký xác nhận chuyển giao.</li>
            </ol>
          </Stack>
        </Box>

        <Inline justify="center" gap="md" style={{ paddingTop: 'var(--space-2)', flexWrap: 'wrap' }}>
          {onNavigateBookings && (
            <Button
              variant="primary"
              onClick={onNavigateBookings}
              style={{ minHeight: '44px', minWidth: '200px' }}
            >
              Xem danh sách đơn của tôi
            </Button>
          )}
          <Button
            variant={onNavigateBookings ? 'default' : 'primary'}
            onClick={onReset}
            style={{ minHeight: '44px', minWidth: '180px' }}
          >
            Tạo Yêu Cầu Chuyển Trọ Khác
          </Button>
        </Inline>
      </Stack>
    </Box>
  );
};
