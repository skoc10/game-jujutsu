import { getSkill, getUnitDef } from '../../data';
import { skillBlockReason } from '../../engine/rules';
import type { SkillDef, SkillId, UnitState } from '../../engine/types';

interface SkillMenuProps {
  unit: UnitState | undefined;
  enabled: boolean;
  selected: SkillId | null;
  onPick: (skillId: SkillId) => void;
}

function effectLabel(skill: SkillDef): string {
  if (skill.power > 0) return `×${skill.power.toFixed(1)}`;
  if (skill.heal) return `Heal ${Math.round(skill.heal * 100)}%`;
  return '';
}

export function SkillMenu({ unit, enabled, selected, onPick }: SkillMenuProps) {
  if (!unit) {
    return <div className="flex h-full items-center justify-center text-sm uppercase tracking-widest text-mist">Enemy turn</div>;
  }
  const def = getUnitDef(unit.defId);

  return (
    <div className="grid h-full auto-cols-fr grid-flow-col gap-2">
      {def.skills.map((id, i) => {
        const skill = getSkill(id);
        const blocked = skillBlockReason(unit, id);
        const cooldown = unit.cooldowns[id] ?? 0;
        const disabled = !enabled || blocked !== null;
        return (
          <button
            key={id}
            type="button"
            disabled={disabled}
            onClick={() => onPick(id)}
            data-testid={`skill-${id}`}
            className={`relative flex flex-col rounded-xl border p-2.5 text-left transition-all duration-150 ${
              selected === id ? 'border-white/70 bg-ink-600' : 'border-white/10 bg-ink-700/80'
            } ${disabled ? 'cursor-not-allowed opacity-45' : 'hover:-translate-y-0.5 hover:border-white/40 hover:bg-ink-600'}`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-base font-bold leading-tight tracking-wide">{skill.name}</span>
              <kbd className="rounded bg-ink-950 px-1.5 py-0.5 text-[10px] text-mist ring-1 ring-white/10">{i + 1}</kbd>
            </div>
            <p className="mt-1 flex-1 overflow-hidden text-[11px] leading-4 text-mist">{skill.description}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[10px] font-semibold uppercase tracking-wider">
              {skill.cost > 0 ? (
                <span className="text-essence">−{skill.cost} Essence</span>
              ) : (
                <span className="text-vital">+{skill.essenceGain} Essence</span>
              )}
              <span className="text-white/60">{effectLabel(skill)}</span>
              {skill.qte && <span className="text-amber-300">QTE</span>}
              {enabled && blocked && (
                <span className="text-rose-300">{cooldown > 0 ? `Ready in ${cooldown}` : blocked}</span>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
