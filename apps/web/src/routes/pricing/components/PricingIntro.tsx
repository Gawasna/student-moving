import React from 'react';
import {
  Button,
} from '@/design-system';
import styles from '../PricingPage.module.css';

export interface PricingIntroProps {
  onNavigateBooking: () => void;
  onNavigateServices?: () => void;
}

export const PricingIntro: React.FC<PricingIntroProps> = ({
  onNavigateBooking,
  onNavigateServices,
}) => {
  return (
    <section aria-labelledby="pricing-intro-heading">
      <div className={styles.introContainer}>
        {/* Eyebrow / Structural Label */}
        <div className={styles.introEyebrow}>
          <span className={styles.introEyebrowDot} />
          <span>Bảng Giá</span>
        </div>

        {/* Semantic H1 Focal Point */}
        <h1 id="pricing-intro-heading" className={styles.introTitle}>
          Chi Phí Dịch Vụ Chuyển Trọ Sinh Viên
        </h1>

        {/* Editorial Lead Description */}
        <p className={styles.introDescription}>
          Chi phí dịch vụ được xác định dựa trên thông tin thực tế của yêu cầu (khoảng cách di chuyển, khối lượng đồ đạc, điều kiện tiếp cận hiện trường) 
          và được xác nhận minh bạch trong quá trình tiếp nhận trước khi nhân viên xuất phát.
        </p>

        {/* Directional Action Triggers */}
        <div className={styles.introActions}>
          <Button
            variant="primary"
            onClick={onNavigateBooking}
            style={{ minWidth: 140, height: 42, fontWeight: 600 }}
          >
            Đặt Dịch Vụ
          </Button>
          {onNavigateServices && (
            <Button
              variant="default"
              onClick={onNavigateServices}
              style={{ height: 42 }}
            >
              ← Xem Dịch Vụ
            </Button>
          )}
        </div>
      </div>
    </section>
  );
};
