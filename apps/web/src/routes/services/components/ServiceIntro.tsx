import React from 'react';
import {
  Button,
} from '@/design-system';
import styles from '../ServicePage.module.css';

export interface ServiceIntroProps {
  onNavigateBooking: () => void;
  onNavigatePricing?: () => void;
}

export const ServiceIntro: React.FC<ServiceIntroProps> = ({
  onNavigateBooking,
  onNavigatePricing,
}) => {
  return (
    <section aria-labelledby="service-intro-heading">
      <div className={styles.introContainer}>
        {/* Eyebrow / Structural Label */}
        <div className={styles.introEyebrow}>
          <span className={styles.introEyebrowDot} />
          <span>Dịch Vụ</span>
        </div>

        {/* Semantic H1 Focal Point */}
        <h1 id="service-intro-heading" className={styles.introTitle}>
          Dịch Vụ Chuyển Trọ Sinh Viên
        </h1>

        {/* Editorial Lead Description */}
        <p className={styles.introDescription}>
          Chuyển đồ đạc từ nơi ở cũ đến nơi ở mới, với quy trình rõ ràng từ tiếp nhận đến bàn giao. 
          Toàn bộ quá trình được kiểm soát minh bạch qua biên bản kiểm kê danh mục, ảnh chụp hiện trường và chữ ký nghiệm thu thực tế.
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
          {onNavigatePricing && (
            <Button
              variant="default"
              onClick={onNavigatePricing}
              style={{ height: 42 }}
            >
              Xem Bảng Giá →
            </Button>
          )}
        </div>
      </div>
    </section>
  );
};
