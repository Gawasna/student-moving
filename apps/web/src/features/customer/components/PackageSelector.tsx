import React from 'react';
import { SERVICE_PACKAGES, ServicePackage } from '@student-moving/shared';
import { Stack, Inline, Text, Heading, StatusBadge, Button } from '@/design-system';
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
      <Inline justify="space-between" align="center" className={styles.packageHeader}>
        <Text weight="semibold" variant="body">
          Chọn gói chuyển trọ nhanh (Tùy chọn)
        </Text>
        <Text variant="secondary" className={styles.captionText}>
          Tự động điền thể tích sàn đề xuất
        </Text>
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
              <Inline justify="space-between" align="flex-start" className={styles.packageCardTop}>
                <Inline gap="xs" align="center">
                  <PackageIcon size={16} className={styles.packageCardIcon} aria-hidden="true" />
                  <Heading level={3} className={styles.packageCardTitle}>
                    {pkg.name}
                  </Heading>
                </Inline>
                {isSelected ? (
                  <StatusBadge status="ACTIVE" label="Đã chọn" />
                ) : (
                  <span className={styles.packageVolumeRange}>
                    {pkg.minVolumeM3} - {pkg.maxVolumeM3} m³
                  </span>
                )}
              </Inline>

              <Text variant="secondary" className={styles.captionText}>
                {pkg.tagline}
              </Text>

              <Inline gap="xs" align="center" className={styles.packageVehicleRow}>
                <Truck size={13} className={styles.packageVehicleIcon} aria-hidden="true" />
                <Text variant="secondary" className={styles.microText}>
                  {pkg.recommendedVehicle}
                </Text>
              </Inline>
            </Button>
          );
        })}
      </div>
    </Stack>
  );
};
