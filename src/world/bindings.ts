/** Keyboard layout. Mouse buttons are fixed: left = attack, right = heavy attack. */

export type BindAction =
  | 'forward'
  | 'back'
  | 'left'
  | 'right'
  | 'sprint'
  | 'swap'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'skill4'
  | 'skill5'
  | 'flow'
  | 'domain'
  | 'signature'
  | 'form'
  | 'jump'
  | 'guard'
  | 'wheel'
  | 'map'
  | 'command'
  | 'pixel'
  | 'nextMove'
  | 'veil'
  | 'tonic'
  | 'interact'
  | 'panel'
  | 'mute';

export type Bindings = Record<BindAction, string>;

export const DEFAULT_BINDINGS: Bindings = {
  forward: 'KeyW',
  back: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  sprint: 'ShiftLeft',
  swap: 'Tab',
  skill1: 'Digit1',
  skill2: 'Digit2',
  skill3: 'Digit3',
  skill4: 'Digit4',
  skill5: 'Digit5',
  flow: 'KeyV',
  domain: 'KeyG',
  signature: 'KeyC',
  form: 'KeyX',
  jump: 'Space',
  guard: 'KeyF',
  wheel: 'KeyR',
  map: 'KeyB',
  command: 'KeyQ',
  pixel: 'KeyP',
  nextMove: 'KeyY',
  veil: 'KeyZ',
  tonic: 'KeyH',
  interact: 'KeyE',
  panel: 'KeyT',
  mute: 'KeyM',
};

export const BIND_LABELS: Record<BindAction, string> = {
  forward: 'İleri',
  back: 'Geri',
  left: 'Sola',
  right: 'Sağa',
  sprint: 'Koş',
  swap: 'Yumruk / kılıç değiştir',
  skill1: 'Yetenek 1 (Şok Yumruğu / Hamle)',
  skill2: 'Yetenek 2 (Yumruk Yağmuru / Çelik Fırtına)',
  skill3: 'Yetenek 3 (Çekim)',
  skill4: 'Yetenek 4 (Patlama Tohumu)',
  skill5: 'Yetenek 5 (Çöküş)',
  flow: 'Akış',
  domain: 'Alan Açılımı',
  signature: 'İmza tekniği',
  form: 'Lanet / Hükümdar formu',
  jump: 'Zıpla',
  guard: 'Koru (basılı tut)',
  wheel: 'Ruh / Top çarkı',
  map: 'Büyük harita',
  command: 'Ruha seçili hareketi yaptır',
  pixel: 'Piksel görünümü aç/kapat',
  nextMove: 'Ruh hareketini değiştir',
  veil: 'Dokunulmaz Perde',
  tonic: 'İksir iç',
  interact: 'Etkileşim',
  panel: 'Yetenek sayfası',
  mute: 'Sesi aç / kapat',
};

/** A short, readable name for a KeyboardEvent.code. */
export function keyLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  if (code.startsWith('Shift')) return 'Shift';
  if (code.startsWith('Control')) return 'Ctrl';
  if (code.startsWith('Alt')) return 'Alt';
  if (code.startsWith('Arrow')) return { Up: '↑', Down: '↓', Left: '←', Right: '→' }[code.slice(5)] ?? code;
  return { Space: 'Boşluk', Tab: 'Tab', Enter: 'Enter', Backquote: '`' }[code] ?? code;
}

/** Keys that cannot be assigned: Escape releases the mouse. */
export const RESERVED = ['Escape'];

/**
 * Assigns `code` to `action`. If another action already used that key, the two swap,
 * so no action is ever left without a key.
 */
export function rebind(bindings: Bindings, action: BindAction, code: string): Bindings {
  if (RESERVED.includes(code) || bindings[action] === code) return bindings;
  const next = { ...bindings };
  const clash = (Object.keys(bindings) as BindAction[]).find((other) => bindings[other] === code);
  if (clash) next[clash] = bindings[action];
  next[action] = code;
  return next;
}

export function actionFor(bindings: Bindings, code: string): BindAction | undefined {
  // Either Shift key sprints when sprint is on a Shift.
  const normal = code === 'ShiftRight' ? 'ShiftLeft' : code;
  return (Object.keys(bindings) as BindAction[]).find((action) => bindings[action] === normal);
}

const STORAGE_KEY = 'seal-hunters-keys-v7';

export function loadBindings(): Bindings {
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(STORAGE_KEY) ?? '{}') as Partial<Bindings>;
    const merged = { ...DEFAULT_BINDINGS };
    for (const action of Object.keys(DEFAULT_BINDINGS) as BindAction[]) {
      if (typeof saved[action] === 'string') merged[action] = saved[action];
    }
    return merged;
  } catch {
    return { ...DEFAULT_BINDINGS };
  }
}

export function saveBindings(bindings: Bindings): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(bindings));
  } catch {
    // storage unavailable: the layout simply lasts for this session
  }
}
