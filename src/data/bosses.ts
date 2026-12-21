/** The great blights that end each hunt. All original creatures. */
export type BossKind = 'pyre' | 'vesper' | 'hrimm' | 'morrow' | 'aurel' | 'malgrim' | 'eidolon';

export const bosses: Record<BossKind, { name: string; title: string; accent: string }> = {
  pyre: { name: 'Pyre', title: 'Közlenen Lanet', accent: '#ff8a3d' },
  vesper: { name: 'Vesper', title: 'Biçimsiz', accent: '#b58cff' },
  hrimm: { name: 'Hrimm', title: 'Donmuş Çoban', accent: '#9fe8ff' },
  morrow: { name: 'Morrow', title: 'Boğulan', accent: '#4dd6a8' },
  aurel: { name: 'Aurel', title: 'Ruhların Çobanı', accent: '#ffe08a' },
  eidolon: { name: 'Eidolon', title: 'Aynadaki · İllüzyonların Efendisi', accent: '#3dfff0' },
  malgrim: { name: 'Malgrim', title: 'Taçsız Hükümdar · En Güçlü Lanet', accent: '#ff2d55' },
};

/** Every great blight but the last can be talked round once beaten, and walks with the hunter after that. */
export const recruitable = (kind: BossKind): boolean => kind !== 'malgrim' && kind !== 'eidolon';
