import React from 'react';
import { Input as AntdInput, InputProps as AntdInputProps } from 'antd';
import { TextAreaProps as AntdTextAreaProps } from 'antd/es/input';
import { useFormFieldContext } from './FormFieldContext';
import styles from './FieldControl.module.css';

export interface InputProps extends AntdInputProps {}

export const Input: React.FC<InputProps> = ({ className = '', ...props }) => {
  const fieldCtx = useFormFieldContext();

  return (
    <AntdInput
      id={props.id ?? fieldCtx?.inputId}
      aria-invalid={props['aria-invalid'] ?? (fieldCtx?.invalid ? true : undefined)}
      aria-describedby={props['aria-describedby'] ?? fieldCtx?.describedBy}
      aria-required={props['aria-required'] ?? (fieldCtx?.required ? true : undefined)}
      status={props.status ?? (fieldCtx?.invalid ? 'error' : undefined)}
      className={`${styles.control} ${className}`.trim()}
      {...props}
    />
  );
};

export interface TextAreaProps extends AntdTextAreaProps {}

export const TextArea: React.FC<TextAreaProps> = ({ className = '', ...props }) => {
  const fieldCtx = useFormFieldContext();

  return (
    <AntdInput.TextArea
      id={props.id ?? fieldCtx?.inputId}
      aria-invalid={props['aria-invalid'] ?? (fieldCtx?.invalid ? true : undefined)}
      aria-describedby={props['aria-describedby'] ?? fieldCtx?.describedBy}
      aria-required={props['aria-required'] ?? (fieldCtx?.required ? true : undefined)}
      status={props.status ?? (fieldCtx?.invalid ? 'error' : undefined)}
      className={`${styles.control} ${className}`.trim()}
      {...props}
    />
  );
};
