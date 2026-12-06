import React from 'react';
import styles from './FieldMedia.module.css';

export interface FieldSectionBackdropProps {
  src: string;
  variant?: 'canvas' | 'white' | 'tinted' | 'hero';
  blur?: 'none' | 'subtle' | 'soft' | 'medium';
  opacity?: number;
  focus?: 'center' | 'right' | 'left';
  eager?: boolean;
}

const SCRIM_CLASS = {
  canvas: styles.scrimCanvas,
  white: styles.scrimWhite,
  tinted: styles.scrimTinted,
  hero: styles.scrimHeroSplit,
} as const;

const BLUR_CLASS = {
  none: styles.blurNone,
  subtle: styles.blurSubtle,
  soft: styles.blurSoft,
  medium: styles.blurMedium,
} as const;

const FOCUS_CLASS = {
  center: styles.focusCenter,
  right: styles.focusRight,
  left: styles.focusLeft,
} as const;

/**
 * Renders a decorative, low-opacity field-photo layer behind a section's content
 * without altering layout geometry or text contrast.
 */
export const FieldSectionBackdrop: React.FC<FieldSectionBackdropProps> = ({
  src,
  variant = 'canvas',
  blur = 'soft',
  opacity = 0.42,
  focus = 'center',
  eager = false,
}) => {
  return (
    <div className={styles.backdropRoot} aria-hidden="true">
      <img
        src={src}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        className={`${styles.backdropImage} ${BLUR_CLASS[blur]} ${FOCUS_CLASS[focus]}`}
        style={{ opacity }}
      />
      <div className={`${styles.scrimBase} ${SCRIM_CLASS[variant]}`} />
    </div>
  );
};
