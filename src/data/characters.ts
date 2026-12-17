import type { UnitDef } from '../engine/types';

export const characters: UnitDef[] = [
  {
    id: 'ren',
    name: 'Ren Akiyama',
    title: 'Iron Fist of the Third Seal',
    role: 'striker',
    stats: { maxHp: 1300, atk: 150, def: 80, spd: 125, critRate: 0.15, critDmg: 1.5, domainPower: 60 },
    maxEssence: 100,
    startEssence: 10,
    skills: ['ren_jab_rush', 'ren_rending_hook', 'ren_skybreaker'],
    // Wider Breakpoint windows than anyone else.
    passives: [{ kind: 'qteWindowBonus', value: 0.4 }],
    accent: '#ff5d73',
    portrait: 'ren',
  },
  {
    id: 'victor',
    name: 'Victor Hale',
    title: 'The Measured Blade',
    role: 'striker',
    stats: { maxHp: 1450, atk: 165, def: 95, spd: 105, critRate: 0.2, critDmg: 1.9, domainPower: 65 },
    maxEssence: 100,
    startEssence: 20,
    skills: ['victor_measured_cut', 'victor_fault_line', 'victor_severance'],
    accent: '#e8c15a',
    portrait: 'victor',
  },
  {
    id: 'mira',
    name: 'Mira Solen',
    title: 'Keeper of the Bound Spirit',
    role: 'support',
    stats: { maxHp: 1150, atk: 115, def: 75, spd: 112, critRate: 0.1, critDmg: 1.5, domainPower: 75 },
    maxEssence: 100,
    startEssence: 25,
    skills: ['mira_spirit_dart', 'mira_mending_thread', 'mira_reverse_flow', 'mira_nyx_lash'],
    accent: '#4fd1c5',
    portrait: 'mira',
  },
];
