import { useEffect, useRef, useState } from 'react';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function useAnimatedNumber(target: number, durationMs = 320): number {
  const [displayValue, setDisplayValue] = useState(target);
  const previousRef = useRef(target);
  const isFirstRenderRef = useRef(true);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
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

    const startTime = performance.now();
    let frameId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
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
  }, [target, durationMs]);

  return displayValue;
}
