import React from 'react';
import { Camera } from 'lucide-react';
import styles from './FieldMedia.module.css';

export interface FieldPhotoFrameProps {
  src: string;
  alt: string;
  badge?: string;
  title: string;
  description?: string;
  aspect?: 'wide' | 'standard' | 'compact';
  className?: string;
}

const ASPECT_CLASS = {
  wide: styles.aspectWide,
  standard: styles.aspectStandard,
  compact: styles.aspectCompact,
} as const;

/**
 * Framed real-field photograph with frosted-glass badge and caption overlay.
 * Designed to append cleanly into existing sections without breaking layout rhythm.
 */
export const FieldPhotoFrame: React.FC<FieldPhotoFrameProps> = ({
  src,
  alt,
  badge,
  title,
  description,
  aspect = 'standard',
  className = '',
}) => {
  return (
    <figure className={`${styles.photoFrame} ${ASPECT_CLASS[aspect]} ${className}`} style={{ margin: 0 }}>
      {badge && (
        <span className={styles.photoTopBadge}>
          <Camera size={13} aria-hidden="true" />
          <span>{badge}</span>
        </span>
      )}

      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        className={styles.photoImg}
      />

      <figcaption className={styles.photoGlassCaption}>
        <div className={styles.photoCaptionTitle}>{title}</div>
        {description && <div className={styles.photoCaptionDesc}>{description}</div>}
      </figcaption>
    </figure>
  );
};
