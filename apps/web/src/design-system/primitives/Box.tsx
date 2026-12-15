import React from 'react';

export interface BoxProps extends React.HTMLAttributes<HTMLDivElement> {
  as?: React.ElementType;
  children?: React.ReactNode;
  padding?: string;
  margin?: string;
  border?: boolean | string;
  surface?: 'default' | 'subtle' | 'raised';
  radius?: 'none' | 'sm' | 'md' | 'lg';
}

const SPACE_TOKEN_MAP: Record<string, string> = {
  none: '0px',
  xs: 'var(--ds-space-1)',
  sm: 'var(--ds-space-2)',
  md: 'var(--ds-space-4)',
  lg: 'var(--ds-space-6)',
  xl: 'var(--ds-space-8)',
};

function resolveSpaceToken(value?: string): string | undefined {
  if (!value) return undefined;
  return SPACE_TOKEN_MAP[value] ?? value;
}

function resolveBorderToken(border?: boolean | string): string | undefined {
  if (border === true || border === 'default') return 'var(--ds-border-default)';
  if (border === 'strong') return 'var(--ds-border-strong)';
  if (typeof border === 'string') return border;
  return undefined;
}

export const Box: React.FC<BoxProps> = ({
  as: Component = 'div',
  children,
  padding,
  margin,
  border,
  surface,
  radius,
  style,
  className = '',
  ...props
}) => {
  const customStyle: React.CSSProperties = {
    ...style,
    padding: resolveSpaceToken(padding),
    margin: resolveSpaceToken(margin),
    backgroundColor:
      surface === 'subtle'
        ? 'var(--color-surface-subtle)'
        : surface === 'raised'
        ? 'var(--color-surface-raised)'
        : surface === 'default'
        ? 'var(--color-surface)'
        : undefined,
    border: resolveBorderToken(border),
    borderRadius:
      radius === 'sm'
        ? 'var(--radius-sm)'
        : radius === 'md'
        ? 'var(--radius-md)'
        : radius === 'lg'
        ? 'var(--radius-lg)'
        : radius === 'none'
        ? 'var(--radius-none)'
        : undefined,
  };

  return (
    <Component className={className} style={customStyle} {...props}>
      {children}
    </Component>
  );
};
