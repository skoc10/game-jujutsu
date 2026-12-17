import { useState } from 'react';
import { heroes, type HeroId } from '../../data/heroes';
import { getSkillInfo } from '../../world/progress';
import { Portrait } from '../portraits/Portrait';

/** Pick one of the five hunters before the hunt begins. */
export function SelectScreen({ onPick }: { onPick: (hero: HeroId) => void }) {
  const [selected, setSelected] = useState<HeroId>('ren');
  const hero = heroes.find((h) => h.id === selected)!;

  return (
    <div className="arena-bg flex h-full flex-col items-center justify-center gap-5 overflow-y-auto px-4 py-6" data-testid="select-screen">
      <div className="text-center">
        <p className="text-xs uppercase tracking-[0.5em] text-mist">Ava kim çıkıyor?</p>
        <h1 className="mt-1 font-display text-4xl font-black uppercase tracking-[0.2em]">Avcını Seç</h1>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        {heroes.map((h) => {
          const active = h.id === selected;
          return (
            <button
              key={h.id}
              type="button"
              onClick={() => setSelected(h.id)}
              onDoubleClick={() => onPick(h.id)}
              className={`w-32 rounded-xl p-2 text-center transition ${active ? 'scale-105 bg-white/10 ring-2' : 'bg-ink-900/60 opacity-75 ring-1 ring-white/10 hover:opacity-100'}`}
              style={active ? { boxShadow: `0 0 24px ${h.accent}55`, outline: `2px solid ${h.accent}` } : undefined}
              aria-pressed={active}
              data-testid={`hero-${h.id}`}
            >
              <Portrait id={h.id} accent={h.accent} className="mx-auto h-24 w-24" />
              <p className="mt-1.5 font-display text-base font-bold leading-5">{h.name}</p>
              <p className="text-[11px] uppercase tracking-widest" style={{ color: h.accent }}>
                {h.role}
              </p>
            </button>
          );
        })}
      </div>

      <div className="w-full max-w-xl rounded-2xl bg-ink-900/80 p-4 ring-1 ring-white/15" data-testid="hero-detail">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-2xl font-bold">{hero.name}</h2>
          <span className="text-xs uppercase tracking-[0.3em]" style={{ color: hero.accent }}>
            {hero.role}
          </span>
        </div>
        <p className="mt-1 text-sm leading-6 text-mist">{hero.text}</p>
        <ul className="mt-2 space-y-1 text-sm">
          {hero.perks.map((perk) => (
            <li key={perk} className="flex gap-2">
              <span style={{ color: hero.accent }}>◆</span>
              {perk}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-mist">
          Başlangıç: Yumruk, Tekme, Kesik
          {hero.start.map((id) => `, ${getSkillInfo(id).name}`).join('')} · {hero.tonics} iksir. Diğer bütün yetenekler avda açılır.
        </p>
      </div>

      <button
        type="button"
        onClick={() => onPick(selected)}
        className="rounded-lg bg-white px-8 py-3 font-display text-xl font-bold uppercase tracking-widest text-ink-950 transition hover:bg-amber-200"
        data-testid="start-hunt"
      >
        {hero.name.split(' ')[0]} ile ava başla
      </button>
    </div>
  );
}
