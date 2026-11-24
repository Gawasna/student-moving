import React, { useState } from 'react';
import { STUDENT_MOVING_CATALOG } from '@student-moving/shared';
import { Box, Stack, Inline, Text, Heading, Button } from '@/design-system';
import { Plus, Minus, Calculator, RotateCcw } from 'lucide-react';

export interface VolumeEstimatorProps {
  currentVolume?: number;
  onApplyVolume: (vol: number) => void;
}

export const VolumeEstimator: React.FC<VolumeEstimatorProps> = ({
  onApplyVolume,
}) => {
  const [quantities, setQuantities] = useState<Record<string, number>>(() => ({
    desk: 1,
    'mini-fridge': 1,
    'box-standard': 4,
    fan: 1,
    'single-mattress': 1,
    'bookshelf-wardrobe': 1,
  }));

  const handleUpdate = (id: string, delta: number) => {
    setQuantities((prev) => {
      const current = prev[id] || 0;
      const next = Math.max(0, Math.min(20, current + delta));
      return { ...prev, [id]: next };
    });
  };

  const handleReset = () => {
    const empty: Record<string, number> = {};
    STUDENT_MOVING_CATALOG.forEach((item) => {
      empty[item.id] = 0;
    });
    setQuantities(empty);
  };

  // Calculate total volume
  const totalVolume = STUDENT_MOVING_CATALOG.reduce((acc, item) => {
    const count = quantities[item.id] || 0;
    return acc + count * item.volumeM3;
  }, 0);

  const roundedVolume = Math.round(totalVolume * 10) / 10;

  return (
    <Box
      surface="default"
      border
      radius="md"
      padding="var(--space-4)"
      style={{
        background: 'var(--color-surface-subtle, #f8fafc)',
        borderColor: 'var(--color-border-subtle, #e2e8f0)',
      }}
    >
      <Stack gap="md">
        <Inline justify="space-between" align="center">
          <Inline gap="xs" align="center">
            <Calculator size={18} color="var(--color-primary, #2563eb)" />
            <Heading level={3} style={{ fontSize: 'var(--font-size-base, 16px)', margin: 0 }}>
              Công cụ tính thể tích đồ trọ (Volume Estimator)
            </Heading>
          </Inline>
          <Button
            variant="default"
            size="small"
            onClick={handleReset}
            style={{ minHeight: '36px' }}
          >
            <RotateCcw size={14} style={{ marginRight: '4px' }} />
            Xóa chọn
          </Button>
        </Inline>

        <Text variant="secondary" style={{ fontSize: 'var(--font-size-xs, 12px)' }}>
          Chọn số lượng các món đồ dùng sinh viên phổ biến bên dưới để ước lượng tổng thể tích chính xác.
        </Text>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
            gap: 'var(--space-3)',
          }}
        >
          {STUDENT_MOVING_CATALOG.map((item) => {
            const count = quantities[item.id] || 0;
            return (
              <div
                key={item.id}
                style={{
                  background: 'var(--color-surface, #ffffff)',
                  border: '1px solid var(--color-border, #e2e8f0)',
                  borderRadius: 'var(--radius-md, 8px)',
                  padding: 'var(--space-3)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 'var(--space-2)',
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Text weight="medium" style={{ fontSize: 'var(--font-size-sm, 14px)' }}>
                    {item.name}
                  </Text>
                  <Text variant="secondary" style={{ fontSize: '11px' }}>
                    {item.volumeM3} m³ / món
                  </Text>
                </div>

                <Inline gap="xs" align="center">
                  <button
                    type="button"
                    onClick={() => handleUpdate(item.id, -1)}
                    disabled={count === 0}
                    style={{
                      width: '44px',
                      height: '44px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: '1px solid var(--color-border, #cbd5e1)',
                      borderRadius: 'var(--radius-md, 6px)',
                      background: count === 0 ? 'var(--color-surface-disabled, #f1f5f9)' : '#ffffff',
                      color: count === 0 ? 'var(--color-text-disabled, #94a3b8)' : '#0f172a',
                      cursor: count === 0 ? 'not-allowed' : 'pointer',
                      outline: 'none',
                    }}
                    aria-label={`Giảm số lượng ${item.name}`}
                  >
                    <Minus size={16} />
                  </button>

                  <div
                    style={{
                      minWidth: '28px',
                      textAlign: 'center',
                      fontWeight: 600,
                      fontSize: 'var(--font-size-sm, 14px)',
                    }}
                  >
                    {count}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleUpdate(item.id, 1)}
                    style={{
                      width: '44px',
                      height: '44px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      border: '1px solid var(--color-border, #cbd5e1)',
                      borderRadius: 'var(--radius-md, 6px)',
                      background: '#ffffff',
                      color: 'var(--color-primary, #2563eb)',
                      cursor: 'pointer',
                      outline: 'none',
                    }}
                    aria-label={`Tăng số lượng ${item.name}`}
                  >
                    <Plus size={16} />
                  </button>
                </Inline>
              </div>
            );
          })}
        </div>

        <Box
          surface="default"
          radius="md"
          padding="var(--space-3)"
          style={{
            background: 'var(--color-primary-subtle, #eff6ff)',
            border: '1px solid var(--color-primary-border, #bfdbfe)',
          }}
        >
          <Inline justify="space-between" align="center" style={{ flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <Text variant="secondary" style={{ fontSize: 'var(--font-size-xs, 12px)' }}>
                Tổng thể tích đồ đã chọn:
              </Text>
              <Text
                weight="semibold"
                style={{
                  fontSize: 'var(--font-size-h3, 18px)',
                  color: 'var(--color-primary, #2563eb)',
                }}
              >
                {roundedVolume > 0 ? `${roundedVolume} m³` : '0 m³ (Chưa chọn đồ)'}
              </Text>
            </div>

            <Button
              variant="primary"
              onClick={() => onApplyVolume(roundedVolume > 0 ? roundedVolume : 1.0)}
              style={{ minHeight: '44px' }}
            >
              Áp dụng thể tích ({roundedVolume > 0 ? `${roundedVolume} m³` : '1.0 m³'})
            </Button>
          </Inline>
        </Box>
      </Stack>
    </Box>
  );
};
