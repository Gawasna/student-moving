import React from 'react';
import { Tag } from 'antd';
import { AlertTriangle, CheckCircle2, HelpCircle, ShieldAlert } from 'lucide-react';
import { ItemCondition } from '@student-moving/shared';

export interface DamageBadgeProps {
  condition: ItemCondition;
  degraded?: boolean;
}

const CONDITION_META: Record<
  ItemCondition,
  { color: string; label: string; Icon: React.ComponentType<{ size?: number | string }> }
> = {
  [ItemCondition.GOOD]: {
    color: 'success',
    label: 'Tốt',
    Icon: CheckCircle2,
  },
  [ItemCondition.MINOR_DAMAGE]: {
    color: 'warning',
    label: 'Trầy xước nhẹ',
    Icon: AlertTriangle,
  },
  [ItemCondition.DAMAGED]: {
    color: 'error',
    label: 'Hư hại',
    Icon: ShieldAlert,
  },
  [ItemCondition.UNKNOWN]: {
    color: 'default',
    label: 'Chưa kiểm định',
    Icon: HelpCircle,
  },
};

export const DamageBadge: React.FC<DamageBadgeProps> = ({ condition, degraded = false }) => {
  const meta = CONDITION_META[condition] ?? CONDITION_META[ItemCondition.UNKNOWN];
  const Icon = meta.Icon;

  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-1)', flexWrap: 'wrap' }}>
      <Tag
        color={meta.color}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          margin: 0,
          borderRadius: 'var(--radius-sm)',
          fontSize: 'var(--font-size-caption)',
          fontWeight: 'var(--font-weight-medium)',
        }}
      >
        <Icon size={13} aria-hidden="true" />
        <span>{meta.label}</span>
      </Tag>
      {degraded && (
        <Tag
          color="error"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 4,
            margin: 0,
            borderRadius: 'var(--radius-sm)',
            fontSize: 'var(--font-size-caption)',
            fontWeight: 'var(--font-weight-bold)',
          }}
        >
          <AlertTriangle size={13} aria-hidden="true" />
          <span>Suy giảm tình trạng</span>
        </Tag>
      )}
    </span>
  );
};
