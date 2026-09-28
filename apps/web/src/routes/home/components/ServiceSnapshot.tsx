import React from 'react';
import {
  Heading,
  Text,
  Stack,
} from '@/design-system';
import styles from '../HomePage.module.css';

export interface ServiceSnapshotProps {
  onNavigateServices: () => void;
}

export const ServiceSnapshot: React.FC<ServiceSnapshotProps> = ({ onNavigateServices }) => {
  const snapshots = [
    {
      index: '01',
      title: 'Tiếp nhận yêu cầu',
      desc: 'Đặt lịch nhanh chóng theo đúng khung giờ học tập và sinh hoạt của bạn.',
    },
    {
      index: '02',
      title: 'Kiểm kê & ghi nhận',
      desc: 'Lập danh mục kiện đồ và chụp ảnh tình trạng thực tế tại hiện trường phòng cũ.',
    },
    {
      index: '03',
      title: 'Vận chuyển an toàn',
      desc: 'Phương tiện chuyên dụng phù hợp cho ngõ hẻm sâu và cổng ký túc xá.',
    },
    {
      index: '04',
      title: 'Bàn giao tận tay',
      desc: 'Đối chiếu đủ số lượng và ký xác nhận nghiệm thu điện tử trước khi đóng hồ sơ.',
    },
  ];

  return (
    <section aria-labelledby="snapshot-heading">
      <Stack gap="xs">
        <Heading level={2} id="snapshot-heading">
          Tổng Quan Dịch Vụ
        </Heading>
        <Text variant="secondary" style={{ maxWidth: 640 }}>
          Dịch vụ tập trung vào 4 khâu trọng tâm, đảm bảo chuyển đồ đạc suôn sẻ và minh bạch.
        </Text>
      </Stack>

      <div className={styles.snapshotGrid}>
        {snapshots.map((item) => (
          <div key={item.index} className={styles.snapshotCard}>
            <span className={styles.snapshotIndex}>{item.index}</span>
            <Text weight="semibold" style={{ fontSize: 'var(--font-size-body)', color: 'var(--color-text)' }}>
              {item.title}
            </Text>
            <Text variant="secondary" style={{ fontSize: 'var(--font-size-body-sm)' }}>
              {item.desc}
            </Text>
          </div>
        ))}
      </div>

      <div className={styles.snapshotActionWrapper}>
        <button
          type="button"
          onClick={onNavigateServices}
          className={styles.routeHandoffLink}
        >
          Xem chi tiết dịch vụ &rarr;
        </button>
      </div>
    </section>
  );
};
