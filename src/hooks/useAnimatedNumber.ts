import { useEffect, useRef, useState } from 'react';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useAnimatedNumber(
  target: number,
  durationMs = 320,
  ready = true,
): number {
  const [displayValue, setDisplayValue] = useState(target);
  const previousRef = useRef(target);
  const hasHydratedRef = useRef(false);

  useEffect(() => {
    if (!ready) {
      previousRef.current = target;
      setDisplayValue(target);
      return;
    }

    if (!hasHydratedRef.current) {
      hasHydratedRef.current = true;
      previousRef.current = target;
      setDisplayValue(target);
      return;
    }

    const from = previousRef.current;
    previousRef.current = target;

    if (from === target || durationMs <= 0 || prefersReducedMotion()) {
      setDisplayValue(target);
      return;
    }

    let startTime: number | null = null;
    let frameId = 0;

    const tick = (now: number) => {
      if (startTime === null) {
        startTime = now;
      }
      const elapsed = Math.max(0, now - startTime);
      const progress = Math.min(1, elapsed / durationMs);
      // Cubic ease-out matching --ease-out
      const eased = 1 - Math.pow(1 - progress, 3);
      const nextValue = from + (target - from) * eased;

      if (progress < 1) {
        setDisplayValue(nextValue);
        frameId = window.requestAnimationFrame(tick);
      } else {
        setDisplayValue(target);
      }
    };

    frameId = window.requestAnimationFrame(tick);

    return () => {
      if (frameId) {
        window.cancelAnimationFrame(frameId);
      }
    };
  }, [target, durationMs, ready]);

  // Never flash a stale placeholder value before data has hydrated
  if (!ready || !hasHydratedRef.current) {
    return target;
  }

  return displayValue;
}
