import React from 'react';
import {
  Heading,
  Text,
  Stack,
  Collapse,
} from '@/design-system';
import { serviceFaqItems } from '../data/services.data';

export const ServiceFAQ: React.FC = () => {
  const faqItems = serviceFaqItems.map((item, idx) => ({
    key: String(idx + 1),
    label: item.question,
    children: (
      <Text variant="secondary" style={{ fontSize: 'var(--font-size-body-sm)', lineHeight: 1.6 }}>
        {item.answer}
      </Text>
    ),
  }));

  return (
    <section id="faq" aria-labelledby="service-faq-heading" style={{ scrollMarginTop: 80 }}>
      <Stack gap="xs">
        <Heading level={2} id="service-faq-heading" style={{ margin: 0 }}>
          Câu Hỏi Thường Gặp Về Dịch Vụ
        </Heading>
        <Text variant="secondary" style={{ maxWidth: 640 }}>
          Giải đáp các thắc mắc chuyên sâu về quy trình bốc xếp, kiểm kê đồ đạc và quy chuẩn giao nhận thực địa.
        </Text>
      </Stack>

      <div style={{ marginTop: 'var(--space-6)' }}>
        <Collapse items={faqItems} defaultActiveKey={['1']} />
      </div>
    </section>
  );
};
