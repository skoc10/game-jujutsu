import { BipedMotion, BirdMotion, FishMotion, FrogMotion, QuadMotion, SnakeMotion, type BipedShape, type BodyIn } from '../model/motion';
import { Rig, type CharModel } from '../model/rig';
import type { SurfaceStyle } from '../model/material';
import { buildBrute, buildBulwark, buildEmber, buildFrost, buildGolem, buildImp, buildLank, buildMaw, buildSpitter, buildStalker } from './blights';
import { buildAurel, buildHrimm, buildMorrow, buildPyre, buildVesper } from './bosses';
import { buildHuman, HOLLOW, PEOPLE } from './human';
import { buildBear, buildElephant, buildFrog, buildHawk, buildKoi, buildRoc, buildSerpent, buildStag, buildWolf, type BeastModel } from './spirits';

export type ActorModel = CharModel & { shape: BipedShape | BeastModel['shape'] };

/** Every character in the game by name. Models are sculpted once, on first use, and shared by all their copies. */
const cache = new Map<string, ActorModel>();

export function getModel(key: string): ActorModel {
  let m = cache.get(key);
  if (!m) cache.set(key, (m = sculpt(key)));
  return m;
}

const CREATURES: Record<string, () => ActorModel> = {
  imp: buildImp,
  stalker: buildStalker,
  spitter: buildSpitter,
  brute: buildBrute,
  bulwark: buildBulwark,
  ember: buildEmber,
  frost: buildFrost,
  maw: buildMaw,
  lank: buildLank,
  golem: buildGolem,
  pyre: buildPyre,
  vesper: buildVesper,
  hrimm: buildHrimm,
  morrow: buildMorrow,
  aurel: buildAurel,
  stag: buildStag,
  wolf: buildWolf,
  bear: buildBear,
  elephant: buildElephant,
  hawk: buildHawk,
  roc: buildRoc,
  frog: buildFrog,
  koi: buildKoi,
  serpent: buildSerpent,
};

export const ACTOR_KEYS = [...Object.keys(PEOPLE), ...Object.keys(CREATURES), ...Object.keys(HOLLOW)];

function sculpt(key: string): ActorModel {
  const make = CREATURES[key];
  if (make) return make();
  const look = PEOPLE[key] ?? (HOLLOW as Record<string, (typeof PEOPLE)[string]>)[key];
  return buildHuman(look ?? PEOPLE.ren!);
}

export interface Actor {
  rig: Rig;
  shape: ActorModel['shape'];
  step: (i: BodyIn) => void;
}

function motionFor(rig: Rig, shape: ActorModel['shape']): { step: (i: BodyIn) => void } {
  switch (shape.kind) {
    case 'biped':
      return new BipedMotion(rig, shape);
    case 'quad':
      return new QuadMotion(rig, shape);
    case 'bird':
      return new BirdMotion(rig, shape);
    case 'fish':
      return new FishMotion(rig, shape);
    case 'frog':
      return new FrogMotion(rig, shape);
    case 'snake':
      return new SnakeMotion(rig, shape);
  }
}

export function createActor(key: string, style?: SurfaceStyle): Actor {
  const model = getModel(key);
  const rig = new Rig(model, style);
  const motion = motionFor(rig, model.shape);
  // heads a touch larger than life read better from across a yard
  if (key in PEOPLE) {
    rig.scaleBone('head', 1.12);
    rig.bone('head')!.position.y -= 0.024;
  }
  return { rig, shape: model.shape, step: (i) => motion.step(i) };
}
