import React, { useEffect, useRef, useState } from 'react';
import { Button } from '@/design-system';
import { serviceIndexItems } from '../data/services.data';
import styles from '../ServicePage.module.css';

export interface ServiceIndexProps {
  onSelectSection?: (id: string) => void;
}

const MOBILE_MEDIA_QUERY = '(max-width: 768px)';
const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const AUTO_SCROLL_SPEED_PX_PER_SEC = 32;
const WRAP_MIN_OFFSET = 1;
const SCROLL_RESUME_DEBOUNCE_MS = 400;
const CLICK_RESUME_DELAY_MS = 300;
const INTERACTION_SAFETY_TIMEOUT_MS = 2000;
const PROGRAMMATIC_SCROLL_EPSILON_PX = 1.5;

export const ServiceIndex: React.FC<ServiceIndexProps> = ({ onSelectSection }) => {
  const navRef = useRef<HTMLElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const wasLoopingRef = useRef<boolean>(false);
  const scrollPosRef = useRef<number>(WRAP_MIN_OFFSET);
  const lastAppliedScrollLeftRef = useRef<number>(WRAP_MIN_OFFSET);
  const isTouchActiveRef = useRef<boolean>(false);
  const hasActiveTouchesRef = useRef<boolean>(false);
  const isPointerActiveRef = useRef<boolean>(false);
  const isScrollPausedRef = useRef<boolean>(false);
  const onButtonClickRef = useRef<(() => void) | null>(null);
  const [isLooping, setIsLooping] = useState(false);

  const handleScroll = (id: string) => {
    onButtonClickRef.current?.();
    if (onSelectSection) {
      onSelectSection(id);
      return;
    }
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const navEl = navRef.current;
    const trackEl = trackRef.current;
    if (!navEl || !trackEl || typeof window === 'undefined') {
      return;
    }

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia(MOBILE_MEDIA_QUERY)
        : null;

    const updateLoopState = () => {
      const isMobile = mediaQuery ? mediaQuery.matches : window.innerWidth <= 768;
      const isOverflowing = trackEl.scrollWidth > navEl.clientWidth;
      setIsLooping(isMobile && isOverflowing);
    };

    updateLoopState();

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(updateLoopState)
        : null;

    if (resizeObserver) {
      resizeObserver.observe(navEl);
      resizeObserver.observe(trackEl);
    }

    if (mediaQuery) {
      mediaQuery.addEventListener('change', updateLoopState);
    }
    window.addEventListener('resize', updateLoopState);

    return () => {
      resizeObserver?.disconnect();
      if (mediaQuery) {
        mediaQuery.removeEventListener('change', updateLoopState);
      }
      window.removeEventListener('resize', updateLoopState);
    };
  }, []);

  useEffect(() => {
    const navEl = navRef.current;
    const trackEl = trackRef.current;
    if (!navEl || !trackEl || typeof window === 'undefined') {
      return;
    }

    const wasLooping = wasLoopingRef.current;
    wasLoopingRef.current = isLooping;

    if (!isLooping) {
      if (wasLooping) {
        navEl.scrollLeft = 0;
      }
      scrollPosRef.current = WRAP_MIN_OFFSET;
      lastAppliedScrollLeftRef.current = navEl.scrollLeft;
      isTouchActiveRef.current = false;
      hasActiveTouchesRef.current = false;
      isPointerActiveRef.current = false;
      isScrollPausedRef.current = false;
      onButtonClickRef.current = null;
      return;
    }

    const reducedMotionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia(REDUCED_MOTION_QUERY)
        : null;

    if (!wasLooping) {
      navEl.scrollLeft = WRAP_MIN_OFFSET;
      scrollPosRef.current = WRAP_MIN_OFFSET;
      lastAppliedScrollLeftRef.current = navEl.scrollLeft;
    } else {
      scrollPosRef.current = navEl.scrollLeft;
      lastAppliedScrollLeftRef.current = navEl.scrollLeft;
    }

    let scrollResumeTimer: number | null = null;
    let interactionSafetyTimer: number | null = null;
    let rafId = 0;
    let lastTime = performance.now();
    let wasPaused = false;

    const isUserInteracting = () =>
      isTouchActiveRef.current ||
      hasActiveTouchesRef.current ||
      isPointerActiveRef.current;

    const clearScrollResumeTimer = () => {
      if (scrollResumeTimer !== null) {
        window.clearTimeout(scrollResumeTimer);
        scrollResumeTimer = null;
      }
    };

    const clearInteractionSafetyTimer = () => {
      if (interactionSafetyTimer !== null) {
        window.clearTimeout(interactionSafetyTimer);
        interactionSafetyTimer = null;
      }
    };

    const syncScrollRefs = () => {
      scrollPosRef.current = navEl.scrollLeft;
      lastAppliedScrollLeftRef.current = navEl.scrollLeft;
    };

    const getSingleTrackWidth = () => trackEl.getBoundingClientRect().width;

    const wrapScrollPosition = () => {
      const singleTrackWidth = getSingleTrackWidth();
      if (singleTrackWidth <= 0) {
        return;
      }

      const current = navEl.scrollLeft;
      if (current >= singleTrackWidth + WRAP_MIN_OFFSET) {
        const remainder = (current - WRAP_MIN_OFFSET) % singleTrackWidth;
        const wrapped = WRAP_MIN_OFFSET + remainder;
        navEl.scrollLeft = wrapped;
        scrollPosRef.current = wrapped;
        lastAppliedScrollLeftRef.current = navEl.scrollLeft;
      } else if (current <= 0) {
        const wrapped = current + singleTrackWidth;
        navEl.scrollLeft = wrapped;
        scrollPosRef.current = wrapped;
        lastAppliedScrollLeftRef.current = navEl.scrollLeft;
      }
    };

    const scheduleScrollResume = (delayMs = SCROLL_RESUME_DEBOUNCE_MS) => {
      clearScrollResumeTimer();
      isScrollPausedRef.current = true;
      scrollResumeTimer = window.setTimeout(() => {
        scrollResumeTimer = null;
        if (!isUserInteracting()) {
          wrapScrollPosition();
        }
        syncScrollRefs();
        isScrollPausedRef.current = false;
      }, delayMs);
    };

    const refreshInteractionSafetyTimer = () => {
      clearInteractionSafetyTimer();
      interactionSafetyTimer = window.setTimeout(() => {
        interactionSafetyTimer = null;
        isTouchActiveRef.current = false;
        hasActiveTouchesRef.current = false;
        isPointerActiveRef.current = false;
        isScrollPausedRef.current = false;
        clearScrollResumeTimer();
        syncScrollRefs();
      }, INTERACTION_SAFETY_TIMEOUT_MS);
    };

    const resetAllInteractions = () => {
      isTouchActiveRef.current = false;
      hasActiveTouchesRef.current = false;
      isPointerActiveRef.current = false;
      isScrollPausedRef.current = false;
      clearInteractionSafetyTimer();
      clearScrollResumeTimer();
      syncScrollRefs();
    };

    onButtonClickRef.current = () => {
      isTouchActiveRef.current = false;
      hasActiveTouchesRef.current = false;
      isPointerActiveRef.current = false;
      clearInteractionSafetyTimer();
      syncScrollRefs();
      scheduleScrollResume(CLICK_RESUME_DELAY_MS);
    };

    const handleDomScroll = () => {
      const currentLeft = navEl.scrollLeft;
      if (isUserInteracting()) {
        clearScrollResumeTimer();
        isScrollPausedRef.current = true;
        syncScrollRefs();
        refreshInteractionSafetyTimer();
        return;
      }

      const isExternalScroll =
        Math.abs(currentLeft - lastAppliedScrollLeftRef.current) >
        PROGRAMMATIC_SCROLL_EPSILON_PX;

      if (isExternalScroll) {
        syncScrollRefs();
        scheduleScrollResume(SCROLL_RESUME_DEBOUNCE_MS);
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > 0 || (e.shiftKey && Math.abs(e.deltaY) > 0)) {
        syncScrollRefs();
        scheduleScrollResume(SCROLL_RESUME_DEBOUNCE_MS);
      }
    };

    const handleTouchStart = () => {
      hasActiveTouchesRef.current = true;
      isTouchActiveRef.current = true;
      clearScrollResumeTimer();
      syncScrollRefs();
      refreshInteractionSafetyTimer();
    };

    const handleTouchMove = () => {
      if (isTouchActiveRef.current) {
        refreshInteractionSafetyTimer();
      }
    };

    const endTouchInteraction = () => {
      if (!isTouchActiveRef.current) {
        return;
      }
      isTouchActiveRef.current = false;
      clearInteractionSafetyTimer();
      syncScrollRefs();
      scheduleScrollResume(SCROLL_RESUME_DEBOUNCE_MS);
    };

    const endPointerInteraction = (delayMs = SCROLL_RESUME_DEBOUNCE_MS) => {
      if (!isPointerActiveRef.current) {
        return;
      }
      isPointerActiveRef.current = false;
      clearInteractionSafetyTimer();
      syncScrollRefs();
      scheduleScrollResume(delayMs);
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        return;
      }
      hasActiveTouchesRef.current = false;
      endTouchInteraction();
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        isTouchActiveRef.current = true;
        clearScrollResumeTimer();
        syncScrollRefs();
        refreshInteractionSafetyTimer();
        return;
      }
      isPointerActiveRef.current = true;
      clearScrollResumeTimer();
      syncScrollRefs();
      refreshInteractionSafetyTimer();
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch' || !isPointerActiveRef.current) {
        return;
      }
      if (e.buttons === 0) {
        endPointerInteraction();
        return;
      }
      refreshInteractionSafetyTimer();
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        if (!hasActiveTouchesRef.current) {
          endTouchInteraction();
        }
        return;
      }
      endPointerInteraction();
    };

    const handlePointerCancel = (e: PointerEvent) => {
      // On touch devices, browser fires pointercancel when handing off to native pan/scroll
      // while the finger is still down; touchend/touchcancel or safety timeout handles release.
      if (e.pointerType === 'touch') {
        return;
      }
      endPointerInteraction();
    };

    const handleContextMenu = () => {
      hasActiveTouchesRef.current = false;
      isTouchActiveRef.current = false;
      isPointerActiveRef.current = false;
      clearInteractionSafetyTimer();
      syncScrollRefs();
      scheduleScrollResume(SCROLL_RESUME_DEBOUNCE_MS);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        resetAllInteractions();
      } else {
        lastTime = performance.now();
        syncScrollRefs();
      }
    };

    const handleWindowBlur = () => {
      resetAllInteractions();
    };

    navEl.addEventListener('scroll', handleDomScroll, { passive: true });
    navEl.addEventListener('wheel', handleWheel, { passive: true });
    navEl.addEventListener('pointerdown', handlePointerDown, { passive: true });
    navEl.addEventListener('touchstart', handleTouchStart, { passive: true });
    navEl.addEventListener('touchmove', handleTouchMove, { passive: true });
    navEl.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp, { passive: true });
    window.addEventListener('pointercancel', handlePointerCancel, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const step = (now: number) => {
      const dt = Math.min(Math.max((now - lastTime) / 1000, 0), 0.1);
      lastTime = now;

      const isReducedMotion = reducedMotionQuery?.matches ?? false;
      const isPaused = isUserInteracting() || isScrollPausedRef.current;

      if (isPaused || isReducedMotion) {
        wasPaused = true;
        rafId = window.requestAnimationFrame(step);
        return;
      }

      if (wasPaused) {
        wasPaused = false;
        wrapScrollPosition();
        syncScrollRefs();
      } else if (
        Math.abs(navEl.scrollLeft - lastAppliedScrollLeftRef.current) >
        PROGRAMMATIC_SCROLL_EPSILON_PX
      ) {
        syncScrollRefs();
        scheduleScrollResume(SCROLL_RESUME_DEBOUNCE_MS);
        wasPaused = true;
        rafId = window.requestAnimationFrame(step);
        return;
      }

      const singleTrackWidth = getSingleTrackWidth();
      if (singleTrackWidth > 0) {
        scrollPosRef.current += AUTO_SCROLL_SPEED_PX_PER_SEC * dt;
        if (scrollPosRef.current >= singleTrackWidth + WRAP_MIN_OFFSET) {
          scrollPosRef.current -= singleTrackWidth;
        } else if (scrollPosRef.current < 0) {
          scrollPosRef.current += singleTrackWidth;
        }
        navEl.scrollLeft = scrollPosRef.current;
        lastAppliedScrollLeftRef.current = navEl.scrollLeft;
      }

      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);

    return () => {
      window.cancelAnimationFrame(rafId);
      clearScrollResumeTimer();
      clearInteractionSafetyTimer();
      onButtonClickRef.current = null;
      navEl.removeEventListener('scroll', handleDomScroll);
      navEl.removeEventListener('wheel', handleWheel);
      navEl.removeEventListener('pointerdown', handlePointerDown);
      navEl.removeEventListener('touchstart', handleTouchStart);
      navEl.removeEventListener('touchmove', handleTouchMove);
      navEl.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [isLooping]);

  const renderTrackItems = (isClone = false) =>
    serviceIndexItems.map((item) => (
      <Button
        key={isClone ? `${item.id}-clone` : item.id}
        variant="ghost"
        className={styles.indexItem}
        tabIndex={isClone ? -1 : undefined}
        onClick={() => handleScroll(item.id)}
      >
        <span className={styles.indexNum}>{item.num}</span>
        <span>{item.label}</span>
      </Button>
    ));

  return (
    <nav
      ref={navRef}
      aria-label="Mục lục dịch vụ"
      className={`${styles.indexBar} ${isLooping ? styles.indexBarLoop : ''}`.trim()}
    >
      <div className={styles.indexMarquee}>
        <div ref={trackRef} className={styles.indexTrack}>
          {renderTrackItems(false)}
        </div>
        {isLooping && (
          <div
            aria-hidden="true"
            className={`${styles.indexTrack} ${styles.indexTrackClone}`}
          >
            {renderTrackItems(true)}
          </div>
        )}
      </div>
    </nav>
  );
};
