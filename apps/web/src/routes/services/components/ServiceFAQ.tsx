import React from 'react';
import { Heading, Text, Stack, Collapse } from '@/design-system';
import { serviceFaqItems } from '../data/services.data';
import styles from '../ServicePage.module.css';

export const ServiceFAQ: React.FC = () => {
  const faqItems = serviceFaqItems.map((item, idx) => ({
    key: String(idx + 1),
    label: item.question,
    children: (
      <Text variant="secondary" className={styles.faqAnswerText}>
        {item.answer}
      </Text>
    ),
  }));

  return (
    <section
      id="faq"
      aria-labelledby="service-faq-heading"
      className={styles.sectionScrollTarget}
    >
      <Stack gap="xs">
        <Heading level={2} id="service-faq-heading" className={styles.sectionHeading}>
          Câu Hỏi Thường Gặp Về Dịch Vụ
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          Giải đáp các thắc mắc chuyên sâu về quy trình bốc xếp, kiểm kê đồ đạc và quy chuẩn giao nhận thực địa.
        </Text>
      </Stack>

      <div className={styles.faqListWrapper}>
        <Collapse items={faqItems} defaultActiveKey={['1']} />
      </div>
    </section>
  );
};
