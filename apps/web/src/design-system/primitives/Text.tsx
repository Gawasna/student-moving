import React from 'react';

export type TextVariant =
  | 'body'
  | 'body-sm'
  | 'secondary'
  | 'muted'
  | 'caption'
  | 'danger'
  | 'success'
  | 'warning'
  | 'code';

export interface TextProps extends React.HTMLAttributes<HTMLSpanElement> {
  children: React.ReactNode;
  variant?: TextVariant;
  weight?: 'regular' | 'medium' | 'semibold';
  as?: React.ElementType;
}

export const Text: React.FC<TextProps> = ({
  children,
  variant = 'body',
  weight,
  as: Component = variant === 'caption' ? 'small' : variant === 'code' ? 'code' : 'span',
  style,
  className = '',
  ...props
}) => {
  const getStyles = (): React.CSSProperties => {
    const s: React.CSSProperties = {
      fontFamily: variant === 'code' ? 'var(--font-mono)' : 'inherit',
    };

    switch (variant) {
      case 'body':
        s.fontSize = 'var(--font-size-body)';
        s.lineHeight = 'var(--line-height-body)';
        s.color = 'var(--color-text)';
        break;
      case 'body-sm':
        s.fontSize = 'var(--font-size-body-sm)';
        s.lineHeight = 'var(--line-height-body-sm)';
        s.color = 'var(--color-text)';
        break;
      case 'secondary':
        s.fontSize = 'var(--font-size-body)';
        s.lineHeight = 'var(--line-height-body)';
        s.color = 'var(--color-text-secondary)';
        break;
      case 'muted':
        s.fontSize = 'var(--font-size-body-sm)';
        s.lineHeight = 'var(--line-height-body-sm)';
        s.color = 'var(--color-text-muted)';
        break;
      case 'caption':
        s.fontSize = 'var(--font-size-caption)';
        s.lineHeight = 'var(--line-height-caption)';
        s.color = 'var(--color-text-muted)';
        break;
      case 'danger':
        s.color = 'var(--color-danger)';
        break;
      case 'success':
        s.color = 'var(--color-success)';
        break;
      case 'warning':
        s.color = 'var(--color-warning)';
        break;
      case 'code':
        s.fontSize = 'var(--font-size-body-sm)';
        s.backgroundColor = 'var(--color-surface-subtle)';
        s.padding = '2px 4px';
        s.borderRadius = 'var(--radius-sm)';
        s.border = '1px solid var(--color-border)';
        break;
    }

    if (weight) {
      s.fontWeight =
        weight === 'regular'
          ? 'var(--font-weight-regular)'
          : weight === 'medium'
          ? 'var(--font-weight-medium)'
          : 'var(--font-weight-semibold)';
    }

    return { ...s, ...style };
  };

  return (
    <Component className={className} style={getStyles()} {...props}>
      {children}
    </Component>
  );
};
