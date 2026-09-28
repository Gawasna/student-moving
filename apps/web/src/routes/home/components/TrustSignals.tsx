import React from 'react';
import {
  Heading,
  Text,
  Stack,
} from '@/design-system';
import styles from '../HomePage.module.css';

export const TrustSignals: React.FC = () => {
  const signals = [
    {
      tag: 'KIỂM KÊ',
      title: 'Lập danh sách tại chỗ',
      description: 'Số lượng kiện đồ được ghi nhận và thống nhất trực tiếp cùng sinh viên trước khi bốc xếp lên xe.',
    },
    {
      tag: 'GHI NHẬN',
      title: 'Lưu trữ ảnh hiện trạng',
      description: 'Tình trạng vết trầy xước có sẵn và hình ảnh được lưu vào hồ sơ điện tử để đối chiếu công bằng hai đầu.',
    },
    {
      tag: 'BÀN GIAO',
      title: 'Nghiệm thu & ký nhận',
      description: 'Đồ đạc được rà soát đầy đủ tại phòng trọ mới và chỉ hoàn tất khi sinh viên xác nhận bằng chữ ký số.',
    },
  ];

  return (
    <section aria-labelledby="trust-heading">
      <Stack gap="xs">
        <Heading level={2} id="trust-heading">
          Độ Tin Cậy Từ Quy Trình Thực Tế
        </Heading>
        <Text variant="secondary" style={{ maxWidth: 640 }}>
          Sự an tâm đến từ 3 chốt kiểm soát rõ ràng trong suốt chuyến đi, minh bạch và có bằng chứng đối chiếu cụ thể.
        </Text>
      </Stack>

      <div className={styles.trustSignalsGrid}>
        {signals.map((item, idx) => (
          <div key={idx} className={styles.trustSignalCard}>
            <span className={styles.trustSignalTag}>{item.tag}</span>
            <Text weight="semibold" style={{ fontSize: 'var(--font-size-body)', color: 'var(--color-text)' }}>
              {item.title}
            </Text>
            <Text variant="secondary" style={{ fontSize: 'var(--font-size-body-sm)' }}>
              {item.description}
            </Text>
          </div>
        ))}
      </div>
    </section>
  );
};
