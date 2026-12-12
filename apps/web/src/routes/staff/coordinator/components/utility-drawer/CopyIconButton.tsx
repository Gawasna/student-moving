import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import styles from './CoordinatorUtilityDrawer.module.css';

interface CopyIconButtonProps {
  text: string;
  label?: string;
  ariaLabel: string;
  disabled?: boolean;
}

/**
 * Compact clipboard copy button with temporary confirmation feedback.
 */
export const CopyIconButton: React.FC<CopyIconButtonProps> = ({
  text,
  label,
  ariaLabel,
  disabled = false,
}) => {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    if (disabled || !text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be unavailable in insecure/headless contexts
    }
  };

  return (
    <button
      type="button"
      className={styles.copyBtn}
      onClick={() => void handleCopy()}
      disabled={disabled || !text}
      aria-label={ariaLabel}
      title={ariaLabel}
    >
      {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
      {label && <span>{copied ? 'Đã chép' : label}</span>}
    </button>
  );
};
