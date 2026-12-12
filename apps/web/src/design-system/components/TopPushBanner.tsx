import React, { useEffect, useRef, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import styles from './TopPushBanner.module.css';

export interface TopPushBannerItem {
  id: string;
  title: string;
  body: string;
}

export interface TopPushBannerProps {
  item: TopPushBannerItem | null;
  onDismiss: () => void;
  onPress?: () => void;
  autoHideMs?: number;
}

const SWIPE_DISMISS_THRESHOLD_PX = -28;

export const TopPushBanner: React.FC<TopPushBannerProps> = ({
  item,
  onDismiss,
  onPress,
  autoHideMs = 4500,
}) => {
  const bannerRef = useRef<HTMLDivElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const didSwipeRef = useRef(false);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  useEffect(() => {
    setDragOffsetY(0);
    if (!item) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, autoHideMs);
    return () => window.clearTimeout(timer);
  }, [item, autoHideMs, onDismiss]);

  useEffect(() => {
    if (!item) return;
    const handleOutsidePointerDown = (event: PointerEvent) => {
      const el = bannerRef.current;
      if (el && !el.contains(event.target as Node)) {
        onDismiss();
      }
    };
    document.addEventListener('pointerdown', handleOutsidePointerDown, true);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown, true);
    };
  }, [item, onDismiss]);

  if (!item) return null;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    touchStartYRef.current = e.touches[0].clientY;
    didSwipeRef.current = false;
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (touchStartYRef.current === null || e.touches.length !== 1) return;
    const deltaY = e.touches[0].clientY - touchStartYRef.current;
    if (deltaY < 0) {
      didSwipeRef.current = true;
      setDragOffsetY(Math.max(deltaY, -120));
    }
  };

  const handleTouchEnd = () => {
    if (dragOffsetY <= SWIPE_DISMISS_THRESHOLD_PX) {
      setDragOffsetY(0);
      touchStartYRef.current = null;
      onDismiss();
      return;
    }
    setDragOffsetY(0);
    touchStartYRef.current = null;
  };

  const handleClick = () => {
    if (didSwipeRef.current) {
      didSwipeRef.current = false;
      return;
    }
    onPress?.();
    onDismiss();
  };

  return (
    <div className={styles.overlayWrap} role="status" aria-live="polite">
      <div
        ref={bannerRef}
        className={styles.bannerCard}
        style={
          dragOffsetY < 0
            ? {
                transform: `translateY(${dragOffsetY}px)`,
                opacity: Math.max(0.25, 1 + dragOffsetY / 100),
                transition: 'none',
              }
            : undefined
        }
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onClick={handleClick}
      >
        <div className={styles.contentRow}>
          <span className={styles.iconBadge} aria-hidden="true">
            <MessageSquare size={17} />
          </span>
          <div className={styles.textCol}>
            <div className={styles.title}>{item.title}</div>
            <div className={styles.body}>{item.body}</div>
          </div>
        </div>
        <span className={styles.grabHandle} aria-hidden="true" />
      </div>
    </div>
  );
};
