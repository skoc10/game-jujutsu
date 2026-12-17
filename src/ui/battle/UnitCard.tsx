import type { CSSProperties } from 'react';
import { getStatus, getUnitDef } from '../../data';
import type { UnitState } from '../../engine/types';
import type { HitFx } from '../../store/battleStore';
import { Portrait } from '../portraits/Portrait';
import { ResourceBars } from './ResourceBars';

interface UnitCardProps {
  unit: UnitState;
  active: boolean;
  hit?: HitFx;
  targetable?: boolean;
  /** Narrow HUD variant without the portrait, used over the 3D scene. */
  slim?: boolean;
  onSelect?: () => void;
}

export function UnitCard({ unit, active, hit, targetable = false, slim = false, onSelect }: UnitCardProps) {
  const def = getUnitDef(unit.defId);
  const defeated = unit.hp <= 0;
  const damaged = hit?.kind === 'damage';

  return (
    <div
      className={`relative ${slim ? 'w-64' : 'w-56'} min-w-0 shrink rounded-xl bg-ink-800/75 p-2 ring-1 ring-white/10 backdrop-blur transition-all duration-300 ${
        active ? 'unit-active' : ''
      } ${defeated ? 'opacity-40 grayscale' : ''} ${
        targetable ? 'anim-target cursor-pointer hover:-translate-y-1' : ''
      }`}
      style={{ '--accent': def.accent } as CSSProperties}
      onClick={targetable ? onSelect : undefined}
      role={targetable ? 'button' : undefined}
      tabIndex={targetable ? 0 : undefined}
      onKeyDown={targetable ? (e) => (e.key === 'Enter' || e.key === ' ') && onSelect?.() : undefined}
      data-testid={`unit-${unit.uid}`}
    >
      {/* key restarts the hit animations on every new hit */}
      <div key={hit?.seq ?? 0} className={damaged ? 'anim-hit-shake' : ''}>
        <div className="flex gap-2">
          <div className={`relative shrink-0 ${slim ? 'hidden' : ''}`}>
            <Portrait id={def.portrait} accent={def.accent} className="portrait-glow h-11 w-11" />
            {hit && (
              <div
                className={`anim-hit-flash pointer-events-none absolute inset-0 rounded-2xl ${damaged ? 'bg-white' : 'bg-vital'}`}
              />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="truncate font-display text-base font-bold leading-tight tracking-wide">{def.name}</h3>
              {active && (
                <span
                  className="anim-turn-pulse rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-widest text-ink-950"
                  style={{ background: def.accent }}
                >
                  Turn
                </span>
              )}
            </div>
            {slim && <p className="truncate text-[11px] leading-tight text-mist">{def.title}</p>}
            <div className="mt-1">
              <ResourceBars hp={unit.hp} maxHp={unit.maxHp} essence={unit.essence} maxEssence={def.maxEssence} />
            </div>
          </div>
        </div>

        <ul className="mt-1 flex h-5 flex-wrap gap-1 overflow-hidden" aria-label="Status effects">
          {unit.statuses.map((s) => {
            const status = getStatus(s.id);
            return (
              <li
                key={s.id}
                title={`${status.name}: ${status.description} (${s.duration} turn${s.duration === 1 ? '' : 's'} left)`}
                className={`rounded px-1.5 text-[10px] font-bold leading-5 tracking-wider ${
                  status.type === 'buff' ? 'bg-sky-400/20 text-sky-200' : 'bg-rose-500/20 text-rose-200'
                }`}
              >
                {status.short}
                {s.stacks > 1 ? ` ×${s.stacks}` : ''} <span className="opacity-60">{s.duration}</span>
              </li>
            );
          })}
        </ul>
      </div>

    </div>
  );
}
