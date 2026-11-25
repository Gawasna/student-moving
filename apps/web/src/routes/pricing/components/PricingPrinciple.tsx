import React from 'react';
import { Heading, Text, Stack } from '@/design-system';
import styles from '../PricingPage.module.css';

export const PricingPrinciple: React.FC = () => {
  return (
    <section aria-labelledby="pricing-principle-heading">
      <Stack gap="xs">
        <Heading level={2} id="pricing-principle-heading">
          Nguyên Tắc Xác Định Chi Phí
        </Heading>
        <Text variant="secondary" className={styles.principleLeadText}>
          Chi phí không áp dụng một mức cào bằng chung mà được tính toán công bằng dựa trên khối lượng thực tế và đặc thù địa hình của từng chuyến đi,
          giúp sinh viên tiết kiệm tối đa ngân sách chuyển trọ.
        </Text>
      </Stack>
    </section>
  );
};
