import React from 'react';
import { Heading, Text, Stack } from '@/design-system';
import { pricingFactors } from '../data/pricing.mock';
import styles from '../PricingPage.module.css';

export const PriceFactors: React.FC = () => {
  return (
    <section
      id="factors"
      aria-labelledby="price-factors-heading"
      className={styles.sectionScrollTarget}
    >
      <Stack gap="xs">
        <Heading level={2} id="price-factors-heading" className={styles.sectionHeading}>
          Các Yếu Tố Cấu Thành Chi Phí
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          Chi phí chuyển trọ được tính toán dựa trên 4 yếu tố thực tế, rõ ràng và có thể kiểm chứng trực tiếp tại hiện trường.
        </Text>
      </Stack>

      <div className={styles.factorsEditorialList}>
        {pricingFactors.map((f) => (
          <div key={f.id} className={styles.factorRow}>
            <span className={styles.factorNum}>{f.num}</span>
            <span className={styles.factorTitle}>{f.title}</span>
            <span className={styles.factorDesc}>{f.description}</span>
          </div>
        ))}
      </div>
    </section>
  );
};
