import React from 'react';
import { Heading, Text, Stack } from '@/design-system';
import { handleCategories } from '../data/services.data';
import styles from '../ServicePage.module.css';

export const WhatWeHandle: React.FC = () => {
  return (
    <section
      id="scope"
      aria-labelledby="what-we-handle-heading"
      className={styles.sectionScrollTarget}
    >
      <Stack gap="xs">
        <Heading level={2} id="what-we-handle-heading" className={styles.sectionHeading}>
          Phạm Vi Đồ Đạc Hỗ Trợ
        </Heading>
        <Text variant="secondary" className={styles.sectionLeadText}>
          Phân loại chi tiết các nhóm vật dụng phổ biến của sinh viên nằm trong danh mục vận chuyển tiêu chuẩn.
        </Text>
      </Stack>

      <div className={styles.handleEditorialList}>
        {handleCategories.map((cat) => (
          <div key={cat.id} className={styles.handleRow}>
            {/* Number Index */}
            <span className={styles.handleNum}>{cat.index}</span>

            {/* Category Meta */}
            <div className={styles.handleMeta}>
              <span className={styles.handleCategoryName}>{cat.title}</span>
              <span className={styles.handleCategorySub}>{cat.subtitle}</span>
            </div>

            {/* Items List */}
            <div className={styles.handleRowItems}>
              {cat.items.map((item, idx) => (
                <div key={idx} className={styles.handleItemBullet}>
                  <span className={styles.handleBulletDot} aria-hidden="true" />
                  <span>{item}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
