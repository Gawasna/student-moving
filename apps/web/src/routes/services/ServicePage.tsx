import React from 'react';
import { ServiceIntro } from './components/ServiceIntro';
import { ServiceIndex } from './components/ServiceIndex';
import { ServiceOverview } from './components/ServiceOverview';
import { WhatWeHandle } from './components/WhatWeHandle';
import { ServiceWorkflow } from './components/ServiceWorkflow';
import { WhatIsIncluded } from './components/WhatIsIncluded';
import { CustomerPreparation } from './components/CustomerPreparation';
import { SpecialCases } from './components/SpecialCases';
import { OperationalAssurance } from './components/OperationalAssurance';
import { ServiceFAQ } from './components/ServiceFAQ';
import { ServiceBookingCTA } from './components/ServiceBookingCTA';
import { FieldSectionBackdrop } from '@/components/field-media';
import styles from './ServicePage.module.css';

export interface ServicePageProps {
  onNavigateBooking: () => void;
  onNavigatePricing?: () => void;
}

export const ServicePage: React.FC<ServicePageProps> = ({
  onNavigateBooking,
  onNavigatePricing,
}) => {
  const handleScrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <div className={styles.pageWrapper}>
      {/* 1. Page Intro & Editorial Index (HIGH Typography, LOW Decoration - Content First) */}
      <section
        className={`${styles.section} ${styles.sectionBase}`}
        data-section-title="Giới Thiệu Dịch Vụ"
      >
        <FieldSectionBackdrop
          src="/images/field/dorm-packing.webp"
          variant="hero"
          blur="none"
          opacity={0.85}
          focus="right"
          eager
        />
        <div className={styles.sectionInner}>
          <ServiceIntro
            onNavigateBooking={onNavigateBooking}
            onNavigatePricing={onNavigatePricing}
          />
          <ServiceIndex onSelectSection={handleScrollToSection} />
        </div>
      </section>

      {/* 2. Service Overview (Editorial Two-Column Summary) */}
      <section
        className={`${styles.section} ${styles.sectionWhite}`}
        data-section-title="Tổng Quan Phạm Vi Dịch Vụ"
      >
        <div className={styles.sectionInner}>
          <ServiceOverview />
        </div>
      </section>

      {/* 3. What We Handle (Editorial Numbered Scope List - No Cards) */}
      <section
        className={`${styles.section} ${styles.sectionBase}`}
        data-section-title="Hạng Mục Đồ Đạc Tiếp Nhận"
      >
        <FieldSectionBackdrop
          src="/images/field/truck-organizing.webp"
          variant="canvas"
          blur="soft"
          opacity={0.4}
          focus="center"
        />
        <div className={styles.sectionInner}>
          <WhatWeHandle />
        </div>
      </section>

      {/* 4. Service Workflow (Primary Visual Anchor - Connected Timeline) */}
      <section
        className={`${styles.section} ${styles.sectionWhite}`}
        data-section-title="Quy Trình Thực Địa 5 Bước"
      >
        <div className={styles.sectionInner}>
          <ServiceWorkflow />
        </div>
      </section>

      {/* 5. What Is Included (Execution Activities Checklist) */}
      <section
        className={`${styles.section} ${styles.sectionBase}`}
        data-section-title="Chi Tiết Công Việc Thực Hiện"
      >
        <div className={styles.sectionInner}>
          <WhatIsIncluded />
        </div>
      </section>

      {/* 6. Customer Preparation (Lightweight Preparation Utility) */}
      <section
        className={`${styles.section} ${styles.sectionWhite}`}
        data-section-title="Khách Hàng Cần Chuẩn Bị"
      >
        <FieldSectionBackdrop
          src="/images/field/dorm-packing.webp"
          variant="white"
          blur="soft"
          opacity={0.4}
          focus="center"
        />
        <div className={styles.sectionInner}>
          <CustomerPreparation />
        </div>
      </section>

      {/* 7. Special Cases & Limitations (Factual Limitations Notice) */}
      <section
        className={`${styles.section} ${styles.sectionBase}`}
        data-section-title="Trường Hợp Đặc Thù & Giới Hạn"
      >
        <div className={styles.sectionInner}>
          <SpecialCases />
        </div>
      </section>

      {/* 8. Operational Assurance (Secondary Visual Anchor - Asymmetrical Proof) */}
      <section
        className={`${styles.section} ${styles.sectionTinted}`}
        data-section-title="Cam Kết Vận Hành & An Toàn"
      >
        <FieldSectionBackdrop
          src="/images/field/loading-truck-building.webp"
          variant="tinted"
          blur="soft"
          opacity={0.4}
          focus="center"
        />
        <div className={styles.sectionInner}>
          <OperationalAssurance />
        </div>
      </section>

      {/* 9. Service FAQ (Service-Focused Q&A) */}
      <section
        className={`${styles.section} ${styles.sectionWhite}`}
        data-section-title="Giải Đáp Dịch Vụ (FAQ)"
      >
        <div className={styles.sectionInner}>
          <ServiceFAQ />
        </div>
      </section>

      {/* 10. Service Booking CTA (Contained Action Panel) */}
      <section
        className={`${styles.section} ${styles.sectionBase}`}
        data-section-title="Đăng Ký Chuyển Trọ"
      >
        <FieldSectionBackdrop
          src="/images/field/packing-room.webp"
          variant="canvas"
          blur="soft"
          opacity={0.42}
          focus="center"
        />
        <div className={styles.sectionInner}>
          <ServiceBookingCTA
            onNavigateBooking={onNavigateBooking}
            onNavigatePricing={onNavigatePricing}
          />
        </div>
      </section>
    </div>
  );
};
