import { useCallback, useEffect, useRef, useState } from 'react';
import { getSkill, getUnitDef } from '../../data';
import { QTE_MULTIPLIER } from '../../engine/qte';
import { getUnit, skillBlockReason, validTargets } from '../../engine/rules';
import type { QteGrade, SkillId, Uid } from '../../engine/types';
import { useBattleStore } from '../../store/battleStore';
import { BattleArena } from '../battle/BattleArena';
import { BattleLog } from '../battle/BattleLog';
import { QTEBar } from '../battle/QTEBar';
import { SkillMenu } from '../battle/SkillMenu';
import { TurnTimeline } from '../battle/TurnTimeline';
import { UnitCard } from '../battle/UnitCard';

const ENEMY_DELAY_MS = 900;

const BANNER: Record<QteGrade, { text: string; className: string }> = {
  perfect: { text: `Perfect ×${QTE_MULTIPLIER.perfect}`, className: 'text-6xl text-amber-300' },
  good: { text: `Good ×${QTE_MULTIPLIER.good}`, className: 'text-4xl text-sky-200' },
  miss: { text: 'Miss', className: 'text-4xl text-white/50' },
};

interface BattleScreenProps {
  /** Name of the place the battle happens, shown in the header. */
  siteName: string;
  onVictory: () => void;
  onRetry: () => void;
}

/** A 3D battlefield with the command HUD laid over it. */
export function BattleScreen({ siteName, onVictory, onRetry }: BattleScreenProps) {
  const battle = useBattleStore((s) => s.battle);
  const log = useBattleStore((s) => s.log);
  const hits = useBattleStore((s) => s.hits);
  const lastAction = useBattleStore((s) => s.lastAction);
  const qteStartsAt = useBattleStore((s) => s.qteStartsAt);
  const banner = useBattleStore((s) => s.banner);
  const useSkill = useBattleStore((s) => s.useSkill);
  const resolveQte = useBattleStore((s) => s.resolveQte);
  const enemyAct = useBattleStore((s) => s.enemyAct);

  const [selected, setSelected] = useState<SkillId | null>(null);

  // Shake the scene on a perfect Breakpoint without remounting the 3D canvas.
  const arenaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (banner?.grade !== 'perfect') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    arenaRef.current?.animate(
      [
        { transform: 'translate(0, 0)' },
        { transform: 'translate(-8px, 3px)' },
        { transform: 'translate(7px, -4px)' },
        { transform: 'translate(-5px, 2px)' },
        { transform: 'translate(0, 0)' },
      ],
      { duration: 400, easing: 'ease-out' },
    );
  }, [banner]);

  const active = getUnit(battle, battle.activeUid);
  const playerTurn = battle.phase === 'awaitCommand';
  const commander = playerTurn ? active : undefined;
  const targets: Uid[] = commander && selected ? validTargets(battle, commander, selected) : [];

  // Enemy turns resolve after a short beat so the player can follow the action.
  useEffect(() => {
    if (battle.phase !== 'enemyTurn') return;
    const timer = setTimeout(enemyAct, ENEMY_DELAY_MS);
    return () => clearTimeout(timer);
  }, [battle.phase, battle.turn, enemyAct]);

  useEffect(() => setSelected(null), [battle.turn, battle.phase]);

  const pickSkill = useCallback(
    (skillId: SkillId) => {
      if (!commander || skillBlockReason(commander, skillId)) return;
      const options = validTargets(battle, commander, skillId);
      const skill = getSkill(skillId);
      const needsChoice = (skill.target === 'enemy' || skill.target === 'ally') && options.length > 1;
      if (needsChoice) setSelected((current) => (current === skillId ? null : skillId));
      else if (options[0]) useSkill(skillId, options[0]);
    },
    [battle, commander, useSkill],
  );

  const selectTarget = useCallback(
    (uid: Uid) => {
      if (selected && targets.includes(uid)) useSkill(selected, uid);
    },
    [selected, targets, useSkill],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!commander) return;
      if (e.key === 'Escape') return setSelected(null);
      const skillId = getUnitDef(commander.defId).skills[Number(e.key) - 1];
      if (skillId) pickSkill(skillId);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commander, pickSkill]);

  const enemies = battle.units.filter((u) => u.team === 'enemy');
  const party = battle.units.filter((u) => u.team === 'player');
  const activeName = active ? getUnitDef(active.defId).name : '';

  const prompt =
    battle.phase === 'ended' || battle.phase === 'qte'
      ? ''
      : selected
        ? `${getSkill(selected).name} — choose a target (Esc to cancel)`
        : playerTurn
          ? `${activeName} — choose an action`
          : `${activeName} is acting…`;

  const card = (uid: Uid, slim: boolean) => (
    <UnitCard
      key={uid}
      unit={getUnit(battle, uid)!}
      active={uid === battle.activeUid}
      hit={hits[uid]}
      slim={slim}
      targetable={targets.includes(uid)}
      onSelect={() => selectTarget(uid)}
    />
  );

  return (
    <div className="relative h-full overflow-hidden bg-ink-950" data-testid="battle-screen">
      <div ref={arenaRef} className="absolute inset-0">
        <BattleArena battle={battle} hits={hits} lastAction={lastAction} targets={targets} onSelect={selectTarget} />
      </div>

      {/* HUD: lets clicks through to the 3D scene except on its own panels */}
      <div className="pointer-events-none absolute inset-0 flex flex-col">
        <header className="flex items-center justify-between gap-4 px-4 py-2">
          <p className="hidden font-display text-sm uppercase tracking-[0.3em] text-white/70 md:block">{siteName}</p>
          <TurnTimeline battle={battle} />
          <span className="rounded-full bg-ink-800/80 px-3 py-1 text-[11px] uppercase tracking-widest text-mist ring-1 ring-white/10">
            Turn <span className="tabular-nums text-white">{battle.turn}</span>
          </span>
        </header>

        <div className="pointer-events-auto flex w-full justify-start gap-3 px-3">{enemies.map((u) => card(u.uid, true))}</div>

        <div className="flex-1" />

        <p
          className="h-6 text-center font-display text-base uppercase tracking-[0.2em] text-white/80 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
          data-testid="prompt"
        >
          {prompt}
        </p>
        <div className="pointer-events-auto flex w-full justify-center gap-2 px-3 pb-1.5">{party.map((u) => card(u.uid, false))}</div>

        <footer className="pointer-events-auto grid h-32 grid-cols-[2fr_1fr] gap-2 border-t border-white/10 bg-ink-900/85 p-2.5 backdrop-blur">
          <SkillMenu unit={active?.team === 'player' ? active : undefined} enabled={playerTurn} selected={selected} onPick={pickSkill} />
          <div className="min-h-0 rounded-xl bg-ink-950/70 p-2.5 ring-1 ring-white/10">
            <BattleLog lines={log} />
          </div>
        </footer>
      </div>

      {battle.phase === 'qte' && battle.pending && active && (
        <QTEBar
          key={qteStartsAt}
          spec={battle.pending.qte}
          startsAt={qteStartsAt}
          skillName={getSkill(battle.pending.skillId).name}
          accent={getUnitDef(active.defId).accent}
          onResolve={resolveQte}
        />
      )}

      {banner && (
        <div key={banner.seq} className="pointer-events-none absolute inset-0 z-30" data-testid="qte-banner" data-grade={banner.grade}>
          {banner.grade === 'perfect' && <div className="anim-screen-flash absolute inset-0 bg-white" />}
          <p
            className={`anim-banner absolute left-1/2 top-1/2 whitespace-nowrap font-display font-black uppercase tracking-[0.2em] drop-shadow-[0_4px_12px_rgba(0,0,0,0.9)] ${BANNER[banner.grade].className}`}
          >
            {BANNER[banner.grade].text}
          </p>
        </div>
      )}

      {battle.result && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-ink-950/75 backdrop-blur-sm">
          <div className="rounded-2xl bg-ink-800 px-12 py-8 text-center ring-1 ring-white/15" data-testid="result">
            <h2
              className={`font-display text-5xl font-black uppercase tracking-[0.3em] ${
                battle.result === 'victory' ? 'text-amber-300' : 'text-rose-400'
              }`}
            >
              {battle.result === 'victory' ? 'Victory' : 'Defeat'}
            </h2>
            <p className="mt-2 text-sm text-mist">
              {battle.result === 'victory' ? 'The blight is sealed.' : 'The party falls. The blight still waits.'}
            </p>
            <button
              type="button"
              onClick={battle.result === 'victory' ? onVictory : onRetry}
              className="mt-6 rounded-lg bg-white px-6 py-2 font-display text-lg font-bold uppercase tracking-widest text-ink-950 transition hover:bg-amber-200"
              data-testid="result-action"
            >
              {battle.result === 'victory' ? 'Continue' : 'Try again'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
