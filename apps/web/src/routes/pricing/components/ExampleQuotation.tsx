import React from 'react';
import { Heading, Text, Stack } from '@/design-system';
import { FieldPhotoFrame, fieldMediaStyles } from '@/components/field-media';
import { exampleQuotation } from '../data/pricing.mock';
import styles from '../PricingPage.module.css';

export const ExampleQuotation: React.FC = () => {
  const { context, breakdown, totalReference, label, note } = exampleQuotation;

  return (
    <section
      id="example-quotation"
      aria-labelledby="example-quotation-heading"
      className={styles.sectionScrollTarget}
    >
      <Stack gap="xs">
        <Heading level={2} id="example-quotation-heading" className={styles.sectionHeading}>
          Ví Dụ Báo Giá Minh Họa
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          Mô phỏng cách bóc tách từng thành phần chi phí cấu thành cho một chuyến chuyển trọ sinh viên thực tế.
        </Text>
      </Stack>

      <div className={styles.quotationBox}>
        <div className={styles.quotationHeader}>
          <span className={styles.quotationHeaderTitle}>
            Hồ Sơ Báo Giá Tham Khảo
          </span>
          <span className={styles.quotationHeaderBadge}>
            {label}
          </span>
        </div>

        <div className={styles.quotationContent}>
          {/* Left Column: Request Input Context */}
          <div className={styles.quotationContextPanel}>
            <div className={styles.quotationPanelHeading}>
              Thông Tin Yêu Cầu Chuyến Đi
            </div>

            <div className={styles.quotationContextRow}>
              <span className={styles.quotationContextLabel}>Điểm đón:</span>
              <span className={styles.quotationValueStrong}>{context.pickup}</span>
            </div>

            <div className={styles.quotationContextRow}>
              <span className={styles.quotationContextLabel}>Điểm giao:</span>
              <span className={styles.quotationValueStrong}>{context.dropoff}</span>
            </div>

            <div className={styles.quotationContextRow}>
              <span className={styles.quotationContextLabel}>Cự ly di chuyển:</span>
              <span className={styles.quotationValueMono}>{context.distance}</span>
            </div>

            <div className={styles.quotationContextRow}>
              <span className={styles.quotationContextLabel}>Đồ đạc cần chuyển:</span>
              <span className={styles.quotationValueNormal}>{context.itemsSummary}</span>
            </div>

            <div className={styles.quotationContextRow}>
              <span className={styles.quotationContextLabel}>Địa hình thực tế:</span>
              <span className={styles.quotationValueSecondary}>{context.condition}</span>
            </div>
          </div>

          {/* Right Column: Cost Breakdown & Total Reference */}
          <div className={styles.quotationBreakdownPanel}>
            <div className={styles.quotationBreakdownList}>
              <div className={styles.quotationBreakdownHeading}>
                Bóc Tách Chi Phí Cụ Thể
              </div>

              {breakdown.map((b, idx) => (
                <div key={idx} className={styles.quotationItemRow}>
                  <span>{b.item}</span>
                  <span className={styles.quotationItemAmount}>{b.amount}</span>
                </div>
              ))}
            </div>

            <div>
              <div className={styles.quotationTotalRow}>
                <div>
                  <div className={styles.quotationTotalLabel}>
                    Tổng Chi Phí Tham Khảo
                  </div>
                  <div className={styles.quotationTotalSub}>
                    (Bao gồm xe chuyên dụng ngõ hẹp &amp; bốc vác hai đầu)
                  </div>
                </div>
                <div className={styles.quotationTotalAmount}>{totalReference}</div>
              </div>
            </div>
          </div>
        </div>

        <div className={styles.quotationFooterNote}>
          * {note}
        </div>
      </div>

      {/* Appended Real-Field Context for Pricing Factors */}
      <div className={`${fieldMediaStyles.photoStrip} ${fieldMediaStyles.stripCols2}`}>
        <FieldPhotoFrame
          src="/images/field/stairs-carry.webp"
          alt="Hai nhân viên Student Moving khiêng tủ đồ bọc màng qua cầu thang bộ khu trọ"
          badge="Yếu tố cầu thang bộ"
          title="Minh họa điều kiện khiêng vác cầu thang"
          description="Phụ phí cầu thang chỉ tính minh bạch khi điểm đi hoặc đến không có thang máy."
          aspect="wide"
        />
        <FieldPhotoFrame
          src="/images/field/truck-organizing.webp"
          alt="Nhân viên sắp xếp nệm bọc màng và thùng carton gọn gàng trên thùng xe tải"
          badge="Tối ưu thùng xe"
          title="Sắp xếp tối ưu không gian xe tải"
          description="Đồ đạc được xếp khoa học giúp vừa gọn trong gói xe tiêu chuẩn, tránh phát sinh chuyến."
          aspect="wide"
        />
      </div>
    </section>
  );
};
