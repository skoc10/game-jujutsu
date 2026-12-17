import { getUnitDef } from '../../data';
import { getUnit } from '../../engine/rules';
import { getStats, isAlive } from '../../engine/stats';
import { previewOrder } from '../../engine/turnOrder';
import type { BattleState } from '../../engine/types';
import { Portrait } from '../portraits/Portrait';

const UPCOMING = 8;

/** The next actions in order; the first chip is the unit acting now. */
export function TurnTimeline({ battle }: { battle: BattleState }) {
  if (battle.phase === 'ended') return null;
  const order = previewOrder(
    battle.units.map((u) => ({ uid: u.uid, av: u.av, spd: getStats(u).spd, alive: isAlive(u) })),
    UPCOMING,
  );

  return (
    <ol className="flex items-center gap-1.5" aria-label="Turn order" data-testid="timeline">
      {order.map((uid, i) => {
        const def = getUnitDef(getUnit(battle, uid)!.defId);
        return (
          <li
            key={i}
            title={def.name}
            className={`rounded-lg transition-all ${i === 0 ? 'scale-110 ring-2' : 'opacity-70'}`}
            style={{ '--tw-ring-color': def.accent } as React.CSSProperties}
          >
            <Portrait id={def.portrait} accent={def.accent} className="h-8 w-8" />
          </li>
        );
      })}
    </ol>
  );
}
