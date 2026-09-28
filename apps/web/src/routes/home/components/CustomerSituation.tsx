import React from 'react';
import {
  Heading,
  Text,
  Stack,
} from '@/design-system';
import styles from '../HomePage.module.css';

export const CustomerSituation: React.FC = () => {
  const situations = [
    {
      title: 'Chuyển nhiều đồ đạc cá nhân',
      description: 'Sách vở, giáo trình, vali quần áo, máy tính để bàn và đồ gia dụng phòng trọ tích lũy sau nhiều học kỳ.',
    },
    {
      title: 'Ngại tự xoay xở mang vác',
      description: 'Không có phương tiện phù hợp cho ngõ hẻm sâu, thiếu người hỗ trợ bốc vác ở các tầng lầu thang bộ cao.',
    },
    {
      title: 'Cần an tâm đồ đạc bàn giao đủ',
      description: 'Muốn biết chính xác đồ đạc được đối chiếu nguyên vẹn và bàn giao tận tay trước khi chia tay phòng cũ.',
    },
  ];

  return (
    <section aria-labelledby="situation-heading">
      <Stack gap="xs">
        <Heading level={2} id="situation-heading">
          Bối Cảnh & Thách Thức Khi Chuyển Trọ
        </Heading>
        <Text variant="secondary" style={{ maxWidth: 640 }}>
          Chuyển trọ thường không chỉ là đưa đồ từ nơi này sang nơi khác. Bạn còn phải kiểm kê, sắp xếp, vận chuyển và đối chiếu khi đến nơi mới.
        </Text>
      </Stack>

      <div className={styles.situationGrid}>
        {situations.map((item, idx) => (
          <div key={idx} className={styles.situationCard}>
            <div className={styles.situationHeader}>
              <span className={styles.situationDot} />
              <Text weight="semibold" style={{ fontSize: 'var(--font-size-body)', color: 'var(--color-text)' }}>
                {item.title}
              </Text>
            </div>
            <Text variant="secondary" style={{ fontSize: 'var(--font-size-body-sm)', paddingLeft: 16 }}>
              {item.description}
            </Text>
          </div>
        ))}
      </div>
    </section>
  );
};
