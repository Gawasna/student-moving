import React from 'react';
import { Button as AntdButton, ButtonProps as AntdButtonProps } from 'antd';
import styles from './Button.module.css';

export type ButtonVariant =
  | 'primary'
  | 'accent'
  | 'secondary'
  | 'default'
  | 'dashed'
  | 'text'
  | 'ghost'
  | 'danger'
  | 'link';

export interface ButtonProps extends Omit<AntdButtonProps, 'type' | 'danger' | 'variant'> {
  variant?: ButtonVariant;
  touchSize?: 'default' | 'field';
  children?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement | HTMLAnchorElement, ButtonProps>(
  ({ variant = 'default', touchSize = 'default', children, className = '', ...props }, ref) => {
    const isDanger = variant === 'danger';
    const antdType: AntdButtonProps['type'] =
      variant === 'primary' || variant === 'accent' || isDanger
        ? 'primary'
        : variant === 'dashed'
          ? 'dashed'
          : variant === 'text' || variant === 'ghost'
            ? 'text'
            : variant === 'link'
              ? 'link'
              : 'default';

    const variantClass =
      variant === 'accent'
        ? styles.accent
        : variant === 'secondary'
          ? styles.secondary
          : variant === 'ghost'
            ? styles.ghost
            : '';

    const touchClass = touchSize === 'field' ? styles.fieldTouch : '';

    const combinedClassName = [styles.button, variantClass, touchClass, className]
      .filter(Boolean)
      .join(' ');

    return (
      <AntdButton
        ref={ref}
        type={antdType}
        danger={isDanger}
        className={combinedClassName}
        {...props}
      >
        {children}
      </AntdButton>
    );
  }
);

Button.displayName = 'Button';
