import React from 'react';
import { Heading, Text, Stack } from '@/design-system';
import { referencePrices } from '../data/pricing.mock';
import styles from '../PricingPage.module.css';

export const PricingTable: React.FC = () => {
  return (
    <section
      id="reference-pricing"
      aria-labelledby="reference-pricing-heading"
      className={styles.sectionScrollTarget}
    >
      <Stack gap="xs">
        <Heading level={2} id="reference-pricing-heading" className={styles.sectionHeading}>
          Bảng Giá Tham Khảo Theo Quy Mô
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          Khung giá minh họa giúp sinh viên dự toán ngân sách trước khi gửi yêu cầu tiếp nhận.
        </Text>
      </Stack>

      <div className={styles.tableContainer}>
        <table className={styles.pricingTable} aria-label="Bảng giá tham khảo dịch vụ chuyển trọ">
          <thead className={styles.pricingTableHeader}>
            <tr>
              <th scope="col" className={styles.colScale}>Quy Mô Yêu Cầu</th>
              <th scope="col" className={styles.colItems}>Hồ Sơ Đồ Đạc Tiêu Biểu</th>
              <th scope="col" className={styles.colPrice}>Mức Giá Tham Khảo</th>
            </tr>
          </thead>
          <tbody>
            {referencePrices.map((item) => (
              <tr key={item.id} className={styles.pricingTableRow}>
                {/* Column 1: Category & Brief */}
                <td className={styles.pricingTableCell}>
                  <div className={styles.categoryTitle}>{item.category}</div>
                  <div className={styles.categorySub}>{item.description}</div>
                </td>

                {/* Column 2: Typical Belongings */}
                <td className={styles.pricingTableCell}>
                  <ul className={styles.typicalItemsList}>
                    {item.typicalItems.map((typ, idx) => (
                      <li key={idx}>{typ}</li>
                    ))}
                  </ul>
                </td>

                {/* Column 3: Reference Price Range */}
                <td className={`${styles.pricingTableCell} ${styles.priceColumn}`}>
                  <div className={styles.priceTag}>{item.priceRange}</div>
                  <span className={styles.priceSemanticBadge}>Giá tham khảo</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={styles.tableFootnote}>
        * Lưu ý: Mức giá trên mang tính chất minh họa tham khảo. Chi phí thực tế được nhân viên liên hệ xác thực và thống nhất rõ ràng theo cự ly và địa hình cụ thể của chuyến đi.
      </div>
    </section>
  );
};
