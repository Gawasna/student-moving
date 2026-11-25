import React from 'react';
import { Check } from 'lucide-react';
import { Heading, Text, Stack } from '@/design-system';
import { includedItems } from '../data/services.data';
import styles from '../ServicePage.module.css';

export const WhatIsIncluded: React.FC = () => {
  return (
    <section
      id="included"
      aria-labelledby="included-heading"
      className={styles.sectionScrollTarget}
    >
      <Stack gap="xs">
        <Heading level={2} id="included-heading" className={styles.sectionHeading}>
          Những Hoạt Động Bao Gồm Trong Dịch Vụ
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          Mọi đơn chuyển trọ đều được đảm bảo thực hiện đầy đủ các khâu hoạt động chuẩn hóa, không bỏ sót bước nghiệm thu.
        </Text>
      </Stack>

      <div className={styles.includedGrid}>
        {includedItems.map((item, idx) => (
          <div key={idx} className={styles.includedItem}>
            <span className={styles.includedIcon} aria-hidden="true">
              <Check size={14} strokeWidth={2.5} />
            </span>
            <div>
              <Text weight="semibold" className={styles.cardTitle}>
                {item.title}
              </Text>
              <Text variant="secondary" className={styles.cardDesc}>
                {item.desc}
              </Text>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
