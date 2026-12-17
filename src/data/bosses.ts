/** The great blights that end each hunt. All original creatures. */
export type BossKind = 'pyre' | 'vesper' | 'malgrim';

export const bosses: Record<BossKind, { name: string; title: string; accent: string }> = {
  pyre: { name: 'Pyre', title: 'Közlenen Lanet', accent: '#ff8a3d' },
  vesper: { name: 'Vesper', title: 'Biçimsiz', accent: '#b58cff' },
  malgrim: { name: 'Malgrim', title: 'Taçsız Hükümdar · En Güçlü Lanet', accent: '#ff2d55' },
};
