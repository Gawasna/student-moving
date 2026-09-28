import React from 'react';

export type GapSize = 'none' | 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface StackProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  gap?: GapSize;
  align?: React.CSSProperties['alignItems'];
  justify?: React.CSSProperties['justifyContent'];
  fullWidth?: boolean;
}

const gapMap: Record<GapSize, string> = {
  none: '0px',
  xs: 'var(--space-1)',
  sm: 'var(--space-2)',
  md: 'var(--space-4)',
  lg: 'var(--space-6)',
  xl: 'var(--space-8)',
};

export const Stack: React.FC<StackProps> = ({
  children,
  gap = 'md',
  align = 'stretch',
  justify = 'flex-start',
  fullWidth = true,
  style,
  className = '',
  ...props
}) => {
  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: gapMap[gap],
        alignItems: align,
        justifyContent: justify,
        width: fullWidth ? '100%' : 'auto',
        ...style,
      }}
      {...props}
    >
      {children}
    </div>
  );
};
