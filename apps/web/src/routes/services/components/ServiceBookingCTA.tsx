import React from 'react';
import {
  Heading,
  Text,
  Button,
  Stack,
} from '@/design-system';
import styles from '../ServicePage.module.css';

export interface ServiceBookingCTAProps {
  onNavigateBooking: () => void;
  onNavigatePricing?: () => void;
}

export const ServiceBookingCTA: React.FC<ServiceBookingCTAProps> = ({
  onNavigateBooking,
  onNavigatePricing,
}) => {
  return (
    <section aria-labelledby="service-cta-heading">
      <div className={styles.ctaPanel}>
        <Stack gap="md" align="center">
          <Heading level={2} id="service-cta-heading" style={{ margin: 0 }}>
            Sẵn Sàng Chuyển Trọ?
          </Heading>
          <Text variant="secondary" style={{ maxWidth: 540, fontSize: 'var(--font-size-body)', lineHeight: 1.5 }}>
            Gửi thông tin để bắt đầu yêu cầu dịch vụ. Nhân viên sẽ liên hệ xác nhận chi tiết lộ trình và chuẩn bị phương tiện phù hợp nhất.
          </Text>
          <div className={styles.ctaActions}>
            <Button
              variant="primary"
              onClick={onNavigateBooking}
              style={{ minWidth: 160, height: 42, fontWeight: 600 }}
            >
              Đặt Dịch Vụ
            </Button>
            {onNavigatePricing && (
              <Button
                variant="default"
                onClick={onNavigatePricing}
                style={{ height: 42 }}
              >
                Xem Bảng Giá Tham Khảo →
              </Button>
            )}
          </div>
          <div className={styles.ctaSubtleNote}>
            Biên bản kiểm kê thực địa • Chụp ảnh hiện trường • Không phụ phí ẩn ngoài thỏa thuận
          </div>
        </Stack>
      </div>
    </section>
  );
};
