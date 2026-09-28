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
    padding,
    margin,
    backgroundColor:
      surface === 'subtle'
        ? 'var(--color-surface-subtle)'
        : surface === 'raised'
        ? 'var(--color-surface-raised)'
        : surface === 'default'
        ? 'var(--color-surface)'
        : undefined,
    border:
      border === true
        ? 'var(--border-default)'
        : typeof border === 'string'
        ? border
        : undefined,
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
