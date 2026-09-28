import React from 'react';
import {
  Heading,
  Text,
  Stack,
} from '@/design-system';
import { includedItems } from '../data/services.data';
import styles from '../ServicePage.module.css';

export const WhatIsIncluded: React.FC = () => {
  return (
    <section id="included" aria-labelledby="included-heading" style={{ scrollMarginTop: 80 }}>
      <Stack gap="xs">
        <Heading level={2} id="included-heading" style={{ margin: 0 }}>
          Những Hoạt Động Bao Gồm Trong Dịch Vụ
        </Heading>
        <Text variant="secondary" style={{ maxWidth: 640 }}>
          Mọi đơn chuyển trọ đều được đảm bảo thực hiện đầy đủ các khâu hoạt động chuẩn hóa, không bỏ sót bước nghiệm thu.
        </Text>
      </Stack>

      <div className={styles.includedGrid}>
        {includedItems.map((item, idx) => (
          <div key={idx} className={styles.includedItem}>
            <span className={styles.includedIcon}>✓</span>
            <div>
              <Text weight="semibold" style={{ fontSize: 'var(--font-size-body)', color: 'var(--color-text)' }}>
                {item.title}
              </Text>
              <Text variant="secondary" style={{ fontSize: 'var(--font-size-body-sm)', marginTop: 4 }}>
                {item.desc}
              </Text>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
