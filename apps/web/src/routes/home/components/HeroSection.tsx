import React from 'react';
import { Text, Button, Stack, Inline } from '@/design-system';
import styles from '../HomePage.module.css';

export interface HeroSectionProps {
  onNavigateBooking: () => void;
  onNavigateServices: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onNavigateBooking,
  onNavigateServices,
}) => {
  return (
    <section aria-labelledby="hero-heading">
      <div className={styles.heroGrid}>
        {/* Left Column: Clear Service Positioning */}
        <div>
          <Stack gap="md">
            <div>
              <div className={styles.heroEyebrow}>
                <span className={styles.heroEyebrowDot} aria-hidden="true" />
                <span>Dịch Vụ Chuyển Trọ Sinh Viên</span>
              </div>
              <h1 id="hero-heading" className={styles.heroHeading}>
                Chuyển đồ đạc từ nơi ở cũ đến nơi ở mới, rõ ràng từ lúc tiếp nhận đến khi bàn giao.
              </h1>
            </div>

            <Text variant="secondary" className={styles.heroDescription}>
              Giải pháp vận chuyển trọn gói dành riêng cho sinh viên chuyển phòng trọ, KTX với quy trình kiểm kê minh bạch,
              chụp ảnh hiện trạng đồ đạc và xác nhận bàn giao tận tay.
            </Text>

            <div className={styles.heroActions}>
              <Inline gap="sm" wrap>
                <Button
                  variant="accent"
                  size="large"
                  onClick={onNavigateBooking}
                  className={styles.primaryCtaButton}
                >
                  Đặt Dịch Vụ
                </Button>
                <Button
                  variant="secondary"
                  size="large"
                  onClick={onNavigateServices}
                  className={styles.secondaryCtaButton}
                >
                  Xem Dịch Vụ
                </Button>
              </Inline>
            </div>
          </Stack>
        </div>

        {/* Right Column: Contextual Working Shot Frame */}
        <div className={styles.heroVisualFrame}>
          <div className={styles.heroVisualHeader}>
            <span className={styles.heroVisualTitle}>CÔNG TÁC HIỆN TRƯỜNG • ĐIỂM ĐÓN</span>
            <span className={styles.heroVisualCode}>BK-2026 • ĐANG THỰC HIỆN</span>
          </div>

          <div className={styles.heroVisualBody}>
            <div className={styles.heroMilestoneItem}>
              <span className={styles.heroMilestoneNum}>01</span>
              <div>
                <Text weight="semibold" className={styles.heroMilestoneTitle}>
                  Check-in điểm đón đúng hẹn
                </Text>
                <div className={styles.heroMilestoneDesc}>
                  Có mặt tại phòng trọ cũ, xác nhận vị trí và bắt đầu làm việc
                </div>
              </div>
            </div>

            <div className={styles.heroMilestoneItem}>
              <span className={styles.heroMilestoneNum}>02</span>
              <div>
                <Text weight="semibold" className={styles.heroMilestoneTitle}>
                  Kiểm kê &amp; chụp ảnh hiện trạng
                </Text>
                <div className={styles.heroMilestoneDesc}>
                  Lập danh mục 12 kiện đồ, chụp ảnh vết trầy xước có sẵn
                </div>
              </div>
            </div>

            <div className={styles.heroMilestoneItem}>
              <span className={styles.heroMilestoneNum}>03</span>
              <div>
                <Text weight="semibold" className={styles.heroMilestoneTitle}>
                  Vận chuyển an toàn ngõ hẹp
                </Text>
                <div className={styles.heroMilestoneDesc}>
                  Bốc xếp cẩn thận và di chuyển bằng phương tiện chuyên dụng
                </div>
              </div>
            </div>

            <div className={styles.heroMilestoneItem}>
              <span className={styles.heroMilestoneNum}>04</span>
              <div>
                <Text weight="semibold" className={styles.heroMilestoneTitle}>
                  Bàn giao tận tay &amp; ký nhận
                </Text>
                <div className={styles.heroMilestoneDesc}>
                  Rà soát đủ 100% đồ đạc tại nơi ở mới và ký nghiệm thu số
                </div>
              </div>
            </div>
          </div>

          <div className={styles.heroVisualFooter}>
            <span>Minh bạch hai đầu</span>
            <span className={styles.monoMeta}>12 KIỆN • 02 ẢNH • ĐỐI CHIẾU 100%</span>
          </div>
        </div>
      </div>
    </section>
  );
};
