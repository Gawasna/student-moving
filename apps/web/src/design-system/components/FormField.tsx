import React, { useId } from 'react';
import { FormFieldContext } from './FormFieldContext';
import styles from './FormField.module.css';

export interface FormFieldProps {
  label: string;
  required?: boolean;
  helperText?: string;
  error?: string;
  children: React.ReactNode;
  id?: string;
  className?: string;
}

export const FormField: React.FC<FormFieldProps> = ({
  label,
  required = false,
  helperText,
  error,
  children,
  id,
  className = '',
}) => {
  const generatedId = useId();
  const fieldId = id ?? `ds-field-${generatedId.replace(/:/g, '')}`;
  const helperId = helperText && !error ? `${fieldId}-help` : undefined;
  const errorId = error ? `${fieldId}-err` : undefined;
  const describedBy = [errorId, helperId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`${styles.field} ${className}`.trim()}>
      <label htmlFor={fieldId} className={styles.label}>
        <span>{label}</span>
        {required && (
          <span className={styles.requiredMark} aria-hidden="true">
            *
          </span>
        )}
      </label>

      <FormFieldContext.Provider
        value={{
          inputId: fieldId,
          describedBy,
          invalid: Boolean(error),
          required,
        }}
      >
        <div className={styles.controlWrapper}>{children}</div>
      </FormFieldContext.Provider>

      {error ? (
        <p id={errorId} className={styles.errorText} role="alert">
          {error}
        </p>
      ) : helperText ? (
        <span id={helperId} className={styles.helperText}>
          {helperText}
        </span>
      ) : null}
    </div>
  );
};
