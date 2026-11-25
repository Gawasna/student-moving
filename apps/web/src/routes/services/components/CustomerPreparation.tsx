import React from 'react';
import { ClipboardList } from 'lucide-react';
import { Heading, Text, Stack } from '@/design-system';
import { prepItems } from '../data/services.data';
import styles from '../ServicePage.module.css';

export const CustomerPreparation: React.FC = () => {
  return (
    <section
      id="preparation"
      aria-labelledby="prep-heading"
      className={styles.sectionScrollTarget}
    >
      <Stack gap="xs">
        <Heading level={2} id="prep-heading" className={styles.sectionHeading}>
          Khách Hàng Cần Chuẩn Bị Gì?
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          Các bước chuẩn bị đơn giản giúp quá trình bốc xếp và vận chuyển diễn ra nhanh chóng, tránh nhầm lẫn hoặc thất lạc.
        </Text>
      </Stack>

      <div className={styles.prepGrid}>
        {prepItems.map((p, idx) => (
          <div key={idx} className={styles.prepCard}>
            <span className={styles.prepBoxMarker} aria-hidden="true">
              <ClipboardList size={14} />
            </span>
            <div>
              <Text weight="semibold" className={styles.cardTitle}>
                {p.title}
              </Text>
              <Text variant="secondary" className={styles.cardDesc}>
                {p.desc}
              </Text>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
