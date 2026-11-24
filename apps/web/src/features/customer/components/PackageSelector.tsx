import React from 'react';
import { SERVICE_PACKAGES, ServicePackage } from '@student-moving/shared';
import { Stack, Inline, Text, Heading, StatusBadge } from '@/design-system';
import { Truck, Package as PackageIcon } from 'lucide-react';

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
      <Inline justify="space-between" align="center">
        <Text weight="semibold" variant="body">
          Chọn gói chuyển trọ nhanh (Tùy chọn)
        </Text>
        <Text variant="secondary" style={{ fontSize: 'var(--font-size-xs)' }}>
          Tự động điền thể tích sàn đề xuất
        </Text>
      </Inline>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 'var(--space-3)',
        }}
      >
        {SERVICE_PACKAGES.map((pkg) => {
          const isSelected = selectedPackageId === pkg.id;
          return (
            <button
              key={pkg.id}
              type="button"
              onClick={() => onSelectPackage(pkg)}
              style={{
                textAlign: 'left',
                background: isSelected ? 'var(--color-primary-subtle, #eff6ff)' : 'var(--color-surface, #ffffff)',
                border: isSelected
                  ? '2px solid var(--color-primary, #2563eb)'
                  : '1px solid var(--color-border, #e2e8f0)',
                borderRadius: 'var(--radius-md, 8px)',
                padding: 'var(--space-3, 12px)',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
                minHeight: '44px',
                display: 'flex',
                flexDirection: 'column',
                gap: 'var(--space-2, 8px)',
                outline: 'none',
              }}
              aria-pressed={isSelected}
            >
              <Inline justify="space-between" align="flex-start">
                <Inline gap="xs" align="center">
                  <PackageIcon size={16} color="var(--color-primary, #2563eb)" />
                  <Heading level={3} style={{ fontSize: 'var(--font-size-sm, 14px)', margin: 0 }}>
                    {pkg.name}
                  </Heading>
                </Inline>
                {isSelected ? (
                  <StatusBadge status="ACTIVE" label="Đã chọn" />
                ) : (
                  <span
                    style={{
                      fontSize: 'var(--font-size-xs, 12px)',
                      color: 'var(--color-text-tertiary, #64748b)',
                    }}
                  >
                    {pkg.minVolumeM3} - {pkg.maxVolumeM3} m³
                  </span>
                )}
              </Inline>

              <Text variant="secondary" style={{ fontSize: 'var(--font-size-xs, 12px)' }}>
                {pkg.tagline}
              </Text>

              <Inline gap="xs" align="center" style={{ marginTop: 'auto', paddingTop: '4px' }}>
                <Truck size={13} color="var(--color-text-secondary, #475569)" />
                <Text variant="secondary" style={{ fontSize: '11px' }}>
                  {pkg.recommendedVehicle}
                </Text>
              </Inline>
            </button>
          );
        })}
      </div>
    </Stack>
  );
};
