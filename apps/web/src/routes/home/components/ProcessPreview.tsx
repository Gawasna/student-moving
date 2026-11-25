import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Heading, Text, Stack, Button } from '@/design-system';
import styles from '../HomePage.module.css';

export interface ProcessPreviewProps {
  onNavigateServices: () => void;
}

export const ProcessPreview: React.FC<ProcessPreviewProps> = ({ onNavigateServices }) => {
  const steps = [
    {
      num: '01',
      title: 'Đăng ký yêu cầu',
      desc: 'Cung cấp địa chỉ đón, giao và thời gian bạn cần chuyển đồ.',
    },
    {
      num: '02',
      title: 'Xác nhận & chuẩn bị',
      desc: 'Hệ thống tiếp nhận thông tin và nhân viên xác thực lịch trình.',
    },
    {
      num: '03',
      title: 'Đến điểm đón',
      desc: 'Nhân viên check-in tại phòng trọ cũ và gọi điện trước khi đến.',
    },
    {
      num: '04',
      title: 'Kiểm kê & vận chuyển',
      desc: 'Lập danh mục, chụp ảnh hiện trạng và bốc xếp an toàn lên xe.',
    },
    {
      num: '05',
      title: 'Bàn giao tận tay',
      desc: 'Rà soát từng kiện tại phòng mới và ký nhận hoàn tất công việc.',
    },
  ];

  return (
    <section
      id="process"
      aria-labelledby="process-heading"
      className={styles.sectionScrollTarget}
    >
      <Stack gap="xs">
        <Heading level={2} id="process-heading">
          Quy Trình Hoạt Động
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          5 bước tuần tự từ lúc gửi thông tin đến khi nhận đủ đồ đạc tại nơi ở mới.
        </Text>
      </Stack>

      <div className={styles.processTimeline}>
        <div className={styles.processLine} aria-hidden="true" />
        <div className={styles.processTrack}>
          {steps.map((s) => (
            <div key={s.num} className={styles.processNode}>
              <div className={styles.stepBadge}>{s.num}</div>
              <Stack gap="xs">
                <Text weight="semibold" className={styles.cardTitle}>
                  {s.title}
                </Text>
                <Text variant="secondary" className={styles.processStepDesc}>
                  {s.desc}
                </Text>
              </Stack>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.processActionWrapper}>
        <Button
          variant="link"
          onClick={onNavigateServices}
          className={styles.routeHandoffBtn}
        >
          <span>Xem quy trình chi tiết tại trang Dịch Vụ</span>
          <ArrowRight size={16} aria-hidden="true" />
        </Button>
      </div>
    </section>
  );
};
