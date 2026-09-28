import React from 'react';

export interface PageShellProps {
  children: React.ReactNode;
  maxWidth?: number | string;
  style?: React.CSSProperties;
}

export const PageShell: React.FC<PageShellProps> = ({
  children,
  maxWidth = 1140,
  style,
}) => {
  return (
    <div
      style={{
        maxWidth,
        margin: '0 auto',
        padding: 'var(--space-6) var(--space-4)',
        width: '100%',
        ...style,
      }}
    >
      {children}
    </div>
  );
};
