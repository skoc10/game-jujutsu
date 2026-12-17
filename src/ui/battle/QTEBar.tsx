import type { CSSProperties } from 'react';
import type { QteSpec } from '../../engine/types';
import { useQTE } from '../../hooks/useQTE';

interface QTEBarProps {
  spec: QteSpec;
  startsAt: number;
  skillName: string;
  accent: string;
  onResolve: (offsetMs: number | null) => void;
}

const pct = (ms: number, spec: QteSpec) => `${(ms / spec.durationMs) * 100}%`;

/** The Breakpoint: strike while the cursor is inside the bright core for a perfect. */
export function QTEBar({ spec, startsAt, skillName, accent, onResolve }: QTEBarProps) {
  const { cursorRef, strike } = useQTE(spec, startsAt, onResolve);

  return (
    <div
      className="absolute inset-0 z-20 flex cursor-pointer items-center justify-center bg-ink-950/70 backdrop-blur-[2px]"
      style={{ '--accent': accent } as CSSProperties}
      onPointerDown={strike}
      data-testid="qte"
      data-starts-at={startsAt}
      data-target-ms={spec.targetMs}
    >
      <div className="w-[min(34rem,90%)] text-center">
        <p className="font-display text-sm uppercase tracking-[0.35em] text-mist">Breakpoint</p>
        <h2 className="font-display text-3xl font-black uppercase tracking-widest" style={{ color: accent }}>
          {skillName}
        </h2>

        <div className="relative mt-4 h-9 rounded-lg bg-ink-900 ring-1 ring-white/20">
          <div
            className="absolute inset-y-0 rounded bg-white/15"
            style={{ left: pct(spec.targetMs - spec.goodMs, spec), width: pct(spec.goodMs * 2, spec) }}
          />
          <div
            className="qte-core absolute inset-y-0 rounded"
            style={{ left: pct(spec.targetMs - spec.perfectMs, spec), width: pct(spec.perfectMs * 2, spec) }}
          />
          <div ref={cursorRef} className="absolute -inset-y-2 left-0 w-1 -translate-x-1/2 rounded bg-white shadow-[0_0_12px_white]" />
        </div>

        <p className="mt-3 text-xs uppercase tracking-widest text-mist">
          Press <kbd className="rounded bg-ink-800 px-1.5 py-0.5 text-white ring-1 ring-white/20">Space</kbd> or click when the
          line crosses the core
        </p>
      </div>
    </div>
  );
}
