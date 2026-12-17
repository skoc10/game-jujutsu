import { useEffect, useRef } from 'react';
import type { LogLine } from '../../store/battleStore';

const toneClass: Record<LogLine['tone'], string> = {
  info: 'text-mist',
  player: 'text-rose-200',
  enemy: 'text-orange-200',
  crit: 'text-amber-300 font-semibold',
  heal: 'text-emerald-300',
  status: 'text-violet-300',
  end: 'text-white font-semibold',
};

export function BattleLog({ lines }: { lines: LogLine[] }) {
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' });
  }, [lines]);

  return (
    <div className="h-full overflow-y-auto pr-1 text-sm leading-6" aria-live="polite" data-testid="battle-log">
      {lines.map((l) => (
        <p key={l.id} className={toneClass[l.tone]}>
          {l.text}
        </p>
      ))}
      <div ref={endRef} />
    </div>
  );
}
