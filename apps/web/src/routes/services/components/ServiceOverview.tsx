import React from 'react';
import { Heading, Text } from '@/design-system';
import { serviceCapabilities } from '../data/services.data';
import styles from '../ServicePage.module.css';

export const ServiceOverview: React.FC = () => {
  return (
    <section
      id="overview"
      aria-labelledby="service-overview-heading"
      className={styles.sectionScrollTarget}
    >
      <div className={styles.overviewLayout}>
        {/* Left Column: Core Positioning Statement */}
        <div className={styles.overviewLeft}>
          <span className={styles.overviewLeadLabel}>Dịch Vụ Hỗ Trợ</span>
          <Heading level={2} id="service-overview-heading" className={styles.sectionHeading}>
            Tổng Quan Năng Lực Vận Hành
          </Heading>
          <Text variant="secondary" className={styles.overviewDesc}>
            Dịch vụ hỗ trợ toàn diện quá trình chuyển trọ của sinh viên từ tiếp nhận yêu cầu, khảo sát địa hình ngõ ngách,
            kiểm kê đóng gói đến vận chuyển và bàn giao hoàn tất tại phòng mới.
          </Text>
        </div>

        {/* Right Column: Editorial Sequential Capabilities */}
        <div className={styles.overviewList}>
          {serviceCapabilities.map((cap) => (
            <div key={cap.num} className={styles.overviewRow}>
              <span className={styles.overviewNum}>{cap.num}</span>
              <div className={styles.overviewRowContent}>
                <span className={styles.overviewRowTitle}>{cap.title}</span>
                <span className={styles.overviewRowDesc}>{cap.description}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
