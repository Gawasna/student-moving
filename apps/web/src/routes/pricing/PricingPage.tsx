import React from 'react';
import { PricingIntro } from './components/PricingIntro';
import { PricingPrinciple } from './components/PricingPrinciple';
import { PriceFactors } from './components/PriceFactors';
import { PricingTable } from './components/PricingTable';
import { ExampleQuotation } from './components/ExampleQuotation';
import { CostConditions } from './components/CostConditions';
import { PricingNotes } from './components/PricingNotes';
import { PricingFAQ } from './components/PricingFAQ';
import { PricingBookingCTA } from './components/PricingBookingCTA';
import { FieldSectionBackdrop } from '@/components/field-media';
import styles from './PricingPage.module.css';

export interface PricingPageProps {
  onNavigateBooking: () => void;
  onNavigateServices?: () => void;
}

export const PricingPage: React.FC<PricingPageProps> = ({
  onNavigateBooking,
  onNavigateServices,
}) => {
  return (
    <div className={styles.pageWrapper}>
      {/* 1. Page Intro (HIGH Typography, LOW Decoration - Data First) */}
      <section
        className={`${styles.section} ${styles.sectionBase}`}
        data-section-title="Biểu Phí Chuyển Trọ Sinh Viên"
      >
        <FieldSectionBackdrop
          src="/images/field/truck-organizing.webp"
          variant="hero"
          blur="none"
          opacity={0.85}
          focus="right"
          eager
        />
        <div className={styles.sectionInner}>
          <PricingIntro
            onNavigateBooking={onNavigateBooking}
            onNavigateServices={onNavigateServices}
          />
        </div>
      </section>

      {/* 2. Pricing Principle (MEDIUM - Rationale Behind Fair Pricing) */}
      <section
        className={`${styles.section} ${styles.sectionWhite}`}
        data-section-title="Nguyên Tắc Tính Giá Minh Bạch"
      >
        <div className={styles.sectionInner}>
          <PricingPrinciple />
        </div>
      </section>

      {/* 3. Price Factors (MEDIUM - Editorial Two-Column Factors List) */}
      <section
        className={`${styles.section} ${styles.sectionWhite}`}
        data-section-title="Yếu Tố Cấu Thành Chi Phí"
      >
        <div className={styles.sectionInner}>
          <PriceFactors />
        </div>
      </section>

      {/* 4. Reference Pricing (HIGH - Primary Visual Anchor: Business Table) */}
      <section
        className={`${styles.section} ${styles.sectionBase}`}
        data-section-title="Bảng Giá Dịch Vụ Tham Khảo"
      >
        <FieldSectionBackdrop
          src="/images/field/stairs-carry.webp"
          variant="canvas"
          blur="soft"
          opacity={0.4}
          focus="center"
        />
        <div className={styles.sectionInner}>
          <PricingTable />
        </div>
      </section>

      {/* 5. Example Quotation (HIGH - Secondary Visual Anchor: Quotation Document) */}
      <section
        className={`${styles.section} ${styles.sectionTinted}`}
        data-section-title="Báo Giá Mẫu Minh Họa"
      >
        <div className={styles.sectionInner}>
          <ExampleQuotation />
        </div>
      </section>

      {/* 6. Additional Cost Conditions (MEDIUM - Structured Notice) */}
      <section
        className={`${styles.section} ${styles.sectionBase}`}
        data-section-title="Quy Định Phụ Phí Phát Sinh"
      >
        <FieldSectionBackdrop
          src="/images/field/stairs-carry.webp"
          variant="canvas"
          blur="soft"
          opacity={0.4}
          focus="center"
        />
        <div className={styles.sectionInner}>
          <CostConditions />
        </div>
      </section>

      {/* 7. Pricing Notes (LOW - Factual Disclosures) */}
      <section
        className={`${styles.section} ${styles.sectionWhite}`}
        data-section-title="Lưu Ý Quan Trọng Khi Thanh Toán"
      >
        <div className={styles.sectionInner}>
          <PricingNotes />
        </div>
      </section>

      {/* 8. Pricing FAQ (LOW - Service Pricing Clarifications) */}
      <section
        className={`${styles.section} ${styles.sectionBase}`}
        data-section-title="Giải Đáp Chi Phí (FAQ)"
      >
        <div className={styles.sectionInner}>
          <PricingFAQ />
        </div>
      </section>

      {/* 9. Booking CTA (HIGH - Contained Action Conclusion) */}
      <section
        className={`${styles.section} ${styles.sectionWhite}`}
        data-section-title="Dự Toán Chi Phí & Đặt Dịch Vụ"
      >
        <FieldSectionBackdrop
          src="/images/field/team-alley-moving.webp"
          variant="white"
          blur="soft"
          opacity={0.42}
          focus="center"
        />
        <div className={styles.sectionInner}>
          <PricingBookingCTA
            onNavigateBooking={onNavigateBooking}
            onNavigateServices={onNavigateServices}
          />
        </div>
      </section>
    </div>
  );
};
