import React from 'react';
import { Heading, Text, Stack } from '@/design-system';
import { FieldPhotoFrame, fieldMediaStyles } from '@/components/field-media';
import { workflowSteps } from '../data/services.data';
import styles from '../ServicePage.module.css';

export const ServiceWorkflow: React.FC = () => {
  return (
    <section
      id="workflow"
      aria-labelledby="workflow-heading"
      className={styles.sectionScrollTarget}
    >
      <Stack gap="xs">
        <Heading level={2} id="workflow-heading" className={styles.sectionHeading}>
          Quy Trình Hoạt Động Chi Tiết
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          5 bước tuần tự rõ ràng giúp bạn chủ động thời gian từ khi gửi yêu cầu đến khi nhận đủ đồ tại nơi ở mới.
        </Text>
      </Stack>

      <div className={styles.workflowTimeline}>
        <div className={styles.workflowLine} aria-hidden="true" />
        <div className={styles.workflowTrack}>
          {workflowSteps.map((s) => (
            <div key={s.num} className={styles.workflowNode}>
              <div className={styles.stepBadge}>{s.num}</div>
              <Stack gap="xs">
                <Text weight="semibold" className={styles.cardTitle}>
                  {s.title}
                </Text>
                <Text variant="secondary" className={styles.workflowStepDesc}>
                  {s.desc}
                </Text>
                <span className={styles.stepDetail}>{s.detail}</span>
              </Stack>
            </div>
          ))}
        </div>
      </div>

      {/* Appended Field Workflow Visuals */}
      <div className={`${fieldMediaStyles.photoStrip} ${fieldMediaStyles.stripCols2}`}>
        <FieldPhotoFrame
          src="/images/field/dorm-packing.webp"
          alt="Nhân viên đóng gói thùng carton và phân loại đồ đạc tại phòng trọ sinh viên"
          badge="Bước 2 · Đóng gói"
          title="Đóng gói & phân loại tại phòng"
          description="Chuẩn bị thùng carton, băng keo và màng bọc tại phòng trước khi di chuyển ra hành lang."
          aspect="wide"
        />
        <FieldPhotoFrame
          src="/images/field/hallway-elevator.webp"
          alt="Nhân viên dùng xe đẩy hàng vận chuyển đồ qua hành lang và thang máy khu trọ"
          badge="Bước 3 · Trung chuyển"
          title="Trung chuyển qua hành lang & thang máy"
          description="Dùng xe đẩy hàng chuyên dụng để di chuyển nhanh gọn, hạn chế va chạm trong khu trọ."
          aspect="wide"
        />
      </div>
    </section>
  );
};
