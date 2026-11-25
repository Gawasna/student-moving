import React from 'react';
import { Heading, Text, Stack } from '@/design-system';
import { pricingNotes } from '../data/pricing.mock';
import styles from '../PricingPage.module.css';

export const PricingNotes: React.FC = () => {
  return (
    <section
      id="pricing-notes"
      aria-labelledby="pricing-notes-heading"
      className={styles.sectionScrollTarget}
    >
      <Stack gap="xs">
        <Heading level={2} id="pricing-notes-heading" className={styles.sectionHeading}>
          Lưu Ý Quan Trọng Về Chi Phí
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          Chính sách minh bạch tuyệt đối về quy trình xác nhận cước phí và nghiệm thu thực tế.
        </Text>
      </Stack>

      <div className={styles.notesCard}>
        <ul className={styles.notesList}>
          {pricingNotes.map((note, idx) => (
            <li key={idx}>{note}</li>
          ))}
        </ul>
      </div>
    </section>
  );
};
