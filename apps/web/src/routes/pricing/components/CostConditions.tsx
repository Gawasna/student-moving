import React from 'react';
import {
  Heading,
  Text,
  Stack,
} from '@/design-system';
import { costConditions } from '../data/pricing.mock';
import styles from '../PricingPage.module.css';

export const CostConditions: React.FC = () => {
  return (
    <section id="conditions" aria-labelledby="conditions-heading" style={{ scrollMarginTop: 80 }}>
      <Stack gap="xs">
        <Heading level={2} id="conditions-heading" style={{ margin: 0 }}>
          Khi Nào Chi Phí Có Thể Thay Đổi?
        </Heading>
        <Text variant="secondary" style={{ maxWidth: 640 }}>
          Các tình huống thực địa cần được trao đổi và xác nhận trước để đảm bảo chuẩn xác về nhân sự và phương tiện:
        </Text>
      </Stack>

      <div className={styles.conditionsBox}>
        <Text weight="semibold" style={{ color: 'var(--color-text)', fontSize: 'var(--font-size-body)' }}>
          Các điều kiện thực tế có thể ảnh hưởng điều chỉnh chi phí:
        </Text>

        <div className={styles.conditionsGrid}>
          {costConditions.map((item, idx) => (
            <div key={idx} className={styles.conditionItem}>
              <span className={styles.conditionBullet}>•</span>
              <div>
                <strong style={{ color: 'var(--color-text)', marginRight: 4 }}>{item.title}:</strong>
                <span>{item.detail}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
