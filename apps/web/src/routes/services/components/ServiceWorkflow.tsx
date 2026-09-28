import React from 'react';
import {
  Heading,
  Text,
  Stack,
} from '@/design-system';
import { workflowSteps } from '../data/services.data';
import styles from '../ServicePage.module.css';

export const ServiceWorkflow: React.FC = () => {
  return (
    <section id="workflow" aria-labelledby="workflow-heading" style={{ scrollMarginTop: 80 }}>
      <Stack gap="xs">
        <Heading level={2} id="workflow-heading" style={{ margin: 0 }}>
          Quy Trình Hoạt Động Chi Tiết
        </Heading>
        <Text variant="secondary" style={{ maxWidth: 640 }}>
          5 bước tuần tự rõ ràng giúp bạn chủ động thời gian từ khi gửi yêu cầu đến khi nhận đủ đồ tại nơi ở mới.
        </Text>
      </Stack>

      <div className={styles.workflowTimeline}>
        <div className={styles.workflowLine} />
        <div className={styles.workflowTrack}>
          {workflowSteps.map((s) => (
            <div key={s.num} className={styles.workflowNode}>
              <div className={styles.stepBadge}>{s.num}</div>
              <Stack gap="xs">
                <Text weight="semibold" style={{ fontSize: 'var(--font-size-body)', color: 'var(--color-text)' }}>
                  {s.title}
                </Text>
                <Text variant="secondary" style={{ fontSize: 'var(--font-size-caption)', lineHeight: '18px' }}>
                  {s.desc}
                </Text>
                <span className={styles.stepDetail}>{s.detail}</span>
              </Stack>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
