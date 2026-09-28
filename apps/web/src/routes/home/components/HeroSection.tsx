import React from 'react';
import {
  Text,
  Button,
  Stack,
  Inline,
} from '@/design-system';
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
                <span className={styles.heroEyebrowDot} />
                <span>Dịch Vụ Chuyển Trọ Sinh Viên</span>
              </div>
              <h1
                id="hero-heading"
                style={{
                  fontSize: 'var(--font-size-display)',
                  lineHeight: 'var(--line-height-display)',
                  fontWeight: 'var(--font-weight-semibold)',
                  color: 'var(--color-text)',
                  margin: 0,
                }}
              >
                Chuyển đồ đạc từ nơi ở cũ đến nơi ở mới, rõ ràng từ lúc tiếp nhận đến khi bàn giao.
              </h1>
            </div>

            <Text variant="secondary" style={{ maxWidth: 540, fontSize: 'var(--font-size-body)' }}>
              Giải pháp vận chuyển trọn gói dành riêng cho sinh viên chuyển phòng trọ, KTX với quy trình kiểm kê minh bạch, 
              chụp ảnh hiện trạng đồ đạc và xác nhận bàn giao tận tay.
            </Text>

            <div style={{ paddingTop: 'var(--space-2)' }}>
              <Inline gap="sm" wrap>
                <Button
                  variant="primary"
                  onClick={onNavigateBooking}
                  style={{ minWidth: 140, height: 40, fontWeight: 600 }}
                >
                  Đặt Dịch Vụ
                </Button>
                <Button
                  variant="default"
                  onClick={onNavigateServices}
                  style={{ height: 40 }}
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
            <span style={{ fontWeight: 600, color: 'var(--color-text)' }}>CÔNG TÁC HIỆN TRƯỜNG • ĐIỂM ĐÓN</span>
            <span style={{ color: 'var(--color-primary)', fontFamily: 'var(--font-mono)', fontWeight: 600 }}>
              BK-2026 • ĐANG THỰC HIỆN
            </span>
          </div>

          <div className={styles.heroVisualBody}>
            <div className={styles.heroMilestoneItem}>
              <span className={styles.heroMilestoneNum}>01</span>
              <div>
                <Text weight="semibold" style={{ fontSize: 'var(--font-size-body-sm)' }}>
                  Check-in điểm đón đúng hẹn
                </Text>
                <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--color-text-muted)' }}>
                  Có mặt tại phòng trọ cũ, xác nhận vị trí và bắt đầu làm việc
                </div>
              </div>
            </div>

            <div className={styles.heroMilestoneItem}>
              <span className={styles.heroMilestoneNum}>02</span>
              <div>
                <Text weight="semibold" style={{ fontSize: 'var(--font-size-body-sm)' }}>
                  Kiểm kê & chụp ảnh hiện trạng
                </Text>
                <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--color-text-muted)' }}>
                  Lập danh mục 12 kiện đồ, chụp ảnh vết trầy xước có sẵn
                </div>
              </div>
            </div>

            <div className={styles.heroMilestoneItem}>
              <span className={styles.heroMilestoneNum}>03</span>
              <div>
                <Text weight="semibold" style={{ fontSize: 'var(--font-size-body-sm)' }}>
                  Vận chuyển an toàn ngõ hẹp
                </Text>
                <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--color-text-muted)' }}>
                  Bốc xếp cẩn thận và di chuyển bằng phương tiện chuyên dụng
                </div>
              </div>
            </div>

            <div className={styles.heroMilestoneItem}>
              <span className={styles.heroMilestoneNum}>04</span>
              <div>
                <Text weight="semibold" style={{ fontSize: 'var(--font-size-body-sm)' }}>
                  Bàn giao tận tay & ký nhận
                </Text>
                <div style={{ fontSize: 'var(--font-size-caption)', color: 'var(--color-text-muted)' }}>
                  Rà soát đủ 100% đồ đạc tại nơi ở mới và ký nghiệm thu số
                </div>
              </div>
            </div>
          </div>

          <div className={styles.heroVisualFooter}>
            <span>Minh bạch hai đầu</span>
            <span style={{ fontFamily: 'var(--font-mono)' }}>12 KIỆN • 02 ẢNH • ĐỐI CHIẾU 100%</span>
          </div>
        </div>
      </div>
    </section>
  );
};
