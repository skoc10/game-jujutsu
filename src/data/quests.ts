
import type { BossKind } from './bosses';
import type { RealmId } from './realms';

export interface QuestItem {
  id: string;
  x: number;
  z: number;
  /** Height above the ground, for items on top of a peak. */
  y?: number;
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
  /** Which face of the valley this hunt takes place in. */
  realm: RealmId;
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
    realm: 'valley',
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
    realm: 'valley',
  },
  {
    id: 'frozen',
    title: 'Donmuş Çoban',
    brief: 'İki büyük lanet düşünce vadi bir gecede dondu: Buz Diyarı. Hoca Thorne bunun bir ceza değil, bir çağrı olduğunu söylüyor. Buz mühürlerini etkinleştir ve sürüsünü arayan Hrimm\'i bul.',
    objective: {
      verb: 'activate',
      noun: 'Buz Mührü',
      plural: 'Buz Mühürlerini',
      items: [
        { id: 'ice-1', x: 108, z: 88 },
        { id: 'ice-2', x: 66, z: 104 },
        // on top of the glacier: the only way to it is up the ice ramp
        { id: 'ice-3', x: 110, z: -20, y: 10 },
      ],
    },
    site: { name: 'Buzul Çukuru', x: 120, z: 25, radius: 4 },
    enemy: 'hrimm',
    realm: 'ice',
  },
  {
    id: 'drowned',
    title: 'Boğulan',
    brief: 'Buz çözüldü ama su çekilmedi: Batık Sazlık. Morrow, mühür yapılırken suya bırakılan ilk avcıların öfkesi. Sazlıktaki su taşlarını uyandır ve onu yüzeye çağır.',
    objective: {
      verb: 'activate',
      noun: 'Su Taşı',
      plural: 'Su Taşlarını',
      items: [
        { id: 'water-1', x: -98, z: -90 },
        { id: 'water-2', x: -76, z: -39 },
        { id: 'water-3', x: -48, z: -14 },
      ],
    },
    site: { name: 'Batık Sazlık', x: -120, z: -9, radius: 4 },
    enemy: 'morrow',
    realm: 'marsh',
  },
  {
    id: 'shepherd',
    title: 'Ruhların Çobanı',
    brief: 'Perde inceldi; ruhların dünyası vadinin üstüne bindi. Aurel, avcıların çağırıp geri göndermediği her ruhun bekçisi. Ruh fenerlerini yak ve kapısında hesap ver.',
    objective: {
      verb: 'activate',
      noun: 'Ruh Feneri',
      plural: 'Ruh Fenerlerini',
      items: [
        { id: 'lantern-1', x: 40, z: 123 },
        { id: 'lantern-2', x: 64, z: -79 },
        { id: 'lantern-3', x: -110, z: 58 },
      ],
    },
    site: { name: 'Ruh Kapısı', x: 20, z: -88, radius: 4 },
    enemy: 'aurel',
    realm: 'spirit',
  },
  {
    id: 'crownless',
    title: 'Taçsız Hükümdar',
    brief: 'Mühür kırıldı ve vadi Lanet Boyutuna düştü. Malgrim bir zamanlar okulun ilk hocasıydı; kapıyı tutmak için yadigârları yuttu ve kapının kendisi oldu. Çivileri çak, onu tahtında karşıla ve nöbetini devral.',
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
    realm: 'curse',
  },
  {
    id: 'mirror',
    title: 'Aynadaki',
    brief: 'Malgrim düştü ve nöbet sana geçti. Ama tahtın arkasında bir ayna vardı. İllüzyon Evreni: burada yer hafif, zıplayışın uzun. Ayna kırıklarını topla ve bütün bunları kimin düşlediğini gör.',
    objective: {
      verb: 'collect',
      noun: 'Ayna Kırığı',
      plural: 'Ayna Kırıklarını',
      items: [
        { id: 'shard-1', x: 72, z: 55 },
        { id: 'shard-2', x: -76, z: -39 },
        { id: 'shard-3', x: 40, z: 123 },
      ],
    },
    site: { name: 'Ayna Gölü', x: 30, z: 64, radius: 4 },
    enemy: 'eidolon',
    realm: 'illusion',
  },
];
