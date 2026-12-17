import type { SkillDef, SkillId, StatusDef, StatusId, UnitDef, UnitDefId } from '../engine/types';
import { characters } from './characters';
import { enemies } from './enemies';
import { skills } from './skills';
import { statuses } from './statuses';

const unitIndex = new Map<UnitDefId, UnitDef>([...characters, ...enemies].map((u) => [u.id, u]));
const skillIndex = new Map<SkillId, SkillDef>(skills.map((s) => [s.id, s]));
const statusIndex = new Map<StatusId, StatusDef>(statuses.map((s) => [s.id, s]));

export function getUnitDef(id: UnitDefId): UnitDef {
  const def = unitIndex.get(id);
  if (!def) throw new Error(`Unknown unit: ${id}`);
  return def;
}

export function getSkill(id: SkillId): SkillDef {
  const def = skillIndex.get(id);
  if (!def) throw new Error(`Unknown skill: ${id}`);
  return def;
}

export function getStatus(id: StatusId): StatusDef {
  const def = statusIndex.get(id);
  if (!def) throw new Error(`Unknown status: ${id}`);
  return def;
}

export { characters, enemies, skills, statuses };
