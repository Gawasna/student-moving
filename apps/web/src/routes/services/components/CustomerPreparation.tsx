import React from 'react';
import {
  Heading,
  Text,
  Stack,
} from '@/design-system';
import { prepItems } from '../data/services.data';
import styles from '../ServicePage.module.css';

export const CustomerPreparation: React.FC = () => {
  return (
    <section id="preparation" aria-labelledby="prep-heading" style={{ scrollMarginTop: 80 }}>
      <Stack gap="xs">
        <Heading level={2} id="prep-heading" style={{ margin: 0 }}>
          Khách Hàng Cần Chuẩn Bị Gì?
        </Heading>
        <Text variant="secondary" style={{ maxWidth: 640 }}>
          Các bước chuẩn bị đơn giản giúp quá trình bốc xếp và vận chuyển diễn ra nhanh chóng, tránh nhầm lẫn hoặc thất lạc.
        </Text>
      </Stack>

      <div className={styles.prepGrid}>
        {prepItems.map((p, idx) => (
          <div key={idx} className={styles.prepCard}>
            <span className={styles.prepBoxMarker}>□</span>
            <div>
              <Text weight="semibold" style={{ fontSize: 'var(--font-size-body)', color: 'var(--color-text)' }}>
                {p.title}
              </Text>
              <Text variant="secondary" style={{ fontSize: 'var(--font-size-body-sm)', marginTop: 4 }}>
                {p.desc}
              </Text>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
