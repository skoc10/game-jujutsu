import type { UnitDef } from '../engine/types';

export const enemies: UnitDef[] = [
  {
    id: 'pyre',
    name: 'Pyre',
    title: 'The Smoldering Blight',
    role: 'blight',
    stats: { maxHp: 5200, atk: 185, def: 70, spd: 112, critRate: 0.05, critDmg: 1.5, domainPower: 55 },
    maxEssence: 100,
    skills: ['pyre_cinder_claw', 'pyre_magma_burst', 'pyre_ashfall'],
    accent: '#ff8a3d',
    portrait: 'pyre',
  },
  {
    id: 'vesper',
    name: 'Vesper',
    title: 'The Unshaped',
    role: 'blight',
    stats: { maxHp: 4600, atk: 175, def: 90, spd: 108, critRate: 0.1, critDmg: 1.5, domainPower: 70 },
    maxEssence: 100,
    skills: ['vesper_grasping_touch', 'vesper_soul_rend', 'vesper_reshape'],
    accent: '#b58cff',
    portrait: 'vesper',
  },
];
