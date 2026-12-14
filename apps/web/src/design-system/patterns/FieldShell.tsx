import React from 'react';
import { Box } from '../primitives/Box';
import { Stack } from '../primitives/Stack';
import { Heading } from '../primitives/Heading';
import { Text } from '../primitives/Text';

export interface FieldShellProps {
  jobContext: React.ReactNode;
  stepNumber: number;
  totalSteps: number;
  stepTitle: string;
  stepDescription?: string;
  children: React.ReactNode;
  primaryAction: React.ReactNode;
  secondaryActions?: React.ReactNode;
}

export const FieldShell: React.FC<FieldShellProps> = ({
  jobContext,
  stepNumber,
  totalSteps,
  stepTitle,
  stepDescription,
  children,
  primaryAction,
  secondaryActions,
}) => {
  return (
    <div
      style={{
        maxWidth: 720,
        margin: '0 auto',
        padding: 'var(--space-4)',
        paddingBottom: '100px', // Space for fixed bottom action bar on mobile
      }}
    >
      <Stack gap="md">
        {/* Job Context Strip */}
        <Box
          surface="subtle"
          border
          radius="md"
          padding="var(--space-3) var(--space-4)"
        >
          {jobContext}
        </Box>

        {/* Operational Step Header */}
        <div style={{ borderBottom: 'var(--border-default)', paddingBottom: 'var(--space-3)' }}>
          <Text variant="caption" weight="medium" style={{ color: 'var(--color-primary)' }}>
            Bước {stepNumber} / {totalSteps}
          </Text>
          <Heading level={2} style={{ marginTop: '2px' }}>
            {stepTitle}
          </Heading>
          {stepDescription && (
            <div style={{ marginTop: 'var(--space-1)' }}>
              <Text variant="secondary">{stepDescription}</Text>
            </div>
          )}
        </div>

        {/* Immediate Task Content */}
        <div style={{ minHeight: '300px' }}>{children}</div>
      </Stack>

      {/* Sticky Bottom Action Bar */}
      <div
        style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          backgroundColor: 'var(--color-surface)',
          borderTop: 'var(--border-default)',
          boxShadow: 'var(--shadow-subtle)',
          padding: 'var(--space-3) var(--space-4)',
          zIndex: 100,
        }}
      >
        <div
          style={{
            maxWidth: 720,
            margin: '0 auto',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 'var(--space-2)',
          }}
        >
          <div style={{ maxWidth: '100%' }}>{secondaryActions}</div>
          <div
            style={{
              flex: '1 1 200px',
              minWidth: 0,
              display: 'flex',
              justifyContent: 'flex-end',
              maxWidth: '100%',
            }}
          >
            {primaryAction}
          </div>
        </div>
      </div>
    </div>
  );
};
