import React from 'react';
import { HeroSection } from './components/HeroSection';
import { CustomerSituation } from './components/CustomerSituation';
import { ServiceSnapshot } from './components/ServiceSnapshot';
import { WorkingShotSection } from './components/WorkingShotSection';
import { ProcessPreview } from './components/ProcessPreview';
import { TrustSignals } from './components/TrustSignals';
import { BookingCTA } from './components/BookingCTA';
import styles from './HomePage.module.css';

export interface HomePageProps {
  onNavigateBooking: () => void;
  onNavigateServices: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  onNavigateBooking,
  onNavigateServices,
}) => {
  return (
    <div className={styles.pageWrapper}>
      {/* 1. Hero Section (HIGH - Positioning + Contextual Working Visual) */}
      <section
        className={`${styles.section} ${styles.sectionBase}`}
        data-section-title="Dịch Vụ Chuyển Trọ Sinh Viên"
      >
        <div className={styles.sectionInner}>
          <HeroSection
            onNavigateBooking={onNavigateBooking}
            onNavigateServices={onNavigateServices}
          />
        </div>
      </section>

      {/* 2. Customer Situation (MEDIUM-HIGH - Real Problem Context) */}
      <section
        className={`${styles.section} ${styles.sectionWhite}`}
        data-section-title="Bối Cảnh & Vấn Đề Sinh Viên"
      >
        <div className={styles.sectionInner}>
          <CustomerSituation />
        </div>
      </section>

      {/* 3. Service Snapshot (MEDIUM - 4-stage Compact Preview) */}
      <section
        className={`${styles.section} ${styles.sectionBase}`}
        data-section-title="4 Gói Dịch Vụ Cốt Lõi"
      >
        <div className={styles.sectionInner}>
          <ServiceSnapshot onNavigateServices={onNavigateServices} />
        </div>
      </section>

      {/* 4. Working Shot / Operational Visual (HIGH - Real Contextual Scene) */}
      <section
        className={`${styles.section} ${styles.sectionTinted}`}
        data-section-title="Hình Ảnh Hoạt Động Thực Tế"
      >
        <div className={styles.sectionInner}>
          <WorkingShotSection />
        </div>
      </section>

      {/* 5. How It Works — Preview (MEDIUM - Connected Workflow Preview) */}
      <section
        className={`${styles.section} ${styles.sectionWhite}`}
        data-section-title="Quy Trình Hoạt Động 5 Bước"
      >
        <div className={styles.sectionInner}>
          <ProcessPreview onNavigateServices={onNavigateServices} />
        </div>
      </section>

      {/* 6. Trust Through Process (MEDIUM - 3 Concrete Signals, No Fake Proof) */}
      <section
        className={`${styles.section} ${styles.sectionBase}`}
        data-section-title="Cam Kết Quy Trình & An Toàn"
      >
        <div className={styles.sectionInner}>
          <TrustSignals />
        </div>
      </section>

      {/* 7. Booking CTA (HIGH - Contained Action Panel) */}
      <section
        className={`${styles.section} ${styles.sectionWhite}`}
        data-section-title="Đăng Ký Đặt Dịch Vụ"
      >
        <div className={styles.sectionInner}>
          <BookingCTA
            onNavigateBooking={onNavigateBooking}
            onNavigateServices={onNavigateServices}
          />
        </div>
      </section>
    </div>
  );
};
