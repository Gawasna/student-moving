import React from 'react';

export interface HeadingProps extends React.HTMLAttributes<HTMLHeadingElement> {
  level?: 1 | 2 | 3;
  children: React.ReactNode;
}

export const Heading: React.FC<HeadingProps> = ({
  level = 2,
  children,
  style,
  className = '',
  ...props
}) => {
  const Component = (`h${level}` as unknown) as React.ElementType;

  const getStyles = (): React.CSSProperties => {
    switch (level) {
      case 1:
        return {
          fontSize: 'var(--font-size-h1)',
          lineHeight: 'var(--line-height-h1)',
          fontWeight: 'var(--font-weight-semibold)',
          color: 'var(--color-text)',
          margin: 0,
        };
      case 2:
        return {
          fontSize: 'var(--font-size-h2)',
          lineHeight: 'var(--line-height-h2)',
          fontWeight: 'var(--font-weight-semibold)',
          color: 'var(--color-text)',
          margin: 0,
        };
      case 3:
        return {
          fontSize: 'var(--font-size-h3)',
          lineHeight: 'var(--line-height-h3)',
          fontWeight: 'var(--font-weight-semibold)',
          color: 'var(--color-text)',
          margin: 0,
        };
    }
  };

  return (
    <Component className={className} style={{ ...getStyles(), ...style }} {...props}>
      {children}
    </Component>
  );
};
