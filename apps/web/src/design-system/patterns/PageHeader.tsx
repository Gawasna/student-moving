import React from 'react';
import { Heading } from '../primitives/Heading';
import { Text } from '../primitives/Text';

export interface PageHeaderProps {
  title: string;
  description?: string;
  breadcrumb?: React.ReactNode;
  actions?: React.ReactNode;
  status?: React.ReactNode;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  description,
  breadcrumb,
  actions,
  status,
}) => {
  return (
    <div
      style={{
        marginBottom: 'var(--space-6)',
        borderBottom: 'var(--border-default)',
        paddingBottom: 'var(--space-4)',
      }}
    >
      {breadcrumb && <div style={{ marginBottom: 'var(--space-2)' }}>{breadcrumb}</div>}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 'var(--space-3)',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
            <Heading level={1}>{title}</Heading>
            {status}
          </div>
          {description && (
            <div style={{ marginTop: 'var(--space-1)' }}>
              <Text variant="secondary">{description}</Text>
            </div>
          )}
        </div>

        {actions && <div style={{ display: 'flex', gap: 'var(--space-2)' }}>{actions}</div>}
      </div>
    </div>
  );
};
