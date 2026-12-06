import React from 'react';
import { SERVICE_PACKAGES, ServicePackage } from '@student-moving/shared';
import { Stack, Inline, Text, StatusBadge, Button } from '@/design-system';
import { Truck, Package as PackageIcon } from 'lucide-react';
import styles from '../CustomerBookingPage.module.css';

export interface PackageSelectorProps {
  selectedPackageId: string | null;
  onSelectPackage: (pkg: ServicePackage) => void;
}

export const PackageSelector: React.FC<PackageSelectorProps> = ({
  selectedPackageId,
  onSelectPackage,
}) => {
  return (
    <Stack gap="sm">
      <Inline justify="space-between" align="center" wrap className={styles.packageHeader}>
        <Text weight="semibold" variant="body">
          Chọn gói chuyển trọ nhanh (Tùy chọn)
        </Text>
        <span className={styles.captionText}>
          Tự động điền thể tích sàn đề xuất
        </span>
      </Inline>

      <div className={styles.packageGrid}>
        {SERVICE_PACKAGES.map((pkg) => {
          const isSelected = selectedPackageId === pkg.id;
          return (
            <Button
              key={pkg.id}
              variant="ghost"
              htmlType="button"
              onClick={() => onSelectPackage(pkg)}
              className={`${styles.packageCard} ${isSelected ? styles.packageCardSelected : ''}`.trim()}
              aria-pressed={isSelected}
            >
              <Inline justify="space-between" align="flex-start" wrap className={styles.packageCardTop}>
                <Inline gap="xs" align="flex-start" className={styles.packageCardTitleGroup}>
                  <PackageIcon size={16} className={styles.packageCardIcon} aria-hidden="true" />
                  <h3 className={styles.packageCardTitle}>
                    {pkg.name}
                  </h3>
                </Inline>
                {isSelected ? (
                  <StatusBadge status="ACTIVE" label="Đã chọn" />
                ) : (
                  <span className={styles.packageVolumeRange}>
                    {pkg.minVolumeM3} - {pkg.maxVolumeM3} m³
                  </span>
                )}
              </Inline>

              <p className={styles.captionText}>
                {pkg.tagline}
              </p>

              <Inline gap="xs" align="center" className={styles.packageVehicleRow}>
                <Truck size={13} className={styles.packageVehicleIcon} aria-hidden="true" />
                <span className={styles.microText}>
                  {pkg.recommendedVehicle}
                </span>
              </Inline>
            </Button>
          );
        })}
      </div>
    </Stack>
  );
};
