import React from 'react';
import { AlertCircle } from 'lucide-react';
import styles from './ErrorSummary.module.css';

export interface ErrorSummaryItem {
  field?: string;
  fieldId?: string;
  message: string;
}

export interface ErrorSummaryProps {
  title?: string;
  errors: ErrorSummaryItem[];
  summaryRef?: React.RefObject<HTMLDivElement>;
  className?: string;
}

export const ErrorSummary: React.FC<ErrorSummaryProps> = ({
  title = 'Vui lòng kiểm tra lại thông tin bên dưới',
  errors,
  summaryRef,
  className = '',
}) => {
  if (!errors || errors.length === 0) return null;

  const focusField = (fieldId?: string) => {
    if (!fieldId || typeof document === 'undefined') return;
    const target = document.getElementById(fieldId);
    if (target) {
      target.focus();
      if (typeof target.scrollIntoView === 'function') {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  };

  return (
    <div
      ref={summaryRef}
      tabIndex={-1}
      role="alert"
      aria-live="assertive"
      className={`${styles.summary} ${className}`.trim()}
    >
      <div className={styles.header}>
        <AlertCircle size={18} className={styles.icon} aria-hidden="true" />
        <span className={styles.title}>{title}</span>
      </div>
      <ul className={styles.list}>
        {errors.map((err, idx) => (
          <li key={`${err.fieldId || err.field || 'err'}-${idx}`} className={styles.item}>
            {err.fieldId ? (
              <button
                type="button"
                className={styles.fieldLink}
                onClick={() => focusField(err.fieldId)}
              >
                {err.field ? `${err.field}: ` : ''}
                {err.message}
              </button>
            ) : (
              <span>
                {err.field ? <strong>{err.field}: </strong> : null}
                {err.message}
              </span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
};
