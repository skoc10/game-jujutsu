import { useCallback, useEffect, useRef } from 'react';
import type { QteSpec } from '../engine/types';

/**
 * Drives a Breakpoint bar: moves the cursor every frame and reports the strike as a signed
 * deviation (ms) from the ideal moment, or null if the bar ran out. Resolves exactly once.
 */
export function useQTE(spec: QteSpec, startsAt: number, onResolve: (offsetMs: number | null) => void) {
  const cursorRef = useRef<HTMLDivElement>(null);
  const done = useRef(false);

  const resolve = useCallback(
    (offsetMs: number | null) => {
      if (done.current) return;
      done.current = true;
      onResolve(offsetMs);
    },
    [onResolve],
  );

  const strike = useCallback(() => {
    const elapsed = performance.now() - startsAt;
    if (elapsed < 0) return; // still in the lead-in
    resolve(elapsed - spec.targetMs);
  }, [resolve, spec.targetMs, startsAt]);

  useEffect(() => {
    done.current = false;
    let frame = 0;
    const tick = () => {
      const progress = Math.min(1, Math.max(0, (performance.now() - startsAt) / spec.durationMs));
      if (cursorRef.current) cursorRef.current.style.left = `${progress * 100}%`;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    // The timeout, not the animation frame, ends the bar: frames pause in background tabs.
    const timeout = setTimeout(() => resolve(null), Math.max(0, startsAt - performance.now()) + spec.durationMs);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timeout);
    };
  }, [resolve, spec.durationMs, startsAt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      if (!e.repeat) strike();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [strike]);

  return { cursorRef, strike };
}
