import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Heading, Text, Stack } from '@/design-system';
import { specialCaseItems } from '../data/services.data';
import styles from '../ServicePage.module.css';

export const SpecialCases: React.FC = () => {
  return (
    <section
      id="special-cases"
      aria-labelledby="special-cases-heading"
      className={styles.sectionScrollTarget}
    >
      <Stack gap="xs">
        <Heading level={2} id="special-cases-heading" className={styles.sectionHeading}>
          Trường Hợp Cần Xác Nhận Riêng
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          Một số tình huống đặc thù về kích thước vật dụng hoặc địa hình phòng trọ cần được ghi chú trước khi xếp lịch để đội ngũ phục vụ chu đáo nhất.
        </Text>
      </Stack>

      <div className={styles.specialNoticeBox}>
        <Text weight="semibold" className={styles.specialNoticeTitle}>
          Lưu ý phối hợp đối với các trường hợp đặc biệt:
        </Text>

        <div className={styles.specialGrid}>
          {specialCaseItems.map((c, idx) => (
            <div key={idx} className={styles.specialItem}>
              <AlertTriangle size={14} className={styles.specialBullet} aria-hidden="true" />
              <div>
                <strong className={styles.specialItemLabel}>{c.label}</strong>
                <span>{c.detail}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
