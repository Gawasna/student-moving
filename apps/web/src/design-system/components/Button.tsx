import React from 'react';
import { Button as AntdButton, ButtonProps as AntdButtonProps } from 'antd';

export interface ButtonProps extends Omit<AntdButtonProps, 'type' | 'danger' | 'variant'> {
  variant?: 'primary' | 'default' | 'dashed' | 'text' | 'link' | 'danger';
  children: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'default',
  children,
  style,
  ...props
}) => {
  const isDanger = variant === 'danger';
  const antdType =
    variant === 'primary'
      ? 'primary'
      : variant === 'dashed'
      ? 'dashed'
      : variant === 'text'
      ? 'text'
      : variant === 'link'
      ? 'link'
      : isDanger
      ? 'primary'
      : 'default';

  return (
    <AntdButton
      type={antdType}
      danger={isDanger}
      style={{
        fontWeight: 500,
        borderRadius: 'var(--radius-md)',
        ...style,
      }}
      {...props}
    >
      {children}
    </AntdButton>
  );
};
