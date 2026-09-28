import React, {
  useEffect,
  useState,
  useRef,
  useCallback,
} from 'react';
import styles from './ScrollIndicator.module.css';

// Must stay in sync with AppShell.module.css .headerInner height
const HEADER_HEIGHT = 56;
// Must stay in sync with .sectionInner max-width
const CONTAINER_MAX_WIDTH = 1140;
// Must stay in sync with .sectionInner padding (one side)
const CONTAINER_SIDE_PADDING = 16;
// Minimum gutter space required to attempt OUTSIDE placement
const OUTSIDE_MIN_SPACE = 130;

export interface ScrollIndicatorProps {
  idleTimeoutMs?: number;
  minScrollY?: number;
  focalRatio?: number;
}

/**
 * Calculates the exact mathematical right edge of the content container.
 * By strictly using the known layout geometry (max-width 1140px + centered),
 * we eliminate ANY jitter or measurement inconsistencies that could happen
 * by reading DOM properties (like offsetWidth or getBoundingClientRect)
 * during high-frequency scroll events.
 */
function getContainerRight(): number {
  const windowWidth = window.innerWidth;
  return Math.min(
    windowWidth - CONTAINER_SIDE_PADDING,
    Math.round((windowWidth + CONTAINER_MAX_WIDTH) / 2)
  );
}

export const ScrollIndicator: React.FC<ScrollIndicatorProps> = ({
  idleTimeoutMs = 1300,
  minScrollY = 70,
  focalRatio = 0.35,
}) => {
  const [isVisible, setIsVisible] = useState(false);
  const [activeTitle, setActiveTitle] = useState<string>('');
  const [isInside, setIsInside] = useState<boolean>(true);
  const [positionStyle, setPositionStyle] = useState<React.CSSProperties>({});

  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rafRef = useRef<number | null>(null);

  /**
   * Determine position mode (INSIDE vs OUTSIDE) based strictly on viewport vs
   * container geometry, ignoring the dynamic text length of the title.
   * This guarantees the indicator NEVER jumps back and forth between inside
   * and outside while scrolling through titles of different lengths.
   */
  const updatePosition = useCallback(() => {
    const windowWidth = window.innerWidth;
    const containerRight = getContainerRight();
    const spaceOnRight = windowWidth - containerRight;

    if (spaceOnRight >= OUTSIDE_MIN_SPACE) {
      // Enough space (e.g., >= 130px): Place OUTSIDE, arrow points LEFT (<)
      setIsInside(false);
      setPositionStyle({
        // Pin wrapper to container edge
        left: `${Math.round(containerRight + 8)}px`,
        // Constrain max width to viewport edge (12px padding) to prevent overflow
        right: '12px',
        width: 'auto', // Allow shrink-wrap via Flex
      });
    } else {
      // Narrow screens (laptops, tablets, mobile): Place INSIDE, arrow points RIGHT (>)
      setIsInside(true);
      setPositionStyle({
        left: 'auto',
        right: `${Math.max(8, Math.round(spaceOnRight + 8))}px`,
        width: 'auto', // Allow shrink-wrap via Flex
      });
    }
  }, []);

  const resolveActiveSection = useCallback(() => {
    const scrollY = window.scrollY;

    if (scrollY < minScrollY) {
      setIsVisible(false);
      return;
    }

    // Focal line: center of visible content area below the sticky header
    const contentAreaHeight = window.innerHeight - HEADER_HEIGHT;
    const focalY = HEADER_HEIGHT + contentAreaHeight * focalRatio;

    // Query explicit section anchors
    const sections = Array.from(
      document.querySelectorAll<HTMLElement>('[data-section-title]')
    );

    let detectedTitle = '';
    let minDistance = Infinity;

    for (const el of sections) {
      const rect = el.getBoundingClientRect();
      const title = el.getAttribute('data-section-title') || '';
      if (!title) continue;

      // Exact hit: section spans the focal line
      if (rect.top <= focalY && rect.bottom >= focalY) {
        detectedTitle = title;
        break;
      }

      // Nearest miss: closest section boundary to focal line
      const dist = Math.abs(rect.top - focalY);
      if (dist < minDistance) {
        minDistance = dist;
        detectedTitle = title;
      }
    }

    if (detectedTitle) {
      setActiveTitle(detectedTitle);
      setIsVisible(true);
      // Position calculation is pure math based on window size, safe to call inside rAF
      updatePosition();
    }
  }, [minScrollY, focalRatio, updatePosition]);

  useEffect(() => {
    const handleEvent = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);

      rafRef.current = requestAnimationFrame(() => {
        resolveActiveSection();

        if (timeoutRef.current) clearTimeout(timeoutRef.current);
        timeoutRef.current = setTimeout(() => {
          setIsVisible(false);
        }, idleTimeoutMs);
      });
    };

    window.addEventListener('scroll', handleEvent, { passive: true });
    window.addEventListener('resize', handleEvent, { passive: true });

    return () => {
      window.removeEventListener('scroll', handleEvent);
      window.removeEventListener('resize', handleEvent);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [resolveActiveSection, idleTimeoutMs]);

  if (!activeTitle) return null;

  return (
    <div
      className={`${styles.indicatorWrapper} ${isVisible ? styles.visible : ''}`}
      style={positionStyle}
    >
      <div
        className={`${styles.indicator} ${isInside ? styles.pointingRight : styles.pointingLeft}`}
        role="note"
        aria-label={`Vị trí hiện tại: ${activeTitle}`}
        title={activeTitle}
      >
        <span className={styles.sectionTitle}>{activeTitle}</span>
      </div>
    </div>
  );
};
