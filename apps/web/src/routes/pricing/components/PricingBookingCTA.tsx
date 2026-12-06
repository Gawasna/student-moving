import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { Heading, Text, Button, Stack } from '@/design-system';
import styles from '../PricingPage.module.css';

export interface PricingBookingCTAProps {
  onNavigateBooking: () => void;
  onNavigateServices?: () => void;
}

export const PricingBookingCTA: React.FC<PricingBookingCTAProps> = ({
  onNavigateBooking,
  onNavigateServices,
}) => {
  return (
    <section aria-labelledby="pricing-cta-heading">
      <div className={styles.ctaPanel}>
        <Stack gap="md" align="center">
          <Heading level={2} id="pricing-cta-heading" className={styles.sectionHeading}>
            Bạn Đã Tham Khảo Mức Chi Phí?
          </Heading>
          <Text variant="secondary" className={styles.ctaDescription}>
            Gửi thông tin yêu cầu để bắt đầu quá trình tiếp nhận. Nhân viên sẽ liên hệ xác nhận chi tiết lộ trình và báo mức cước tối ưu nhất.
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
            {onNavigateServices && (
              <Button
                variant="secondary"
                size="large"
                onClick={onNavigateServices}
                className={styles.secondaryCtaButton}
              >
                <ArrowLeft size={16} aria-hidden="true" />
                <span>Xem Chi Tiết Dịch Vụ</span>
              </Button>
            )}
          </div>
          <div className={styles.ctaSubtleNote}>
            Không yêu cầu đặt cọc trước; nghiệm thu và thanh toán trực tiếp khi nhận đủ đồ.
          </div>
        </Stack>
      </div>
    </section>
  );
};
