import type { StatusDef } from '../engine/types';

export const statuses: StatusDef[] = [
  {
    id: 'flow',
    name: 'Flow',
    short: 'FLOW',
    description: '+25% crit rate and wider Breakpoint windows.',
    type: 'buff',
    maxStacks: 1,
    effects: [
      { kind: 'statAdd', stat: 'critRate', value: 0.25 },
      { kind: 'qteWindow', bonus: 0.25 },
    ],
  },
  {
    id: 'burn',
    name: 'Burn',
    short: 'BURN',
    description: 'Takes 4% of max HP per stack at the start of each turn.',
    type: 'debuff',
    maxStacks: 3,
    effects: [{ kind: 'dot', pctMaxHp: 0.04 }],
  },
  {
    id: 'soul_wound',
    name: 'Soul Wound',
    short: 'SOUL',
    description: 'Max HP reduced by 8% per stack.',
    type: 'debuff',
    maxStacks: 4,
    effects: [{ kind: 'maxHpCut', pct: 0.08 }],
  },
  {
    id: 'marked',
    name: 'Fault Line',
    short: 'MARK',
    description: 'The next hit taken is a guaranteed critical.',
    type: 'debuff',
    maxStacks: 1,
    effects: [{ kind: 'mark' }],
  },
  {
    id: 'hardened',
    name: 'Hardened',
    short: 'HARD',
    description: '+60% defense.',
    type: 'buff',
    maxStacks: 1,
    effects: [{ kind: 'statMult', stat: 'def', value: 1.6 }],
  },
];
