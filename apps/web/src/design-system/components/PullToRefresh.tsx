import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, RefreshCw } from 'lucide-react';
import styles from './PullToRefresh.module.css';

export interface PullToRefreshProps {
  children: React.ReactNode;
  onRefresh?: () => void | Promise<void>;
  disabled?: boolean;
  className?: string;
}

const MAX_PULL_PX = 96;
const TRIGGER_THRESHOLD_PX = 60;

export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  children,
  onRefresh,
  disabled = false,
  className,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const startYRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const pullDistanceRef = useRef(0);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const [pullDistance, setPullDistance] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const canPull = Boolean(onRefresh) && !disabled && !refreshing;
  const canPullRef = useRef(canPull);
  canPullRef.current = canPull;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (!canPullRef.current || e.touches.length !== 1) return;
      if (el.scrollTop > 0) return;
      startYRef.current = e.touches[0].clientY;
      pullingRef.current = false;
      pullDistanceRef.current = 0;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!canPullRef.current || startYRef.current === null || e.touches.length !== 1) return;
      if (el.scrollTop > 0) {
        startYRef.current = null;
        if (pullingRef.current) {
          pullingRef.current = false;
          pullDistanceRef.current = 0;
          setPullDistance(0);
        }
        return;
      }

      const rawDelta = e.touches[0].clientY - startYRef.current;
      if (rawDelta > 6) {
        // Prevent native browser pull-to-refresh on mobile Chrome/Safari
        if (e.cancelable) {
          e.preventDefault();
        }
        pullingRef.current = true;
        const damped = Math.min(MAX_PULL_PX, Math.round(rawDelta * 0.55));
        pullDistanceRef.current = damped;
        setPullDistance(damped);
      } else if (pullingRef.current) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
    };

    const handleTouchEnd = async () => {
      if (startYRef.current === null) return;
      startYRef.current = null;
      const wasPulling = pullingRef.current;
      const finalPull = pullDistanceRef.current;
      pullingRef.current = false;
      pullDistanceRef.current = 0;

      if (!wasPulling) return;

      if (finalPull >= TRIGGER_THRESHOLD_PX && onRefreshRef.current) {
        setRefreshing(true);
        setPullDistance(44);
        try {
          await onRefreshRef.current();
        } finally {
          setRefreshing(false);
          setPullDistance(0);
        }
      } else {
        setPullDistance(0);
      }
    };

    const handleTouchCancel = () => {
      startYRef.current = null;
      pullingRef.current = false;
      pullDistanceRef.current = 0;
      setPullDistance(0);
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });
    el.addEventListener('touchcancel', handleTouchCancel, { passive: true });

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchCancel);
    };
  }, []);

  const isReady = pullDistance >= TRIGGER_THRESHOLD_PX;
  const indicatorHeight = refreshing ? 44 : pullDistance;

  return (
    <div
      ref={containerRef}
      className={`${styles.container} ${className ?? ''}`.trim()}
    >
      <div
        className={styles.indicator}
        style={{
          height: indicatorHeight,
          opacity: indicatorHeight > 8 ? 1 : 0,
        }}
        aria-live="polite"
      >
        {refreshing ? (
          <span className={styles.indicatorContent}>
            <RefreshCw size={15} className={styles.spinIcon} aria-hidden="true" />
            <span>Đang làm mới...</span>
          </span>
        ) : (
          <span className={styles.indicatorContent}>
            <ArrowDown
              size={15}
              className={`${styles.arrowIcon} ${isReady ? styles.arrowReady : ''}`.trim()}
              aria-hidden="true"
            />
            <span>{isReady ? 'Thả tay để làm mới' : 'Kéo xuống để làm mới'}</span>
          </span>
        )}
      </div>

      {children}
    </div>
  );
};
