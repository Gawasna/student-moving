import React from 'react';
import {
  Heading,
  Text,
  Button,
  Stack,
} from '@/design-system';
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
          <Heading level={2} id="pricing-cta-heading" style={{ margin: 0 }}>
            Bạn Đã Tham Khảo Mức Chi Phí?
          </Heading>
          <Text variant="secondary" style={{ maxWidth: 540, fontSize: 'var(--font-size-body)', lineHeight: 1.5 }}>
            Gửi thông tin yêu cầu để bắt đầu quá trình tiếp nhận. Nhân viên sẽ liên hệ xác nhận chi tiết lộ trình và báo mức cước tối ưu nhất.
          </Text>
          <div className={styles.ctaActions}>
            <Button
              variant="primary"
              onClick={onNavigateBooking}
              style={{ minWidth: 160, height: 42, fontWeight: 600 }}
            >
              Đặt Dịch Vụ
            </Button>
            {onNavigateServices && (
              <Button
                variant="default"
                onClick={onNavigateServices}
                style={{ height: 42 }}
              >
                ← Xem Chi Tiết Dịch Vụ
              </Button>
            )}
          </div>
          <div className={styles.ctaSubtleNote}>
            Không yêu cầu đặt cọc trước • Nghiệm thu thanh toán trực tiếp khi nhận đủ đồ
          </div>
        </Stack>
      </div>
    </section>
  );
};
