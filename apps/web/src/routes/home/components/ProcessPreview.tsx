import React from 'react';
import {
  Heading,
  Text,
  Stack,
} from '@/design-system';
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
    <section id="process" aria-labelledby="process-heading" style={{ scrollMarginTop: 80 }}>
      <Stack gap="xs">
        <Heading level={2} id="process-heading">
          Quy Trình Hoạt Động
        </Heading>
        <Text variant="secondary" style={{ maxWidth: 640 }}>
          5 bước tuần tự từ lúc gửi thông tin đến khi nhận đủ đồ đạc tại nơi ở mới.
        </Text>
      </Stack>

      <div className={styles.processTimeline}>
        <div className={styles.processLine} />
        <div className={styles.processTrack}>
          {steps.map((s) => (
            <div key={s.num} className={styles.processNode}>
              <div className={styles.stepBadge}>{s.num}</div>
              <Stack gap="xs">
                <Text weight="semibold" style={{ fontSize: 'var(--font-size-body)', color: 'var(--color-text)' }}>
                  {s.title}
                </Text>
                <Text variant="secondary" style={{ fontSize: 'var(--font-size-caption)', lineHeight: '18px' }}>
                  {s.desc}
                </Text>
              </Stack>
            </div>
          ))}
        </div>
      </div>

      <div className={styles.processActionWrapper}>
        <button
          type="button"
          onClick={onNavigateServices}
          className={styles.routeHandoffLink}
        >
          Xem quy trình chi tiết tại trang Dịch Vụ &rarr;
        </button>
      </div>
    </section>
  );
};
