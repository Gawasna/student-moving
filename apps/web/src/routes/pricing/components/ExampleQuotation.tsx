import React from 'react';
import {
  Heading,
  Text,
  Stack,
} from '@/design-system';
import { exampleQuotation } from '../data/pricing.mock';
import styles from '../PricingPage.module.css';

export const ExampleQuotation: React.FC = () => {
  const { context, breakdown, totalReference, label, note } = exampleQuotation;

  return (
    <section id="example-quotation" aria-labelledby="example-quotation-heading" style={{ scrollMarginTop: 80 }}>
      <Stack gap="xs">
        <Heading level={2} id="example-quotation-heading" style={{ margin: 0 }}>
          Ví Dụ Báo Giá Minh Họa
        </Heading>
        <Text variant="secondary" style={{ maxWidth: 640 }}>
          Mô phỏng cách bóc tách từng thành phần chi phí cấu thành cho một chuyến chuyển trọ sinh viên thực tế.
        </Text>
      </Stack>

      <div className={styles.quotationBox}>
        <div className={styles.quotationHeader}>
          <span style={{ fontWeight: 700, color: 'var(--color-text)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Hồ Sơ Báo Giá Tham Khảo
          </span>
          <span style={{ color: 'var(--color-primary)', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
            {label} • KHÔNG PHẢI HÓA ĐƠN
          </span>
        </div>

        <div className={styles.quotationContent}>
          {/* Left Column: Request Input Context */}
          <div className={styles.quotationContextPanel}>
            <div style={{ fontSize: 'var(--font-size-caption)', fontWeight: 700, color: 'var(--color-primary)', textTransform: 'uppercase', marginBottom: 4 }}>
              Thông Tin Yêu Cầu Chuyến Đi
            </div>

            <div className={styles.quotationContextRow}>
              <span className={styles.quotationContextLabel}>Điểm đón:</span>
              <span style={{ color: 'var(--color-text)', fontWeight: 500 }}>{context.pickup}</span>
            </div>

            <div className={styles.quotationContextRow}>
              <span className={styles.quotationContextLabel}>Điểm giao:</span>
              <span style={{ color: 'var(--color-text)', fontWeight: 500 }}>{context.dropoff}</span>
            </div>

            <div className={styles.quotationContextRow}>
              <span className={styles.quotationContextLabel}>Cự ly di chuyển:</span>
              <span style={{ color: 'var(--color-text)', fontWeight: 600, fontFamily: 'var(--font-mono)' }}>{context.distance}</span>
            </div>

            <div className={styles.quotationContextRow}>
              <span className={styles.quotationContextLabel}>Đồ đạc cần chuyển:</span>
              <span style={{ color: 'var(--color-text)' }}>{context.itemsSummary}</span>
            </div>

            <div className={styles.quotationContextRow}>
              <span className={styles.quotationContextLabel}>Địa hình thực tế:</span>
              <span style={{ color: 'var(--color-text-secondary)' }}>{context.condition}</span>
            </div>
          </div>

          {/* Right Column: Cost Breakdown & Total Reference */}
          <div className={styles.quotationBreakdownPanel}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              <div style={{ fontSize: 'var(--font-size-caption)', fontWeight: 700, color: 'var(--color-text)', textTransform: 'uppercase', marginBottom: 6 }}>
                Bóc Tách Chi Phí Cụ Thể
              </div>

              {breakdown.map((b, idx) => (
                <div key={idx} className={styles.quotationItemRow}>
                  <span>{b.item}</span>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--color-text)' }}>
                    {b.amount}
                  </span>
                </div>
              ))}
            </div>

            <div>
              <div className={styles.quotationTotalRow}>
                <div>
                  <div style={{ fontSize: 'var(--font-size-body)', fontWeight: 700, color: 'var(--color-text)' }}>
                    Tổng Chi Phí Tham Khảo
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>
                    (Bao gồm xe chuyên dụng ngõ hẹp & bốc vác hai đầu)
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
    </section>
  );
};
