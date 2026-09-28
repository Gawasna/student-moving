import React from 'react';
import { Empty as AntdEmpty } from 'antd';
import { Text } from '../primitives/Text';

export interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  action,
}) => {
  return (
    <div
      style={{
        padding: 'var(--space-8) var(--space-4)',
        textAlign: 'center',
        border: 'var(--border-default)',
        borderRadius: 'var(--radius-md)',
        backgroundColor: 'var(--color-surface-subtle)',
      }}
    >
      <AntdEmpty
        image={AntdEmpty.PRESENTED_IMAGE_SIMPLE}
        description={
          <div>
            <div style={{ fontWeight: 600, fontSize: 'var(--font-size-body)', color: 'var(--color-text)', marginBottom: 'var(--space-1)' }}>
              {title}
            </div>
            <Text variant="secondary">{description}</Text>
          </div>
        }
      >
        {action && <div style={{ marginTop: 'var(--space-4)' }}>{action}</div>}
      </AntdEmpty>
    </div>
  );
};
