import { Select as AntdSelect, SelectProps as AntdSelectProps } from 'antd';
import { useFormFieldContext } from './FormFieldContext';
import styles from './FieldControl.module.css';

export interface SelectProps<T = unknown> extends AntdSelectProps<T> {}

export const Select = <T,>({ className = '', ...props }: SelectProps<T>) => {
  const fieldCtx = useFormFieldContext();

  return (
    <AntdSelect<T>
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
