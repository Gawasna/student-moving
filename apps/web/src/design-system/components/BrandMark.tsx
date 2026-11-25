import React from 'react';
import styles from './BrandMark.module.css';

export interface BrandMarkProps {
  size?: number;
  title?: string;
  className?: string;
}

/**
 * Vector SVG BrandMark representing a moving package box with directional motion arrow.
 * Replaces legacy text-only logo box per POL-UIUX-GATE-002 Gate 1.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({
  size = 30,
  title,
  className = '',
}) => {
  const isDecorative = !title;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${styles.brandMark} ${className}`.trim()}
      role={isDecorative ? undefined : 'img'}
      aria-hidden={isDecorative ? true : undefined}
      aria-label={isDecorative ? undefined : title}
    >
      {title ? <title>{title}</title> : null}
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="7"
        className={styles.badgeBg}
      />
      {/* Isometric / geometric moving box */}
      <path
        d="M8.5 12.2L16 8L23.5 12.2V20.6L16 24.8L8.5 20.6V12.2Z"
        className={styles.boxOutline}
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 12.2L16 16.4L23.5 12.2M16 16.4V24.8"
        className={styles.boxOutline}
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Directional accent roof/arrow */}
      <path
        d="M12.5 10.1L19.8 14.2"
        className={styles.accentTape}
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
};
