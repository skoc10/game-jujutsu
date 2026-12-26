import { useEffect, useState } from 'react';
import { getHero } from '../../data/heroes';
import { edgeCost, MAX_EDGE, MAX_SOUL, swords } from '../../data/swords';
import { SPIRIT_STAGE, useGameStore } from '../../store/gameStore';
import { BookTab, TeamTab } from './BookTabs';
import { BIND_LABELS, keyLabel, RESERVED, type BindAction } from '../../world/bindings';
import {
  learnBlockReason,
  MAX_RANK,
  MAX_SKILL_LEVEL,
  nextRankAt,
  rankOf,
  skillLevel,
  skills,
  USES_PER_SKILL_LEVEL,
  type MasteryTree,
  type SkillSlot,
} from '../../world/progress';

const TREES: { id: MasteryTree; title: string; hint: string; color: string }[] = [
  { id: 'fist', title: 'Yumruk Ustalığı', hint: 'İsabet eden her yumruk ve tekmeyle gelişir.', color: '#ff7a5c' },
  { id: 'blade', title: 'Kılıç Ustalığı', hint: 'İsabet eden her kesikle gelişir.', color: '#9fc0ff' },
  { id: 'power', title: 'Teknik Ustalığı', hint: 'İsabet eden her öz tekniğiyle gelişir.', color: '#49e0ff' },
];

/** What to show as the key for a skill-bar slot. */
export function slotKey(slot: SkillSlot, bindings: Record<BindAction, string>): string {
  if (slot === 'attack') return 'Sol tık';
  if (slot === 'heavy') return 'Sağ tık';
  return keyLabel(bindings[slot]);
}

/** Kılıçlar: the blade in hand, the ones that can be forged in the Ruh Diyarı, and honing. */
function Forge() {
  const progress = useGameStore((s) => s.progress);
  const stage = useGameStore((s) => s.stage);
  const buy = useGameStore((s) => s.buySword);
  const hone = useGameStore((s) => s.honeSword);
  const open = stage >= SPIRIT_STAGE;
  return (
    <div className="mb-4 rounded-xl bg-ink-800/70 p-4 ring-1 ring-white/10" data-testid="forge">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-xl font-bold tracking-wide">Kılıçlar</h3>
        <p className="text-xs text-mist">
          Ruh özü {progress.soul}/{MAX_SOUL} (her biri bütün vuruşlara +%1) · {open ? 'Ruh Diyarı’na vardın: dövebilirsin' : 'Yeni kılıçlar Ruh Diyarı’nda dövülür'}
        </p>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {swords.map((sword) => {
          const owned = progress.swords.includes(sword.id);
          const held = progress.sword === sword.id;
          return (
            <button
              key={sword.id}
              className={`rounded-xl p-3 text-left ring-1 transition ${held ? 'bg-white/15 ring-white' : 'bg-black/30 ring-white/10 hover:bg-white/10'} ${!owned && !open ? 'opacity-50' : ''}`}
              onClick={() => buy(sword.id)}
              data-testid={`sword-${sword.id}`}
            >
              <span className="block h-1.5 w-full rounded-full" style={{ background: sword.color, boxShadow: `0 0 10px ${sword.color}` }} />
              <span className="mt-2 block font-display text-lg font-bold">{sword.name}</span>
              <span className="block text-xs text-white/75">{sword.text}</span>
              <span className="mt-1 block text-xs text-amber-200">
                {sword.bonus > 0 ? `+%${Math.round(sword.bonus * 100)} kılıç hasarı · ` : ''}
                {held ? 'Elinde' : owned ? 'Eline al' : `${sword.cost} parşömen`}
              </span>
            </button>
          );
        })}
      </div>
      <button className="mt-3 rounded-lg bg-amber-400/20 px-4 py-2 text-sm ring-1 ring-amber-300/40 hover:bg-amber-400/30 disabled:opacity-40" disabled={progress.edge >= MAX_EDGE} onClick={hone} data-testid="hone">
        Kılıcı bile ({progress.edge}/{MAX_EDGE}){progress.edge < MAX_EDGE ? ` · ${edgeCost(progress.edge)} parşömen · +%10 hasar` : ' · en keskin'}
      </button>
    </div>
  );
}

function TreeTab({ treeId }: { treeId: MasteryTree }) {
  const progress = useGameStore((s) => s.progress);
  const bindings = useGameStore((s) => s.bindings);
  const learnSkill = useGameStore((s) => s.learnSkill);
  const tree = TREES.find((t) => t.id === treeId)!;
  const hero = getHero(progress.hero);
  const points = progress.mastery[tree.id];
  const rank = rankOf(points);
  const next = nextRankAt(points);

  return (
    <div className="mt-4" data-testid={`tree-${tree.id}`}>
      {tree.id === 'blade' && <Forge />}
      <div className="rounded-xl bg-ink-800/70 p-4 ring-1 ring-white/10">
        <div className="flex items-baseline justify-between">
          <h3 className="font-display text-2xl font-bold" style={{ color: tree.color }}>
            {tree.title}
          </h3>
          <span className="tabular-nums">
            Rütbe {rank}/{MAX_RANK}
          </span>
        </div>
        <p className="text-sm text-mist">{tree.hint}</p>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-black/50">
          <div className="h-full" style={{ width: `${next ? Math.min(100, (points / next) * 100) : 100}%`, background: tree.color }} />
        </div>
        <p className="mt-1 text-xs tabular-nums text-mist">{next ? `${points} / ${next} isabet → ${rank + 1}. rütbe` : 'Ustalaşıldı'}</p>
      </div>

      <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {skills
          .filter((skill) => skill.tree === tree.id)
          .map((skill) => {
            const known = progress.learned.includes(skill.id);
            const blocked = learnBlockReason(progress, skill.id);
            const level = skillLevel(progress, skill.id);
            const uses = progress.uses[skill.id] ?? 0;
            const domain = skill.id === 'domain';
            const sig = skill.id === 'signature';
            return (
              <li
                key={skill.id}
                className={`flex flex-col rounded-xl p-3 ring-1 ${known ? 'bg-white/5 ring-white/20' : 'bg-black/30 ring-white/5'}`}
                data-testid={`skill-${skill.id}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-lg font-bold" style={domain ? { color: hero.domain.glow } : undefined}>
                    {domain ? `${skill.name}: ${hero.domain.name}` : sig ? `${skill.name}: ${hero.signature.name}` : skill.name}
                  </span>
                  {skill.slot ? (
                    <kbd className="rounded bg-black/50 px-1.5 py-0.5 text-[10px] uppercase tracking-wider text-amber-300">{slotKey(skill.slot, bindings)}</kbd>
                  ) : (
                    <span className="text-[10px] uppercase tracking-wider text-mist">Pasif</span>
                  )}
                </div>
                <p className="mt-1 flex-1 text-sm leading-5 text-mist">{domain ? `${hero.domain.text} ${skill.text}` : sig ? hero.signature.text : skill.text}</p>
                {known ? (
                  <p className="mt-2 text-xs tracking-wide text-vital">
                    Öğrenildi
                    {skill.slot &&
                      (level < MAX_SKILL_LEVEL
                        ? ` · Seviye ${level} · ${uses % USES_PER_SKILL_LEVEL}/${USES_PER_SKILL_LEVEL} kullanım`
                        : ` · Seviye ${level} (en yüksek)`)}
                  </p>
                ) : (
                  <button
                    className="mt-2 w-full rounded-md px-2 py-1.5 text-sm font-semibold enabled:bg-amber-400 enabled:text-black enabled:hover:bg-amber-300 disabled:bg-white/5 disabled:text-mist"
                    disabled={blocked !== null}
                    onClick={() => learnSkill(skill.id)}
                    data-testid={`learn-${skill.id}`}
                  >
                    {blocked ?? `${skill.cost} parşömenle al`}
                  </button>
                )}
              </li>
            );
          })}
      </ul>
    </div>
  );
}

const KEY_GROUPS: { title: string; actions: BindAction[] }[] = [
  { title: 'Hareket', actions: ['forward', 'back', 'left', 'right', 'sprint', 'jump'] },
  { title: 'Dövüş', actions: ['swap', 'guard', 'skill1', 'skill2', 'tonic'] },
  { title: 'Teknikler', actions: ['skill3', 'skill4', 'skill5', 'signature', 'command', 'nextMove', 'wheel', 'veil', 'flow', 'domain', 'form'] },
  { title: 'Diğer', actions: ['interact', 'panel', 'map', 'pixel', 'mute'] },
];

function KeysTab() {
  const bindings = useGameStore((s) => s.bindings);
  const setBinding = useGameStore((s) => s.setBinding);
  const [waiting, setWaiting] = useState<BindAction | null>(null);

  // Capture the next key press before the game's own handlers see it.
  useEffect(() => {
    if (!waiting) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!RESERVED.includes(e.code)) setBinding(waiting, e.code === 'ShiftRight' ? 'ShiftLeft' : e.code);
      setWaiting(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [waiting, setBinding]);

  return (
    <div className="mt-4">
      <p className="text-sm text-mist">
        Bir satıra tıkla, sonra yeni tuşa bas. Tuş başka bir eylemdeyse ikisi yer değiştirir. Sol tık saldırı, sağ tık ağır saldırıdır; fare tuşları sabittir.
      </p>
      {KEY_GROUPS.map((group) => (
        <section key={group.title} className="mt-4">
          <h3 className="text-xs font-bold uppercase tracking-[0.25em] text-amber-300/80">{group.title}</h3>
          <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {group.actions.map((action) => (
          <button
            key={action}
            className={`flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm ring-1 ${waiting === action ? 'bg-amber-400/20 ring-amber-300' : 'bg-ink-800/70 ring-white/10 hover:bg-white/10'}`}
            onClick={() => setWaiting(action)}
            data-testid={`bind-${action}`}
          >
            <span>{BIND_LABELS[action]}</span>
            <kbd className="rounded bg-black/50 px-2 py-0.5 text-xs font-bold text-amber-300">{waiting === action ? 'Tuşa bas…' : keyLabel(bindings[action])}</kbd>
          </button>
        ))}
          </div>
        </section>
      ))}
    </div>
  );
}

type Tab = MasteryTree | 'keys' | 'book' | 'team';
const TABS: [Tab, string][] = [
  ['fist', 'Yumruk'],
  ['blade', 'Kılıç'],
  ['power', 'Teknik'],
  ['book', 'Kitap'],
  ['team', 'Ekip'],
  ['keys', 'Tuşlar'],
];

/** The skill page: fills the screen and pauses the hunt. Tabs along the top: Yumruk, Kılıç, Teknik, then the key layout. */
export function MasteryPanel() {
  const progress = useGameStore((s) => s.progress);
  const bindings = useGameStore((s) => s.bindings);
  const setPanel = useGameStore((s) => s.setPanel);
  const [tab, setTab] = useState<Tab>('fist');

  return (
    <div className="pointer-events-auto absolute inset-0 z-20 flex flex-col overflow-y-auto bg-ink-950/95 p-6 backdrop-blur" data-testid="mastery-panel">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl font-black tracking-wide">Yetenek Sayfası</h2>
          <p className="text-sm text-mist">
            {getHero(progress.hero).name} · Seviye {progress.level} ·{' '}
            <span className="font-semibold text-amber-300" data-testid="scroll-count">
              {progress.scrolls} parşömen
            </span>{' '}
            · {progress.relics} yadigâr
          </p>
        </div>
        <button className="rounded-lg bg-white/10 px-4 py-2 text-sm hover:bg-white/20" onClick={() => setPanel(false)} data-testid="close-panel">
          Kapat ({keyLabel(bindings.panel)})
        </button>
      </div>

      <div className="mt-4 flex gap-2 border-b border-white/10 pb-3">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            className={`rounded-lg px-6 py-2 font-display text-lg font-bold tracking-wide ${tab === id ? 'bg-white text-ink-950' : 'bg-white/10 hover:bg-white/20'}`}
            onClick={() => setTab(id)}
            data-testid={`tab-${id}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'keys' ? <KeysTab /> : tab === 'book' ? <BookTab /> : tab === 'team' ? <TeamTab /> : <TreeTab treeId={tab} />}
      <p className="mt-4 text-xs text-mist">
        Parşömenler lanetlerden, temizlenen kapanlardan ve sandıklardan çıkar. Bir yeteneği almak için o dalın rütbesi de yetmelidir; rütbe o dalla isabet ettirdikçe artar.
      </p>
    </div>
  );
}
