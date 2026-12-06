import React from 'react';
import { Heading, Text, Stack } from '@/design-system';
import { FieldPhotoFrame, fieldMediaStyles } from '@/components/field-media';
import styles from '../HomePage.module.css';

export const WorkingShotSection: React.FC = () => {
  return (
    <section aria-labelledby="workingshot-heading">
      <Stack gap="xs">
        <Heading level={2} id="workingshot-heading">
          Hình Ảnh Hoạt Động Thực Địa
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          Nhân viên kiểm kê danh mục và ghi nhận tình trạng đồ đạc trực tiếp tại phòng trọ trước khi vận chuyển.
        </Text>
      </Stack>

      <div className={styles.workingShotContainer}>
        <div className={styles.workingShotHeader}>
          <span className={styles.workingShotHeaderTitle}>
            Quy trình kiểm kê và đối chiếu tại chỗ
          </span>
        </div>

        <div className={styles.workingShotContent}>
          {/* Visual Operational Scene Representation */}
          <div className={styles.workingShotSceneBox}>
            <div className={styles.workingShotSceneTitle}>
              Quy Trình Kiểm Tra &amp; Lưu Giữ Minh Chứng
            </div>

            <div className={styles.workingShotSceneItem}>
              <span className={styles.workingShotItemLabel}>1. Lập danh mục kiện đồ</span>
              <span className={styles.workingShotMetricPrimary}>Kiểm đếm tại chỗ</span>
            </div>

            <div className={styles.workingShotSceneItem}>
              <span className={styles.workingShotItemLabel}>2. Chụp ảnh vết xước có sẵn</span>
              <span className={styles.workingShotMetricPrimary}>Lưu hồ sơ ảnh</span>
            </div>

            <div className={styles.workingShotSceneItem}>
              <span className={styles.workingShotItemLabel}>3. Bốc xếp &amp; di chuyển an toàn</span>
              <span className={styles.workingShotMetricMuted}>Xe chuyên dụng</span>
            </div>

            <div className={styles.workingShotSceneItem}>
              <span className={styles.workingShotItemLabel}>4. Bàn giao tận tay phòng mới</span>
              <span className={styles.workingShotMetricSuccess}>Ký nhận điện tử</span>
            </div>
          </div>

          {/* Documentary Description & Context */}
          <div>
            <Stack gap="sm">
              <div className={styles.workingShotCaption}>
                Một công việc được ghi nhận danh mục và chụp ảnh đối chiếu trực tiếp cùng sinh viên trước khi đồ được đưa lên xe.
                Mọi dữ liệu kiểm kê được lưu trữ trên ứng dụng của nhân viên theo cơ chế ngoại tuyến (Offline-First) và tự động đồng bộ khi có kết nối mạng.
              </div>

              <div className={styles.workingShotTags}>
                <span className={styles.workingShotTag}>ĐỐI SOÁT 2 ĐẦU</span>
                <span className={styles.workingShotTag}>ĐỒNG BỘ NGOẠI TUYẾN</span>
                <span className={styles.workingShotTag}>HỒ SƠ ẢNH THỰC TẾ</span>
                <span className={styles.workingShotTag}>CHỮ KÝ ĐIỆN TỬ</span>
              </div>
            </Stack>
          </div>
        </div>
      </div>

      {/* Appended Real-Field Photography Layer */}
      <div className={`${fieldMediaStyles.photoStrip} ${fieldMediaStyles.stripCols2}`}>
        <FieldPhotoFrame
          src="/images/field/loading-truck-building.webp"
          alt="Nhân viên Student Moving bốc xếp thùng carton, ghế xoay và nệm bọc màng PE lên xe tải"
          badge="Thực địa bốc xếp"
          title="Đóng gói & xếp xe chuyên nghiệp"
          description="Đồ dễ trầy xước như nệm, ghế làm việc được bọc màng co PE trước khi đưa lên thùng xe."
          aspect="wide"
        />
        <FieldPhotoFrame
          src="/images/field/narrow-alley-loading.webp"
          alt="Đội chuyển trọ Student Moving dùng xe đẩy tay và bốc xếp đồ đạc trong ngõ nhỏ"
          badge="Thực địa ngõ hẹp"
          title="Linh hoạt trong ngõ nhỏ khu trọ"
          description="Trang bị xe đẩy tay và phân công 2–3 nhân viên trung chuyển đồ gọn gàng ra điểm đỗ xe."
          aspect="wide"
        />
      </div>
    </section>
  );
};
