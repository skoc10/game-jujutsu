/** The places the hunt passes through. The land is the same valley; what lies over it changes. */
export type RealmId = 'valley' | 'ice' | 'marsh' | 'spirit' | 'curse' | 'illusion';

export interface Realm {
  id: RealmId;
  name: string;
  text: string;
  /** Sky at midnight and at noon. */
  night: string;
  day: string;
  /** A glow laid over the ground and the trees: frost, rot, spirit light. */
  glow: string;
  /** How strong that glow is; 0 leaves the valley as it is. */
  tint: number;
  /** How far one can see. */
  fog: number;
  snow: boolean;
  /** Colour of the motes drifting in the air. */
  motes: string;
}

export const realms: Record<RealmId, Realm> = {
  valley: { id: 'valley', name: 'Sessiz Vadi', text: 'Okulun gölgesindeki terk edilmiş vadi.', night: '#0c1420', day: '#7fb4e6', glow: '#000000', tint: 0, fog: 110, snow: false, motes: '#c8f0b0' },
  ice: { id: 'ice', name: 'Buz Diyarı', text: 'Vadi bir gecede dondu. Her şeyin üstünde buz, her nefeste kar.', night: '#101c2e', day: '#cfe6f7', glow: '#a9cfe6', tint: 0.55, fog: 80, snow: true, motes: '#ffffff' },
  marsh: { id: 'marsh', name: 'Batık Sazlık', text: 'Buz çözüldü ve geri çekilmedi. Toprak su tutuyor, hava ağır.', night: '#08171a', day: '#7fa99a', glow: '#123a2a', tint: 0.5, fog: 60, snow: false, motes: '#9dffd0' },
  spirit: { id: 'spirit', name: 'Ruh Boyutu', text: 'Perde inceldi. Ruhların dünyası vadinin üstüne bindi.', night: '#1a1033', day: '#b9a2f0', glow: '#7a5ad0', tint: 0.4, fog: 95, snow: false, motes: '#ffe9a8' },
  illusion: { id: 'illusion', name: 'İllüzyon Evreni', text: 'Lanet Boyutunun ardındaki ayna. Burada yer hafif, gök ters, gördüğün her şey bir yansıma.', night: '#04141a', day: '#bff4ee', glow: '#1fb8b0', tint: 0.5, fog: 85, snow: false, motes: '#d8fffb' },
  curse: { id: 'curse', name: 'Lanet Boyutu', text: 'Mühür kırıldı. Burası artık lanetlerin toprağı.', night: '#1a0508', day: '#6a1a22', glow: '#5a0d14', tint: 0.55, fog: 70, snow: false, motes: '#ff5a6a' },
};
