import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Heading, Text, Stack, Button } from '@/design-system';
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
        <Text variant="secondary" className={styles.sectionLeadText}>
          Dịch vụ tập trung vào 4 khâu trọng tâm, đảm bảo chuyển đồ đạc suôn sẻ và minh bạch.
        </Text>
      </Stack>

      <div className={styles.snapshotGrid}>
        {snapshots.map((item) => (
          <div key={item.index} className={styles.snapshotCard}>
            <span className={styles.snapshotIndex}>{item.index}</span>
            <Text weight="semibold" className={styles.cardTitle}>
              {item.title}
            </Text>
            <Text variant="secondary" className={styles.cardDesc}>
              {item.desc}
            </Text>
          </div>
        ))}
      </div>

      <div className={styles.snapshotActionWrapper}>
        <Button
          variant="link"
          onClick={onNavigateServices}
          className={styles.routeHandoffBtn}
        >
          <span>Xem chi tiết dịch vụ</span>
          <ArrowRight size={16} aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
};
