import React from 'react';
import { Text } from '../primitives/Text';

export interface FormFieldProps {
  label: string;
  required?: boolean;
  helperText?: string;
  error?: string;
  children: React.ReactNode;
  id?: string;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  required = false,
  helperText,
  error,
  children,
  id,
}) => {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)', width: '100%' }}>
      <label
        htmlFor={id}
        style={{
          fontSize: 'var(--font-size-label)',
          lineHeight: 'var(--line-height-label)',
          fontWeight: 'var(--font-weight-medium)',
          color: 'var(--color-text)',
          display: 'flex',
          alignItems: 'center',
          gap: 'var(--space-1)',
        }}
      >
        <span>{label}</span>
        {required && (
          <span style={{ color: 'var(--color-danger)' }} aria-hidden="true">
            *
          </span>
        )}
      </label>

      <div>{children}</div>

      {error ? (
        <Text variant="danger" style={{ fontSize: 'var(--font-size-caption)' }} role="alert">
          {error}
        </Text>
      ) : helperText ? (
        <Text variant="caption">{helperText}</Text>
      ) : null}
    </div>
  );
};
