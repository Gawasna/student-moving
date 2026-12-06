import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Heading, Text, Button, Stack } from '@/design-system';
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
          <Heading level={2} id="service-cta-heading" className={styles.sectionHeading}>
            Sẵn Sàng Chuyển Trọ?
          </Heading>
          <Text variant="secondary" className={styles.ctaDescription}>
            Gửi thông tin để bắt đầu yêu cầu dịch vụ. Nhân viên sẽ liên hệ xác nhận chi tiết lộ trình và chuẩn bị phương tiện phù hợp nhất.
          </Text>
          <div className={styles.ctaActions}>
            <Button
              variant="accent"
              size="large"
              onClick={onNavigateBooking}
              className={styles.primaryCtaButton}
            >
              Đặt Dịch Vụ
            </Button>
            {onNavigatePricing && (
              <Button
                variant="secondary"
                size="large"
                onClick={onNavigatePricing}
                className={styles.secondaryCtaButton}
              >
                <span>Xem Bảng Giá Tham Khảo</span>
                <ArrowRight size={16} aria-hidden="true" />
              </Button>
            )}
          </div>
          <div className={styles.ctaSubtleNote}>
            Có biên bản kiểm kê, chụp ảnh hiện trạng và không phát sinh phụ phí ngoài thỏa thuận.
          </div>
        </Stack>
      </div>
    </section>
  );
};
