import { create } from 'zustand';
import { playSfx, setMuted, startAmbience, unlockAudio } from '../audio/sfx';
import { getHero, type HeroId } from '../data/heroes';
import { quests } from '../data/quests';
import { loadBindings, rebind, saveBindings, type BindAction, type Bindings } from '../world/bindings';
import { bosses, recruitable, type BossKind } from '../data/bosses';
import { idleLines, jobs, TEACHER, type Job } from '../data/npcs';
import { guardianCount } from '../data/traps';
import { realms } from '../data/realms';
import { edgeCost, getSword, MAX_EDGE, MAX_SOUL, type SwordId } from '../data/swords';
import { getSpirit } from '../data/spirits';
import { relicCount } from '../world/progress';
import { createCombat, FORM_RELICS, isBoss, resetCombat, SCROLL_VALUE, type CombatAction, type CombatEvent, type SpiritMove, MOVES } from '../world/combat';
import { START } from '../world/layout';
import {
  createProgress,
  gainMastery,
  gainXp,
  getSkillInfo,
  learn,
  maxHpAt,
  rankOf,
  recordUse,
  skillLevel,
  TREE_NAMES,
  type Progress,
  type SkillId,
} from '../world/progress';

export type GameMode = 'title' | 'select' | 'explore' | 'complete';
export type Stance = 'fist' | 'blade';

/** The player's pose in the world. Mutated every frame, so it lives outside React state. */
export const player = { x: START.x, z: START.z, y: 0, yaw: START.yaw, pitch: 0 };

/** The open-world fight. Stepped every frame, so it also lives outside React state. */
export const combat = createCombat();

/** Buttons pressed since the last frame, waiting for the simulation. */
export const pendingActions: CombatAction[] = [];

/** Combat events waiting to be drawn and voiced by the 3D scene. */
export const fxQueue: CombatEvent[] = [];

/** Low-frequency readout for the exploration HUD. */
export interface HudInfo {
  distance: number;
  /** Radians; 0 = straight ahead, positive = to the right. */
  bearing: number;
  label: string;
  /** e.g. "E: Muhafız Taşını etkinleştir" */
  prompt: string | null;
  hp: number;
  essence: number;
  /** Blights currently hunting the player. */
  foes: number;
  combo: number;
  /** Seconds of Flow left. */
  flow: number;
  /** Seconds of the open domain left. */
  domain: number;
  /** The great blight or guardian being fought, if any. */
  boss: { name: string; rank: string; hp: number; maxHp: number } | null;
  /** Seconds of the strongest form left, and until it is ready again. */
  form: number;
  formIn: number;
  /** The hunter is slowed by frost. */
  slowed: boolean;
  veil: boolean;
  guarding: boolean;
  orb: string | null;
  mount: number;
  riding: boolean;
  /** The spirit order Q gives, and the state of each order. */
  move: SpiritMove;
  moves: { id: SpiritMove; wait: number; able: boolean }[];
  /** Highest grade among the blights nearby. */
  topRank: string | null;
  /** Seconds left per skill; only skills on cooldown are listed. */
  cooldowns: Partial<Record<CombatAction, number>>;
}

interface GameStore {
  mode: GameMode;
  /** Index into `quests`. */
  stage: number;
  /** Objective items finished in the current stage. */
  done: string[];
  hud: HudInfo;
  /** Short message shown briefly after an event. */
  toast: { seq: number; text: string } | null;
  progress: Progress;
  /** Fists or blade: decides what the mouse buttons do. */
  stance: Stance;
  /** Chests already opened. */
  opened: string[];
  /** Who travels with the player: fellow hunters and great blights talked round. Four at most. */
  team: string[];
  leaveTeam: (id: string) => void;
  /** Tasks taken at the school: the kill count when each was accepted, and whether its reward was collected. */
  jobs: Record<string, { base: number; claimed: boolean }>;
  talkTo: (id: string) => void;
  /** The big map is open. */
  mapOpen: boolean;
  setMap: (open: boolean) => void;
  /** The spirit / orb wheel is open. */
  wheelOpen: boolean;
  setWheel: (open: boolean) => void;
  announce: (text: string) => void;
  bindings: Bindings;
  muted: boolean;
  /** The skill page is open (the game is paused behind it). */
  panelOpen: boolean;
  /** Bumped when the player is hurt, to flash the screen. */
  hurtSeq: number;
  applyCombat: (events: CombatEvent[]) => void;
  learnSkill: (id: SkillId) => void;
  setPanel: (open: boolean) => void;
  swapStance: () => void;
  openChest: (id: string) => void;
  setBinding: (action: BindAction, code: string) => void;
  toggleMute: () => void;
  /** Opens the hunter select screen. */
  chooseHero: () => void;
  begin: (hero: HeroId) => void;
  completeItem: (id: string) => void;
  winBattle: (at?: { x: number; z: number }) => void;
  /** The way into the next realm, open where a great blight fell. Black when it leads somewhere darker. */
  portal: { x: number; z: number; tone: 'blue' | 'purple' | 'black' } | null;
  /** Forging, drawing and honing blades; all paid for in scrolls. */
  buySword: (id: SwordId) => void;
  honeSword: () => void;
  /** The picture is drawn in small square pixels. */
  pixel: boolean;
  togglePixel: () => void;
  enterPortal: () => void;
  setHud: (hud: HudInfo) => void;
}

/** The hunt that takes place in the Ruh Diyarı; from there on the other blades can be forged. */
export const SPIRIT_STAGE = quests.findIndex((q) => q.realm === 'spirit');

/** The player plus four. */
export const TEAM_MAX = 4;

/** A team member or school figure's name, whether hunter, teacher or recruited great blight. */
export function memberName(id: string): string {
  if (id === TEACHER.id) return TEACHER.name;
  if (id in bosses) return bosses[id as BossKind].name;
  return getHero(id as HeroId).name;
}

/** How many of the blights a task asks for have been put down so far. */
export function jobKills(job: Job, kills: Record<string, number>): number {
  return job.kinds.length === 0 ? Object.values(kills).reduce((a, b) => a + b, 0) : job.kinds.reduce((a, k) => a + (kills[k] ?? 0), 0);
}

let toastSeq = 1;
const toast = (text: string) => ({ seq: toastSeq++, text });

const respawn = () => Object.assign(player, { x: START.x, z: START.z, y: 0, yaw: START.yaw, pitch: 0 });

export const useGameStore = create<GameStore>((set, get) => ({
  mode: 'title',
  stage: 0,
  done: [],
  hud: { distance: 0, bearing: 0, label: '', prompt: null, hp: maxHpAt(1), essence: 0, foes: 0, combo: 0, flow: 0, domain: 0, boss: null, form: 0, formIn: 0, slowed: false, veil: false, guarding: false, orb: null, mount: 0, riding: false, move: 'spin', moves: [], topRank: null, cooldowns: {} },
  toast: null,
  progress: createProgress(),
  stance: 'fist',
  opened: [],
  team: [],
  jobs: {},
  mapOpen: false,
  setMap: (mapOpen) => set({ mapOpen }),
  leaveTeam: (id) => {
    set({ team: get().team.filter((t) => t !== id), toast: toast(`${memberName(id)} ekipten ayrıldı.`) });
  },
  wheelOpen: false,
  setWheel: (wheelOpen) => set({ wheelOpen }),
  announce: (text) => set({ toast: toast(text) }),
  bindings: loadBindings(),
  muted: false,
  panelOpen: false,
  hurtSeq: 0,

  chooseHero: () => {
    unlockAudio();
    set({ mode: 'select' });
  },

  begin: (hero) => {
    unlockAudio();
    startAmbience();
    respawn();
    resetCombat(combat, 1, true);
    combat.essence = 0;
    pendingActions.length = 0;
    set({
      mode: 'explore',
      stage: 0,
      done: [],
      opened: [],
      team: [],
      jobs: {},
      mapOpen: false,
      portal: null,
      stance: getHero(hero).startStance,
      progress: createProgress(hero),
      panelOpen: false,
      toast: toast(quests[0]!.brief),
    });
  },

  applyCombat: (events) => {
    if (events.length === 0) return;
    const before = get().progress;
    let progress = before;
    let message: string | null = null;
    let hurt = false;
    let down = false;
    let bossDown = false;
    let beaten: BossKind | null = null;
    let beatenAt: { x: number; z: number } | undefined;

    for (const e of events) {
      if (e.type === 'hit') progress = gainMastery(progress, e.tree, e.mastery);
      else if (e.type === 'swing') {
        const level = skillLevel(progress, e.skill);
        progress = recordUse(progress, e.skill);
        if (skillLevel(progress, e.skill) > level) message = `${getSkillInfo(e.skill).name} ${skillLevel(progress, e.skill)}. seviyeye ulaştı.`;
      } else if (e.type === 'kill') {
        progress = gainXp(progress, e.xp);
        progress = { ...progress, kills: { ...progress.kills, [e.kind]: (progress.kills[e.kind] ?? 0) + 1 } };
        if (isBoss(e.kind)) {
          bossDown = true;
          beaten = e.kind;
          beatenAt = { x: e.x, z: e.z };
        }
      } else if (e.type === 'soul') {
        if (progress.soul < MAX_SOUL) {
          progress = { ...progress, soul: progress.soul + 1 };
          message = `Ruh özü (${progress.soul}/${MAX_SOUL}): bütün vuruşların %${progress.soul} daha güçlü.`;
        }
      } else if (e.type === 'pickup') {
        if (e.kind === 'tonic') {
          progress = { ...progress, tonics: progress.tonics + 1 };
          message = 'İksir buldun.';
        } else if (e.kind === 'relic') {
          progress = { ...progress, relics: progress.relics + 1 };
          const relics = relicCount(progress);
          message =
            relics >= FORM_RELICS
              ? `Lanet Yadigârı ${relics}/${guardianCount}. Hükümdar formu açıldı: en güçlü lanetin gücünü kuşan!`
              : `Lanet Yadigârı ${relics}/${guardianCount}. Tüm hasarın kalıcı olarak arttı.`;
        } else {
          progress = { ...progress, scrolls: progress.scrolls + SCROLL_VALUE[e.kind] };
          message = { scroll: 'Parşömen buldun (+1).', rare: 'Nadir Parşömen buldun (+3)!', epic: 'Kadim Parşömen buldun (+6)!' }[e.kind];
        }
      } else if (e.type === 'heal') progress = { ...progress, tonics: progress.tonics - 1 };
      else if (e.type === 'trapSprung')
        message = e.trap.guardian
          ? `${e.trap.name} uyandı. Toprak çevreni sardı: biriniz düşmeden buradan çıkış yok.`
          : e.trap.spirit
            ? `${e.trap.name} uyandı. Vahşi ruhu yenersen senin olur.`
            : `Yuvanın kapakları açıldı! ${e.trap.name} içinden lanetler çıkıyor.`;
      else if (e.type === 'trapCleared' && e.trap.spirit) continue;
      else if (e.type === 'trapCleared') message = e.trap.guardian ? `${e.trap.name} yenildi. Yadigârını al.` : `${e.trap.name} temizlendi. Geride bir parşömen kaldı.`;
      else if (e.type === 'tamed') {
        if (!progress.tamed.includes(e.spirit)) progress = { ...progress, tamed: [...progress.tamed, e.spirit] };
        message = `${getSpirit(e.spirit).name} evcilleştirildi! ${progress.hero === 'iris' ? 'Ruh Çarkından seçip çağırabilirsin.' : 'Onu yalnızca Çağırıcı çağırabilir.'}`;
      } else if (e.type === 'challenge') message = `Vahşi ${getSpirit(e.spirit).name} karşına çıktı. Yenersen senin olur!`;
      else if (e.type === 'veil') message = e.on ? 'Dokunulmaz Perde açıldı: hiçbir şey sana dokunamaz, ama öz enerjin tükeniyor.' : 'Dokunulmaz Perde kapandı.';
      else if (e.type === 'mount') message = e.on ? 'Gök Kanadı seni sırtına aldı. Kanat gücü bitmeden in.' : 'Gök Kanadı yere süzülüyor.';
      else if (e.type === 'form')
        message = !e.on
          ? 'Formdan çıktın.'
          : e.crowned
            ? 'HÜKÜMDAR FORMU! Vuruşların iki kat güçlü, aldığın hasar yarıya indi. İstediğin kadar kal; aynı tuşla çıkarsın.'
            : 'LANET FORMU! Bir lanet gibi dövüşüyorsun: daha sert vurur, daha az hasar alırsın. Aynı tuşla çıkarsın.';
      else if (e.type === 'chill') message = 'Buz laneti sana dokundu: yavaşladın.';
      else if (e.type === 'summon') message = 'Bir ruh hayvanı çağrına geldi.';
      else if (e.type === 'domain') message = `Alan Açılımı: ${getHero(e.hero).domain.name}. ${getHero(e.hero).domain.text}`;
      else if (e.type === 'bossRise') message = e.kind === 'malgrim' ? 'Malgrim tahtından kalktı. En güçlü lanet karşında!' : 'Büyük lanet uyandı. Yumruklarınla yere ser!';
      else if (e.type === 'slamWarn') message = 'Yere vuracak! Kırmızı halkadan uzaklaş.';
      else if (e.type === 'move') message = `Ruh hareketi: ${MOVES[e.move].name}. ${MOVES[e.move].text}`;
      else if (e.type === 'denied') message = e.skill === 'command' || e.skill === 'nextMove' ? e.reason : `${e.skill === 'tonic' ? 'İksir' : e.skill === 'form' ? 'Hükümdar formu' : e.skill === 'signature' ? getHero(progress.hero).signature.name : getSkillInfo(e.skill).name}: ${e.reason}`;
      else if (e.type === 'hurt') hurt = true;
      else if (e.type === 'down') down = true;
    }

    for (const tree of ['fist', 'blade', 'power'] as const) {
      const rank = rankOf(progress.mastery[tree]);
      if (rank > rankOf(before.mastery[tree])) message = `${TREE_NAMES[tree]} ustalığı ${rank}. rütbeye ulaştı. Yeni yetenekler açılabilir.`;
    }
    if (progress.level > before.level) {
      combat.hp = maxHpAt(progress.level);
      message = `Seviye ${progress.level}! Daha sert vuruyor, daha çok dayanıyorsun. Lanetler de öyle.`;
      playSfx('levelUp');
    }
    // A beaten great blight can be talked round, if there is still room in the team.
    const teamBefore = get().team;
    let team = teamBefore;
    if (beaten && !down && recruitable(beaten) && !team.includes(beaten) && team.length < TEAM_MAX) {
      team = [...team, beaten];
      message = `${bosses[beaten].name} diz çöktü ve seninle gelmeyi kabul etti. Ekip: ${team.length}/${TEAM_MAX}.`;
    }
    if (down) {
      respawn();
      resetCombat(combat, progress.level);
      message = 'Lanetler seni alt etti. Köyün girişinde uyanıyorsun.';
    }

    set((s) => ({
      progress,
      team,
      hurtSeq: hurt ? s.hurtSeq + 1 : s.hurtSeq,
      toast: message ? toast(message) : s.toast,
    }));
    if (bossDown && !down) {
      get().winBattle(beatenAt);
      // the new hunt's briefing must not swallow the news that a great blight joined
      const now = get().toast;
      if (team !== teamBefore && now) set({ toast: toast(`${message} ${now.text}`) });
    }
  },

  learnSkill: (id) => {
    const next = learn(get().progress, id);
    if (next === get().progress) return;
    playSfx('learn');
    set({ progress: next, toast: toast(`${getSkillInfo(id).name} öğrenildi.`) });
  },

  setPanel: (open) => set({ panelOpen: open }),

  swapStance: () => {
    const stance = get().stance === 'fist' ? 'blade' : 'fist';
    playSfx(stance === 'blade' ? 'slash' : 'swing');
    set({ stance });
  },

  openChest: (id) => {
    const { opened, progress } = get();
    if (opened.includes(id)) return;
    playSfx('chest');
    // Chests hold better scrolls the further they are from the start.
    const far = id.startsWith('chest-tower') || id === 'chest-east' || id === 'chest-west' || id === 'chest-north';
    const gain = far ? SCROLL_VALUE.epic : SCROLL_VALUE.rare;
    set({
      opened: [...opened, id],
      progress: { ...progress, scrolls: progress.scrolls + gain, tonics: progress.tonics + 1, cursed: true },
      toast: toast(`Sandıktan ${far ? 'bir Kadim Parşömen (+6)' : 'bir Nadir Parşömen (+3)'} ve bir iksir çıktı.${progress.cursed ? '' : ' Sandığın mührü sana bulaştı: artık Lanet Formuna girebilirsin.'}`),
    });
  },

  talkTo: (id) => {
    const { jobs: taken, team, progress } = get();
    const name = memberName(id);
    playSfx('pickup');
    const job = jobs.find((j) => j.giver === id && !taken[j.id]?.claimed);
    if (job) {
      const entry = taken[job.id];
      if (!entry) {
        // offered and taken on the spot; the count starts from here
        return set({ jobs: { ...taken, [job.id]: { base: jobKills(job, progress.kills), claimed: false } }, toast: toast(`${name}: "${job.ask}" — Görev alındı: ${job.count} lanet.`) });
      }
      const count = jobKills(job, progress.kills) - entry.base;
      if (count < job.count) return set({ toast: toast(`${name}: "Daha bitmedi." (${count}/${job.count})`) });
      const r = job.reward;
      set({
        jobs: { ...taken, [job.id]: { ...entry, claimed: true } },
        progress: { ...progress, relics: progress.relics + (r.relics ?? 0), scrolls: progress.scrolls + (r.scrolls ?? 0), tonics: progress.tonics + (r.tonics ?? 0) },
        toast: toast(`${name}: "${job.thanks}" — Ödül: ${[r.relics && `${r.relics} Lanet Yadigârı`, r.scrolls && `${r.scrolls} parşömen`, r.tonics && `${r.tonics} iksir`].filter(Boolean).join(', ')}.`),
      });
      return playSfx('levelUp');
    }
    // Nothing left to ask: the teacher grumbles, a hunter joins or leaves the team.
    if (id === TEACHER.id) return set({ toast: toast(`${name}: "${idleLines.teacher}"`) });
    if (team.includes(id)) return get().leaveTeam(id);
    if (team.length >= TEAM_MAX) return set({ toast: toast(`Ekip dolu (${TEAM_MAX}/${TEAM_MAX}). Yetenek sayfasındaki Ekip sekmesinden birini çıkar.`) });
    set({ team: [...team, id], toast: toast(`${name}: "${idleLines[id] ?? ''}" — Ekibe katıldı (${team.length + 1}/${TEAM_MAX}).`) });
  },

  setBinding: (action, code) => {
    const bindings = rebind(get().bindings, action, code);
    saveBindings(bindings);
    set({ bindings });
  },

  toggleMute: () => {
    const muted = !get().muted;
    setMuted(muted);
    set({ muted, toast: toast(muted ? 'Ses kapatıldı.' : 'Ses açıldı.') });
  },

  completeItem: (id) => {
    const { stage, done } = get();
    const quest = quests[stage];
    if (!quest || done.includes(id)) return;
    const next = [...done, id];
    const finished = next.length === quest.objective.items.length;
    const { verb, noun } = quest.objective;
    playSfx('pickup');
    set({
      done: next,
      toast: toast(
        finished
          ? `${quest.site.name} ortaya çıktı. Orada bir şey bekliyor.`
          : `${noun} ${verb === 'collect' ? 'toplandı' : 'etkinleşti'} (${next.length}/${quest.objective.items.length})`,
      ),
    });
  },

  portal: null,
  pixel: false,
  togglePixel: () => set({ pixel: !get().pixel, toast: toast(get().pixel ? 'Piksel görünümü kapalı.' : 'Piksel görünümü açık.') }),

  buySword: (id) => {
    const { progress, stage } = get();
    const sword = getSword(id);
    if (progress.swords.includes(id)) {
      playSfx('pickup');
      return set({ progress: { ...progress, sword: id }, toast: toast(`${sword.name} elinde.`) });
    }
    if (stage < SPIRIT_STAGE) return set({ toast: toast('Bu kılıç yalnızca Ruh Diyarı’nda dövülür. Önce oraya var.') });
    if (progress.scrolls < sword.cost) return set({ toast: toast(`${sword.name} için ${sword.cost} parşömen gerek.`) });
    playSfx('levelUp');
    set({ progress: { ...progress, scrolls: progress.scrolls - sword.cost, swords: [...progress.swords, id], sword: id }, toast: toast(`${sword.name} dövüldü ve eline alındı. ${sword.text}`) });
  },

  honeSword: () => {
    const { progress } = get();
    const cost = edgeCost(progress.edge);
    if (progress.edge >= MAX_EDGE) return set({ toast: toast('Kılıcın daha fazla bilenemez.') });
    if (progress.scrolls < cost) return set({ toast: toast(`Bilemek için ${cost} parşömen gerek.`) });
    playSfx('learn');
    set({ progress: { ...progress, scrolls: progress.scrolls - cost, edge: progress.edge + 1 }, toast: toast(`Kılıç bilendi (${progress.edge + 1}/${MAX_EDGE}): her kesik %10 daha sert.`) });
  },

  winBattle: (at) => {
    const nextStage = get().stage + 1;
    const next = quests[nextStage];
    if (!next) return set({ mode: 'complete', panelOpen: false });
    const moved = next.realm !== quests[nextStage - 1]!.realm;
    // Another realm is not walked to: a portal opens where the great blight fell, and the hunter steps through.
    if (moved && at) {
      const tone = next.realm === 'spirit' ? 'purple' : next.realm === 'curse' || next.realm === 'illusion' ? 'black' : 'blue';
      playSfx('domain');
      return set({ portal: { x: at.x, z: at.z, tone }, toast: toast(`${{ blue: 'Mavi', purple: 'Mor', black: 'Siyah' }[tone]} bir portal açıldı: ${realms[next.realm].name}. İçine gir.`) });
    }
    set({ stage: nextStage, done: [], toast: toast(`Bölüm ${nextStage + 1}: ${next.title}. ${next.brief}`) });
  },

  enterPortal: () => {
    if (!get().portal) return;
    const nextStage = get().stage + 1;
    const next = quests[nextStage]!;
    respawn();
    resetCombat(combat, get().progress.level);
    playSfx('levelUp');
    set((s) => ({ portal: null, stage: nextStage, done: [], hurtSeq: s.hurtSeq, toast: toast(`${realms[next.realm].name}. Bölüm ${nextStage + 1}: ${next.title}. ${next.brief}`) }));
  },

  setHud: (hud) => set({ hud }),
}));
