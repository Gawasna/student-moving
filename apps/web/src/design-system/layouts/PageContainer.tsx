import React from 'react';

export interface PageContainerProps {
  children: React.ReactNode;
  maxWidth?: number | string;
}

export const PageContainer: React.FC<PageContainerProps> = ({
  children,
  maxWidth = 1200,
}) => {
  return (
    <div
      style={{
        maxWidth,
        margin: '0 auto',
        padding: '0 var(--space-4)',
        width: '100%',
      }}
    >
      {children}
    </div>
  );
};
