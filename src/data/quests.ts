
import type { BossKind } from './bosses';

export interface QuestItem {
  id: string;
  x: number;
  z: number;
}

export interface QuestStage {
  id: string;
  title: string;
  /** Shown when the stage begins. */
  brief: string;
  objective: {
    /** 'collect': picked up by walking into it. 'activate': stand next to it and press E. */
    verb: 'collect' | 'activate';
    noun: string;
    plural: string;
    items: QuestItem[];
  };
  /** Where the battle waits once the objective is done. */
  site: { name: string; x: number; z: number; radius: number };
  enemy: BossKind;
}

/** Stages are played in order: finish the objective, walk to the site, win the battle. */
export const quests: QuestStage[] = [
  {
    id: 'embers',
    title: 'Harabelerdeki Közler',
    brief: 'Terk edilmiş köyden bir lanet besleniyor. Onu ortaya çıkarmak için harabelerdeki kırık mührün parçalarını topla.',
    objective: {
      verb: 'collect',
      noun: 'Mühür Parçası',
      plural: 'Mühür Parçalarını',
      items: [
        { id: 'fragment-1', x: -14, z: 32 },
        { id: 'fragment-2', x: 14, z: 12 },
        { id: 'fragment-3', x: -30, z: 6 },
      ],
    },
    site: { name: 'Kavruk Açıklık', x: -48, z: -10, radius: 3.5 },
    enemy: 'pyre',
  },
  {
    id: 'unshaped',
    title: 'Biçimsiz',
    brief: 'Mezarların arasında daha soğuk bir şey kıpırdıyor. Onu yerine çivilemek için muhafız taşlarını uyandır.',
    objective: {
      verb: 'activate',
      noun: 'Muhafız Taşı',
      plural: 'Muhafız Taşlarını',
      items: [
        { id: 'ward-1', x: 36, z: 4 },
        { id: 'ward-2', x: -10, z: -52 },
      ],
    },
    site: { name: 'Oyuk Şapel', x: 48, z: -27, radius: 3.5 },
    enemy: 'vesper',
  },
  {
    id: 'crownless',
    title: 'Taçsız Hükümdar',
    brief: 'İki büyük lanetin ölümü daha eskisini uyandırdı. Uzak köylerdeki mühür çivilerini çak ve onu tahtında karşıla.',
    objective: {
      verb: 'activate',
      noun: 'Mühür Çivisi',
      plural: 'Mühür Çivilerini',
      items: [
        { id: 'nail-1', x: 108, z: 88 },
        { id: 'nail-2', x: -98, z: -90 },
        { id: 'nail-3', x: 66, z: 104 },
      ],
    },
    site: { name: 'Taçsız Taht', x: 112, z: -108, radius: 4 },
    enemy: 'malgrim',
  },
];
