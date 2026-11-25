import React from 'react';
import { Heading, Text, Stack } from '@/design-system';
import styles from '../ServicePage.module.css';

export const OperationalAssurance: React.FC = () => {
  return (
    <section
      id="assurance"
      aria-labelledby="assurance-heading"
      className={styles.sectionScrollTarget}
    >
      <Stack gap="xs">
        <Heading level={2} id="assurance-heading" className={styles.sectionHeading}>
          Ghi Nhận Trong Quá Trình Thực Hiện
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          Sự an tâm đến từ cơ chế đối chiếu thực tế và bằng chứng ghi nhận tại chỗ, không dựa trên những lời hứa hẹn mơ hồ.
        </Text>
      </Stack>

      <div className={styles.assuranceGrid}>
        {/* Left Column: Operational Sequence Commitments */}
        <div>
          <Stack gap="md">
            <div>
              <Text weight="semibold" className={styles.assuranceStepTitle}>
                01. Kiểm kê danh mục trực tiếp
              </Text>
              <Text variant="secondary" className={styles.assuranceStepDesc}>
                Mọi vật dụng đều được đếm số lượng và lập danh mục trực tiếp cùng sinh viên ngay tại phòng trọ cũ trước khi di chuyển.
              </Text>
            </div>

            <div>
              <Text weight="semibold" className={styles.assuranceStepTitle}>
                02. Hồ sơ ảnh chụp tình trạng thực tế
              </Text>
              <Text variant="secondary" className={styles.assuranceStepDesc}>
                Các vết trầy xước, nứt vỡ có sẵn được nhân viên chụp ảnh lưu trữ vào hồ sơ công việc làm căn cứ đối chiếu công bằng hai bên.
              </Text>
            </div>

            <div>
              <Text weight="semibold" className={styles.assuranceStepTitle}>
                03. Bằng chứng vận hành &amp; đối chiếu điểm đến
              </Text>
              <Text variant="secondary" className={styles.assuranceStepDesc}>
                Khi đồ đạc đến phòng trọ mới, nhân viên cùng bạn rà soát lại từng kiện hàng theo đúng danh mục ban đầu đã lập.
              </Text>
            </div>

            <div>
              <Text weight="semibold" className={styles.assuranceStepTitle}>
                04. Chữ ký số nghiệm thu hoàn tất
              </Text>
              <Text variant="secondary" className={styles.assuranceStepDesc}>
                Chỉ khi bạn kiểm tra đầy đủ toàn bộ đồ đạc và xác nhận an toàn, chuyến đi mới được đánh dấu hoàn tất và đóng hồ sơ.
              </Text>
            </div>
          </Stack>
        </div>

        {/* Right Column: Illustrative Operational Verification Record */}
        <div className={styles.assuranceRecordCard}>
          <div className={styles.assuranceRecordHeader}>
            <span className={styles.assuranceRecordTitle}>HỒ SƠ ĐỐI CHIẾU HIỆN TRƯỜNG</span>
            <span className={styles.assuranceRecordStatus}>ĐÃ NGHIỆM THU</span>
          </div>

          <div className={styles.assuranceRecordBody}>
            <div className={styles.assuranceItemRow}>
              <span className={styles.assuranceItemLabel}>Check-in điểm đón</span>
              <span className={styles.assuranceItemValue}>08:30 • Tọa độ GPS</span>
            </div>

            <div className={styles.assuranceItemRow}>
              <span className={styles.assuranceItemLabel}>Danh mục kiểm kê</span>
              <span className={styles.assuranceItemValue}>12/12 Kiện đồ</span>
            </div>

            <div className={styles.assuranceItemRow}>
              <span className={styles.assuranceItemLabel}>Ảnh chụp hiện trạng</span>
              <span className={styles.assuranceItemValue}>02 Ảnh vết trầy</span>
            </div>

            <div className={styles.assuranceItemRow}>
              <span className={styles.assuranceItemLabel}>Đối chiếu điểm đến</span>
              <span className={styles.assuranceItemValue}>12/12 Kiện nguyên vẹn</span>
            </div>

            <div className={styles.assuranceItemRow}>
              <span className={styles.assuranceItemLabel}>Ký nhận khách hàng</span>
              <span className={styles.assuranceItemValueSuccess}>Chữ ký điện tử</span>
            </div>

            <div className={styles.assuranceRecordNote}>
              Dữ liệu được lưu trữ an toàn trên thiết bị của nhân viên theo cơ chế ngoại tuyến (Offline-First) và tự động đồng bộ khi có kết nối mạng.
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
