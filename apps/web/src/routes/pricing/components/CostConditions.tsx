import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Heading, Text, Stack } from '@/design-system';
import { costConditions } from '../data/pricing.mock';
import styles from '../PricingPage.module.css';

export const CostConditions: React.FC = () => {
  return (
    <section
      id="conditions"
      aria-labelledby="conditions-heading"
      className={styles.sectionScrollTarget}
    >
      <Stack gap="xs">
        <Heading level={2} id="conditions-heading" className={styles.sectionHeading}>
          Khi Nào Chi Phí Có Thể Thay Đổi?
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          Các tình huống thực địa cần được trao đổi và xác nhận trước để đảm bảo chuẩn xác về nhân sự và phương tiện:
        </Text>
      </Stack>

      <div className={styles.conditionsBox}>
        <Text weight="semibold" className={styles.conditionsTitle}>
          Các điều kiện thực tế có thể ảnh hưởng điều chỉnh chi phí:
        </Text>

        <div className={styles.conditionsGrid}>
          {costConditions.map((item, idx) => (
            <div key={idx} className={styles.conditionItem}>
              <AlertTriangle size={14} className={styles.conditionBullet} aria-hidden="true" />
              <div>
                <strong className={styles.conditionItemTitle}>{item.title}:</strong>
                <span>{item.detail}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
