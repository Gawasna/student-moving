import React, { useState } from 'react';
import { STUDENT_MOVING_CATALOG } from '@student-moving/shared';
import { Box, Stack, Inline, Text, Heading, Button } from '@/design-system';
import { Plus, Minus, Calculator, RotateCcw } from 'lucide-react';
import styles from '../CustomerBookingPage.module.css';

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
      surface="subtle"
      border
      radius="md"
      className={styles.estimatorBox}
    >
      <Stack gap="md">
        <Inline justify="space-between" align="center" wrap className={styles.estimatorHeader}>
          <Inline gap="xs" align="center" className={styles.estimatorTitleGroup}>
            <Calculator size={18} className={styles.estimatorTitleIcon} aria-hidden="true" />
            <Heading level={3} className={styles.sectionHeading}>
              Công cụ tính thể tích đồ trọ (Volume Estimator)
            </Heading>
          </Inline>
          <Button
            variant="secondary"
            size="small"
            onClick={handleReset}
            className={styles.estimatorResetBtn}
            icon={<RotateCcw size={14} aria-hidden="true" />}
          >
            Xóa chọn
          </Button>
        </Inline>

        <p className={styles.captionText}>
          Chọn số lượng các món đồ dùng sinh viên phổ biến bên dưới để ước lượng tổng thể tích chính xác.
        </p>

        <div className={styles.estimatorGrid}>
          {STUDENT_MOVING_CATALOG.map((item) => {
            const count = quantities[item.id] || 0;
            return (
              <div key={item.id} className={styles.estimatorItemCard}>
                <div className={styles.estimatorItemMeta}>
                  <Text weight="medium" variant="body-sm" className={styles.smallText}>
                    {item.name}
                  </Text>
                  <span className={styles.microText}>
                    {item.volumeM3} m³ / món
                  </span>
                </div>

                <Inline gap="xs" align="center" className={styles.estimatorQtyGroup}>
                  <Button
                    variant="secondary"
                    htmlType="button"
                    onClick={() => handleUpdate(item.id, -1)}
                    disabled={count === 0}
                    className={styles.qtyButton}
                    aria-label={`Giảm số lượng ${item.name}`}
                  >
                    <Minus size={16} aria-hidden="true" />
                  </Button>

                  <div className={styles.qtyValue} aria-live="polite">
                    {count}
                  </div>

                  <Button
                    variant="secondary"
                    htmlType="button"
                    onClick={() => handleUpdate(item.id, 1)}
                    className={styles.qtyButton}
                    aria-label={`Tăng số lượng ${item.name}`}
                  >
                    <Plus size={16} aria-hidden="true" />
                  </Button>
                </Inline>
              </div>
            );
          })}
        </div>

        <Box
          surface="default"
          radius="md"
          className={styles.estimatorSummaryBox}
        >
          <Inline justify="space-between" align="center" wrap className={styles.estimatorSummaryRow}>
            <div className={styles.estimatorSummaryMeta}>
              <span className={styles.captionText}>
                Tổng thể tích đồ đã chọn:
              </span>
              <span className={styles.estimatorTotalValue}>
                {roundedVolume > 0 ? `${roundedVolume} m³` : '0 m³ (Chưa chọn đồ)'}
              </span>
            </div>

            <Button
              variant="primary"
              onClick={() => onApplyVolume(roundedVolume > 0 ? roundedVolume : 1.0)}
              className={styles.estimatorApplyBtn}
            >
              Áp dụng thể tích ({roundedVolume > 0 ? `${roundedVolume} m³` : '1.0 m³'})
            </Button>
          </Inline>
        </Box>
      </Stack>
    </Box>
  );
};
