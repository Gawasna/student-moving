import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowDown, RefreshCw } from 'lucide-react';
import styles from './PullToRefresh.module.css';

export interface PullToRefreshProps {
  children: React.ReactNode;
  onRefresh?: () => void | Promise<void>;
  disabled?: boolean;
  className?: string;
}

const MAX_PULL_PX = 96;
const TRIGGER_THRESHOLD_PX = 60;
const AXIS_LOCK_THRESHOLD_PX = 6;
const REFRESH_TIMEOUT_MS = 12000;
const ERROR_RECOVERY_MS = 1600;

export const PullToRefresh: React.FC<PullToRefreshProps> = ({
  children,
  onRefresh,
  disabled = false,
  className,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const gestureAxisRef = useRef<'vertical' | 'horizontal' | null>(null);
  const pullingRef = useRef(false);
  const pullDistanceRef = useRef(0);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const [pullDistance, setPullDistance] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState(false);
  const errorTimerRef = useRef<number | null>(null);

  const canPull = Boolean(onRefresh) && !disabled && !refreshing;
  const canPullRef = useRef(canPull);
  canPullRef.current = canPull;

  const resetGesture = useCallback(() => {
    startXRef.current = null;
    startYRef.current = null;
    gestureAxisRef.current = null;
    pullingRef.current = false;
    pullDistanceRef.current = 0;
    setIsDragging(false);
    setPullDistance(0);
  }, []);

  useEffect(() => {
    if (!canPull && !refreshing && !refreshError) {
      resetGesture();
    }
  }, [canPull, refreshing, refreshError, resetGesture]);

  useEffect(() => {
    return () => {
      if (errorTimerRef.current !== null) {
        window.clearTimeout(errorTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (!canPullRef.current || e.touches.length !== 1) {
        resetGesture();
        return;
      }
      if (el.scrollTop > 0) return;

      if (errorTimerRef.current !== null) {
        window.clearTimeout(errorTimerRef.current);
        errorTimerRef.current = null;
      }
      setRefreshError(false);

      startXRef.current = e.touches[0].clientX;
      startYRef.current = e.touches[0].clientY;
      gestureAxisRef.current = null;
      pullingRef.current = false;
      pullDistanceRef.current = 0;
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (
        !canPullRef.current ||
        startYRef.current === null ||
        startXRef.current === null ||
        e.touches.length !== 1
      ) {
        if (pullingRef.current) {
          resetGesture();
        }
        return;
      }

      if (el.scrollTop > 0) {
        resetGesture();
        return;
      }

      const deltaX = e.touches[0].clientX - startXRef.current;
      const deltaY = e.touches[0].clientY - startYRef.current;

      if (gestureAxisRef.current === null) {
        const absX = Math.abs(deltaX);
        const absY = Math.abs(deltaY);
        if (absX < AXIS_LOCK_THRESHOLD_PX && absY < AXIS_LOCK_THRESHOLD_PX) {
          return;
        }
        gestureAxisRef.current = absX > absY ? 'horizontal' : 'vertical';
      }

      // Ignore horizontal swipes so lists/cards cannot be pulled sideways
      if (gestureAxisRef.current === 'horizontal') {
        if (pullingRef.current) {
          resetGesture();
        }
        return;
      }

      if (deltaY > AXIS_LOCK_THRESHOLD_PX) {
        // Prevent native browser pull-to-refresh on mobile Chrome/Safari
        if (e.cancelable) {
          e.preventDefault();
        }
        if (!pullingRef.current) {
          setIsDragging(true);
        }
        pullingRef.current = true;
        const damped = Math.min(MAX_PULL_PX, Math.round(deltaY * 0.55));
        pullDistanceRef.current = damped;
        setPullDistance(damped);
      } else if (pullingRef.current) {
        pullDistanceRef.current = 0;
        setPullDistance(0);
      }
    };

    const handleTouchEnd = async () => {
      if (startYRef.current === null) return;
      const wasPulling = pullingRef.current;
      const finalPull = pullDistanceRef.current;

      startXRef.current = null;
      startYRef.current = null;
      gestureAxisRef.current = null;
      pullingRef.current = false;
      pullDistanceRef.current = 0;
      setIsDragging(false);

      if (!wasPulling) return;

      if (finalPull >= TRIGGER_THRESHOLD_PX && onRefreshRef.current) {
        setRefreshing(true);
        setRefreshError(false);
        setPullDistance(44);

        let timeoutId: number | null = null;
        try {
          await Promise.race([
            Promise.resolve(onRefreshRef.current()),
            new Promise<never>((_, reject) => {
              timeoutId = window.setTimeout(() => {
                reject(new Error('PULL_TO_REFRESH_TIMEOUT'));
              }, REFRESH_TIMEOUT_MS);
            }),
          ]);
          setPullDistance(0);
        } catch {
          setRefreshError(true);
          setPullDistance(40);
          errorTimerRef.current = window.setTimeout(() => {
            setRefreshError(false);
            setPullDistance(0);
            errorTimerRef.current = null;
          }, ERROR_RECOVERY_MS);
        } finally {
          if (timeoutId !== null) {
            window.clearTimeout(timeoutId);
          }
          setRefreshing(false);
        }
      } else {
        setPullDistance(0);
      }
    };

    const handleTouchCancel = () => {
      if (!refreshing) {
        resetGesture();
      }
    };

    const handleWindowBlur = () => {
      if (!refreshing && pullingRef.current) {
        resetGesture();
      }
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });
    el.addEventListener('touchcancel', handleTouchCancel, { passive: true });
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', handleTouchCancel);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [refreshing, resetGesture]);

  const isReady = pullDistance >= TRIGGER_THRESHOLD_PX;
  const indicatorHeight = refreshing ? 44 : pullDistance;

  return (
    <div
      ref={containerRef}
      className={`${styles.container} ${className ?? ''}`.trim()}
    >
      <div
        className={`${styles.indicator} ${isDragging ? styles.indicatorDragging : ''}`.trim()}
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
        ) : refreshError ? (
          <span className={styles.indicatorContent}>
            <AlertCircle size={15} aria-hidden="true" />
            <span>Không thể làm mới, thử lại sau</span>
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
