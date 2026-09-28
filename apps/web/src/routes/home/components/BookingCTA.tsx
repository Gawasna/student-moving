import React from 'react';
import {
  Heading,
  Text,
  Button,
  Stack,
  Inline,
} from '@/design-system';
import styles from '../HomePage.module.css';

export interface BookingCTAProps {
  onNavigateBooking: () => void;
  onNavigateServices?: () => void;
}

export const BookingCTA: React.FC<BookingCTAProps> = ({
  onNavigateBooking,
  onNavigateServices,
}) => {
  return (
    <section aria-labelledby="cta-heading">
      <div className={styles.ctaPanel}>
        <Stack gap="md" align="center">
          <Heading level={2} id="cta-heading">
            Bạn Đang Chuẩn Bị Chuyển Phòng Trọ?
          </Heading>
          <Text variant="secondary" style={{ maxWidth: 540, fontSize: 'var(--font-size-body)' }}>
            Gửi thông tin để bắt đầu yêu cầu dịch vụ nhanh chóng và nhận sự hỗ trợ chu đáo từ đội ngũ.
          </Text>
          <div style={{ paddingTop: 'var(--space-2)' }}>
            <Inline gap="sm" wrap align="center">
              <Button
                variant="primary"
                onClick={onNavigateBooking}
                style={{ minWidth: 200, height: 42, fontWeight: 600 }}
              >
                Đặt Dịch Vụ Chuyển Trọ
              </Button>
              {onNavigateServices && (
                <Button
                  variant="default"
                  onClick={onNavigateServices}
                  style={{ height: 42 }}
                >
                  Xem Chi Tiết Dịch Vụ
                </Button>
              )}
            </Inline>
          </div>
          <div className={styles.ctaSubtleNote}>
            Không yêu cầu đặt cọc trước • Xác nhận lịch hẹn trực tiếp qua số điện thoại
          </div>
        </Stack>
      </div>
    </section>
  );
};
