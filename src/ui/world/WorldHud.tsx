import { useEffect, useState } from 'react';
import { quests } from '../../data/quests';
import { getHero } from '../../data/heroes';
import { useGameStore } from '../../store/gameStore';
import { keyLabel } from '../../world/bindings';
import type { ActiveSkill } from '../../world/combat';
import { guardianCount } from '../../data/traps';
import { getOrb, orbs, type OrbKind } from '../../data/orbs';
import { spirits, type SpiritKind } from '../../data/spirits';
import { combat, fxQueue, player } from '../../store/gameStore';
import { challengeSpirit, FORM_RELICS, MOUNT_TIME, MOVES } from '../../world/combat';
import { relicCount } from '../../world/progress';
import { getSkillInfo, hasSkill, MAX_ESSENCE, maxHpAt, skillLevel, xpToNext } from '../../world/progress';
import { objectiveText } from '../../world/quest';
import { BigMap } from './BigMap';
import { MasteryPanel, slotKey } from './MasteryPanel';

const TOAST_MS = 5000;

/** Skills shown on the bar; the two mouse slots depend on the stance. */
const BAR: ActiveSkill[] = ['undertow', 'burst', 'collapse', 'signature', 'veil', 'flow', 'domain'];

/** DOM overlay for the hunt: quest tracker, compass, vitals, skill bar, prompts. */
export function WorldHud() {
  const stageIndex = useGameStore((s) => s.stage);
  const done = useGameStore((s) => s.done);
  const hud = useGameStore((s) => s.hud);
  const toast = useGameStore((s) => s.toast);
  const stage = quests[stageIndex];
  const progress = useGameStore((s) => s.progress);
  const stance = useGameStore((s) => s.stance);
  const bindings = useGameStore((s) => s.bindings);
  const muted = useGameStore((s) => s.muted);
  const panelOpen = useGameStore((s) => s.panelOpen);
  const portal = useGameStore((s) => s.portal);
  const realm = quests[useGameStore((s) => s.stage)]?.realm;
  const hurtSeq = useGameStore((s) => s.hurtSeq);
  const maxHp = maxHpAt(progress.level);

  const [visibleToast, setVisibleToast] = useState<string | null>(null);
  useEffect(() => {
    if (!toast) return;
    setVisibleToast(toast.text);
    const timer = setTimeout(() => setVisibleToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const [locked, setLocked] = useState(false);
  useEffect(() => {
    const onChange = () => setLocked(document.pointerLockElement !== null);
    document.addEventListener('pointerlockchange', onChange);
    return () => document.removeEventListener('pointerlockchange', onChange);
  }, []);

  if (!stage) return null;
  const ahead = Math.abs(hud.bearing) < 0.12;
  const slots: ActiveSkill[] = [...(stance === 'fist' ? (['punch', 'kick', 'shock', 'barrage'] as const) : (['slash', 'bladeThrow', 'lunge', 'storm'] as const)), ...BAR];

  return (
    <div className="pointer-events-none absolute inset-0 select-none">
      {/* quest tracker */}
      <div className="absolute left-4 top-4 max-w-xs rounded-xl bg-ink-900/80 p-3 ring-1 ring-white/10 backdrop-blur" data-testid="quest">
        <p className="text-[10px] uppercase tracking-[0.3em] text-mist">
          Av {stageIndex + 1} / {quests.length}
        </p>
        <h2 className="font-display text-xl font-bold tracking-wide">{stage.title}</h2>
        <p className="mt-1 text-sm text-essence" data-testid="objective">
          {portal ? 'Portaldan geç: sıradaki boyut seni bekliyor' : objectiveText(stage, done)}
        </p>
        <p className="mt-1 text-[11px] text-mist" data-testid="relics">
          Yadigâr {relicCount(progress)} / {guardianCount * (progress.hero === 'ren' ? 2 : 1)} · Ses {muted ? 'kapalı' : 'açık'} ({keyLabel(bindings.mute)})
        </p>
      </div>

      {/* compass, or the great blight's health while it is up */}
      {hud.boss ? (
        <div className="absolute left-1/2 top-4 w-[min(30rem,60%)] -translate-x-1/2" data-testid="boss-bar">
          <p className="text-center font-display text-lg font-bold tracking-widest text-rose-200">
            {hud.boss.name} <span className="ml-1 rounded bg-rose-900/80 px-1.5 py-0.5 align-middle text-[10px] tracking-wider" data-testid="boss-rank">{hud.boss.rank === 'Özel' ? 'Özel Sınıf' : `${hud.boss.rank}. Sınıf`}</span>
          </p>
          <div className="mt-1 h-3 overflow-hidden rounded-full bg-black/60 ring-1 ring-rose-400/50">
            <div className="h-full bg-rose-500 transition-[width] duration-150" style={{ width: `${(hud.boss.hp / hud.boss.maxHp) * 100}%` }} />
          </div>
          <p className="mt-0.5 text-center text-[11px] tabular-nums text-mist">
            {hud.boss.hp} / {hud.boss.maxHp}
          </p>
        </div>
      ) : (
        <div className="absolute left-1/2 top-4 flex -translate-x-1/2 flex-col items-center" data-testid="compass">
          <div
            className={`text-3xl leading-none transition-transform duration-100 ${ahead ? 'text-amber-300' : 'text-white/80'}`}
            style={{ transform: `rotate(${hud.bearing}rad)` }}
            aria-hidden
          >
            ▲
          </div>
          <p className="mt-1 rounded-full bg-ink-900/80 px-3 py-0.5 text-xs tracking-wider ring-1 ring-white/10">
            {hud.label} · <span className="tabular-nums">{hud.distance}</span> m
          </p>
        </div>
      )}

      {/* red flash when a blight lands a blow */}
      {hurtSeq > 0 && <div key={hurtSeq} className="hurt-flash absolute inset-0" />}
      {hud.flow > 0 && <div className="flow-glow absolute inset-0" />}

      {hud.foes > 0 && !hud.boss && (
        <p className="absolute left-1/2 top-20 -translate-x-1/2 rounded-full bg-rose-950/80 px-3 py-0.5 text-xs uppercase tracking-widest text-rose-200 ring-1 ring-rose-400/40" data-testid="foe-count">
          {hud.foes} lanet peşinde{hud.topRank ? ` · en yükseği ${hud.topRank === 'Özel' ? 'Özel' : hud.topRank + '.'} sınıf` : ''}
        </p>
      )}
      {hud.combo > 1 && (
        <p className="absolute right-6 top-1/3 font-display text-3xl font-black italic text-amber-300 drop-shadow" data-testid="combo">
          {hud.combo} vuruş
        </p>
      )}
      {hud.flow > 0 && (
        <p className="absolute left-6 top-1/3 font-display text-2xl font-black italic text-violet-300 drop-shadow" data-testid="flow">
          AKIŞ {hud.flow}s
        </p>
      )}

      {hud.domain > 0 && (
        <p className="absolute left-1/2 top-24 -translate-x-1/2 text-center font-display text-2xl font-black tracking-[0.2em] drop-shadow" style={{ color: getHero(progress.hero).domain.glow }} data-testid="domain">
          {getHero(progress.hero).domain.name.toUpperCase()} · {hud.domain}s
        </p>
      )}

      {/* level and health, bottom left */}
      <div className="absolute bottom-28 left-4 w-56 rounded-xl bg-ink-900/80 p-3 ring-1 ring-white/10 backdrop-blur" data-testid="vitals">
        <div className="flex items-baseline justify-between text-xs">
          <span className="font-display text-base font-bold" data-testid="level">
            {getHero(progress.hero).name.split(' ')[0]} · Seviye {progress.level}
          </span>
          <span className="tabular-nums text-mist">
            {progress.xp} / {xpToNext(progress.level)} tp
          </span>
        </div>
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-black/50">
          <div className="h-full bg-amber-300" style={{ width: `${(progress.xp / xpToNext(progress.level)) * 100}%` }} />
        </div>
        <div className="mt-2 h-3 overflow-hidden rounded-full bg-black/50">
          <div className="h-full bg-vital transition-[width] duration-150" style={{ width: `${(hud.hp / maxHp) * 100}%` }} />
        </div>
        <p className="mt-0.5 flex justify-between text-[11px] tabular-nums text-mist">
          <span data-testid="hp">
            Can {hud.hp} / {maxHp}
          </span>
          <span data-testid="pouch">
            {progress.scrolls} parşömen · {progress.tonics} iksir ({keyLabel(bindings.tonic)})
          </span>
        </p>
      </div>

      {/* energy bar and skill bar, bottom centre */}
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5">
        <div className="w-full" data-testid="energy">
          <div className="h-2.5 overflow-hidden rounded-full bg-black/60 ring-1 ring-essence/40">
            <div className="h-full bg-essence transition-[width] duration-150" style={{ width: `${(hud.essence / MAX_ESSENCE) * 100}%` }} />
          </div>
          <p className="mt-0.5 text-center text-[10px] uppercase tracking-[0.25em] text-essence" data-testid="essence">
            Öz Enerjisi {hud.essence} / {MAX_ESSENCE}
          </p>
        </div>
        <div className="flex gap-1.5" data-testid="skill-bar">
          <div className="flex h-16 w-16 flex-col items-center justify-center rounded-lg bg-ink-900/85 ring-1 ring-amber-300/50" data-testid="stance">
            <span className="text-[10px] font-bold tracking-wider text-amber-300/90">{keyLabel(bindings.swap)}</span>
            <span className="text-lg leading-none">{stance === 'fist' ? '✊' : '🗡'}</span>
            <span className="text-[10px]">{stance === 'fist' ? 'Yumruk' : 'Kılıç'}</span>
          </div>
          {slots.map((id) => {
            const info = getSkillInfo(id);
            const known = hasSkill(progress, id);
            const cooling = hud.cooldowns[id];
            const active = (id === 'flow' && hud.flow > 0) || (id === 'domain' && hud.domain > 0) || (id === 'veil' && hud.veil) || (id === 'signature' && hud.orb !== null);
            return (
              <div
                key={id}
                className={`flex h-16 w-14 flex-col items-center justify-center rounded-lg px-0.5 text-center ring-1 ${
                  active ? 'bg-violet-900/80 ring-violet-300' : known ? 'bg-ink-900/85 ring-white/20' : 'bg-ink-900/50 text-mist/50 ring-white/5'
                }`}
                data-known={known}
                data-skill={id}
              >
                <span className="text-[10px] font-bold tracking-wider text-amber-300/90">{info.slot ? slotKey(info.slot, bindings) : ''}</span>
                <span className="text-[10px] leading-3">{!known ? 'Kilitli' : id === 'domain' ? 'Alan' : id === 'veil' ? 'Perde' : id === 'signature' ? getHero(progress.hero).signature.name : info.name}</span>
                {cooling !== undefined ? (
                  <span className="text-[10px] tabular-nums text-rose-300">{cooling.toFixed(1)}s</span>
                ) : (
                  known && <span className="text-[9px] text-mist">Sv {skillLevel(progress, id)}</span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {(relicCount(progress) >= FORM_RELICS || progress.cursed || hud.form > 0) && (
        <p
          className={`absolute bottom-28 right-4 rounded-xl px-3 py-2 text-center text-xs ring-1 ${hud.form > 0 ? 'bg-rose-900/85 ring-rose-300' : 'bg-ink-900/80 ring-rose-400/40'}`}
          data-testid="form"
        >
          <span className="block font-display text-sm font-bold tracking-widest text-rose-200">{relicCount(progress) >= FORM_RELICS ? 'Hükümdar Formu' : 'Lanet Formu'}</span>
          {hud.form > 0 ? `Açık · ${keyLabel(bindings.form)} ile çık` : `${keyLabel(bindings.form)} ile kuşan`}
        </p>
      )}
      {hud.form > 0 && <div className="pointer-events-none absolute inset-0 ring-[10px] ring-inset ring-rose-600/40" />}
      {hud.form > 0 && <div key={`form-${hud.form > 0}`} className="form-burst pointer-events-none absolute inset-0" />}
      {realm === 'illusion' && <div className="pointer-events-none absolute inset-0 ring-[6px] ring-inset ring-teal-300/25" />}
      {hud.slowed && <div className="pointer-events-none absolute inset-0 ring-[14px] ring-inset ring-sky-300/40" data-testid="slowed" />}

      {(hud.veil || hud.guarding || hud.riding || hud.orb) && (
        <p className="absolute left-1/2 top-32 -translate-x-1/2 rounded-full bg-ink-900/85 px-4 py-1 text-xs uppercase tracking-widest text-sky-200 ring-1 ring-sky-300/50" data-testid="state">
          {[hud.veil && 'Dokunulmaz Perde', hud.guarding && 'Koruma', hud.riding && 'Gök Kanadı', hud.orb && `Elde: ${getOrb(hud.orb as OrbKind).name} · sol tık ile fırlat`].filter(Boolean).join(' · ')}
        </p>
      )}
      {hud.veil && <div className="pointer-events-none absolute inset-0 ring-[8px] ring-inset ring-sky-200/30" />}
      {hud.riding && (
        <div className="absolute left-1/2 top-40 w-56 -translate-x-1/2" data-testid="wing">
          <div className="h-2.5 overflow-hidden rounded-full bg-black/60 ring-1 ring-amber-300/50">
            <div className={`h-full transition-[width] duration-150 ${hud.mount <= 4 ? 'bg-rose-400' : 'bg-amber-300'}`} style={{ width: `${(hud.mount / MOUNT_TIME) * 100}%` }} />
          </div>
          <p className="mt-0.5 text-center text-[10px] uppercase tracking-[0.25em] text-amber-200">Kanat Gücü {hud.mount} sn</p>
        </div>
      )}
      {hud.moves.some((m) => m.able) && (
        <div className="absolute right-4 top-1/2 flex w-44 -translate-y-1/2 flex-col gap-1.5" data-testid="moves">
          <p className="text-right text-[10px] uppercase tracking-[0.25em] text-violet-200">
            Ruh hareketleri · {keyLabel(bindings.nextMove)} seç · {keyLabel(bindings.command)} kullan
          </p>
          {hud.moves.map((m) => {
            const chosen = m.id === hud.move;
            return (
              <div
                key={m.id}
                className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ring-1 ${chosen ? 'bg-violet-500/40 ring-violet-200' : 'bg-ink-900/75 ring-white/15'} ${m.able ? '' : 'opacity-40'}`}
                data-testid={`move-${m.id}`}
              >
                <span className="font-display font-bold tracking-wide">
                  {chosen ? '▶ ' : ''}
                  {MOVES[m.id].name}
                </span>
                <span className={`text-xs ${m.wait > 0 ? 'text-rose-300' : 'text-emerald-300'}`}>{!m.able ? 'ruh yok' : m.wait > 0 ? `${m.wait} sn` : 'hazır'}</span>
              </div>
            );
          })}
        </div>
      )}
      <Wheel />

      {/* crosshair */}
      <div className="absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 ring-2 ring-black/40" />

      {hud.prompt && (
        <p
          className="absolute left-1/2 top-[60%] -translate-x-1/2 rounded-lg bg-ink-900/90 px-4 py-2 font-display text-lg tracking-wide ring-1 ring-white/20"
          data-testid="use-prompt"
        >
          {hud.prompt}
        </p>
      )}

      {visibleToast && (
        <p
          key={toast?.seq}
          className="absolute bottom-36 left-1/2 w-[min(32rem,90%)] -translate-x-1/2 rounded-xl bg-ink-900/90 px-5 py-3 text-center text-sm leading-6 ring-1 ring-white/15"
          data-testid="toast"
        >
          {visibleToast}
        </p>
      )}

      <p className="absolute right-4 top-4 max-w-[16rem] rounded-lg bg-ink-900/70 px-3 py-1.5 text-right text-[11px] leading-4 text-mist ring-1 ring-white/10">
        Fare: bak ve vur · {keyLabel(bindings.forward)}
        {keyLabel(bindings.left)}
        {keyLabel(bindings.back)}
        {keyLabel(bindings.right)}: yürü · {keyLabel(bindings.sprint)}: koş
        <br />
        {keyLabel(bindings.interact)}: etkileşim · {keyLabel(bindings.panel)}: yetenekler, kitap, ekip · {keyLabel(bindings.map)}: harita
      </p>

      {!locked && !panelOpen && (
        <p className="absolute left-1/2 top-[42%] -translate-x-1/2 rounded-xl bg-ink-900/85 px-5 py-2 font-display text-lg tracking-wide ring-1 ring-white/20" data-testid="click-hint">
          Fareyle bakmak ve dövüşmek için tıkla
        </p>
      )}
      {panelOpen && <MasteryPanel />}
      <BigMap />
    </div>
  );
}

/**
 * The wheel (R): the Çağırıcı picks which spirit the summon key calls, the Kör Usta which orb forms in his palm.
 * Spirits that have not been beaten at their shrine yet are shown locked, with where to find them.
 */
function Wheel() {
  const open = useGameStore((s) => s.wheelOpen);
  const setWheel = useGameStore((s) => s.setWheel);
  const hero = useGameStore((s) => s.progress.hero);
  const tamed = useGameStore((s) => s.progress.tamed);
  const key = useGameStore((s) => keyLabel(s.bindings.wheel));
  if (!open) return null;
  const summoner = hero === 'iris';
  const items = summoner
    ? spirits.map((sp) => {
        const owned = tamed.includes(sp.id);
        return { id: sp.id, name: sp.name, text: owned ? sp.text : 'Vahşi. Tıkla: karşına çıksın, yen ve evcilleştir.', color: sp.color, owned, picked: combat.spirit === sp.id };
      })
    : orbs.map((o) => ({ id: o.id, name: o.name, text: `${o.text} (${o.cost} enerji)`, color: o.color, owned: true, picked: combat.orbPick === o.id }));
  const radius = 230;
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-ink-950/70 backdrop-blur-sm" data-testid="wheel" onClick={() => setWheel(false)}>
      <div className="relative h-[560px] w-[560px]">
        <div className="absolute left-1/2 top-1/2 w-44 -translate-x-1/2 -translate-y-1/2 text-center">
          <p className="font-display text-2xl font-bold tracking-widest">{summoner ? 'Ruh Çarkı' : 'Top Çarkı'}</p>
          <p className="mt-1 text-xs text-mist">Seç ve kapat. {key} ile de kapanır.</p>
        </div>
        {items.map((item, i) => {
          const a = (i / items.length) * Math.PI * 2 - Math.PI / 2;
          return (
            <button
              key={item.id}
              className={`absolute w-40 -translate-x-1/2 -translate-y-1/2 rounded-xl p-2 text-center ring-2 transition ${
                item.picked ? 'bg-white/15 ring-amber-300' : item.owned ? 'bg-ink-900/90 ring-white/20 hover:bg-white/10' : 'bg-rose-950/70 ring-rose-400/40 hover:bg-rose-900/60'
              }`}
              style={{ left: 280 + Math.cos(a) * radius, top: 280 + Math.sin(a) * radius }}
              data-testid={`wheel-${item.id}`}
              onClick={(e) => {
                e.stopPropagation();
                if (summoner && !item.owned) {
                  // a wild one: call it out to be beaten and tamed
                  const events = challengeSpirit(combat, item.id as SpiritKind, player, useGameStore.getState().progress.level);
                  fxQueue.push(...events);
                  useGameStore.getState().applyCombat(events);
                } else if (summoner) combat.spirit = item.id as SpiritKind;
                else combat.orbPick = item.id as OrbKind;
                setWheel(false);
              }}
            >
              <span className="mx-auto block h-6 w-6 rounded-full ring-2 ring-white/40" style={{ background: item.color }} />
              <span className="mt-1 block font-display text-sm font-bold">{item.name}</span>
              <span className="block text-[10px] leading-3 text-mist">{item.text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
