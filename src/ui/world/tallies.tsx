import { useFrame } from '@react-three/fiber';
import { CanvasTexture, Group, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';

/** The numbers that jump off whatever was struck: a small pool of drawn labels, so a flurry of blows costs nothing. */

const COUNT = 20;
const [W, H] = [256, 96];

interface Label {
  sprite: Sprite;
  ctx: CanvasRenderingContext2D;
  texture: CanvasTexture;
  t: number;
  life: number;
  x: number;
  y: number;
  z: number;
  drift: number;
  size: number;
}

const labels: Label[] = [];
let next = 0;
let stage: Group | null = null;

export function tally(x: number, y: number, z: number, text: string, crit: boolean, color = crit ? '#ffc94d' : '#eceff6'): void {
  const l = labels[next];
  if (!l) return;
  next = (next + 1) % labels.length;
  const { ctx } = l;
  ctx.clearRect(0, 0, W, H);
  ctx.font = `900 ${crit ? 76 : 60}px "Avenir Next Condensed", "Arial Narrow", Impact, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 12;
  ctx.strokeStyle = crit ? 'rgba(70, 18, 0, .95)' : 'rgba(8, 8, 16, .92)';
  ctx.strokeText(text, W / 2, H / 2);
  ctx.fillStyle = color;
  ctx.fillText(text, W / 2, H / 2);
  l.texture.needsUpdate = true;
  Object.assign(l, { t: 0, life: crit ? 1.05 : 0.8, x, y, z, drift: (Math.random() - 0.5) * 1.1, size: crit ? 0.92 : 0.62 });
  l.sprite.visible = true;
}

/** Made once and kept, since `tally` writes to the same labels. */
function onStage(): Group {
  if (stage) return stage;
  stage = new Group();
  for (let i = 0; i < COUNT; i++) {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [W, H];
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    sprite.visible = false;
    sprite.renderOrder = 20;
    stage.add(sprite);
    labels.push({ sprite, ctx: canvas.getContext('2d')!, texture, t: 0, life: 1, x: 0, y: 0, z: 0, drift: 0, size: 1 });
  }
  return stage;
}

export function Tallies() {
  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    for (const l of labels) {
      if (!l.sprite.visible) continue;
      l.t += dt;
      const k = l.t / l.life;
      if (k >= 1) {
        l.sprite.visible = false;
        continue;
      }
      // springs up past its size, then drifts away
      const pop = k < 0.12 ? k / 0.12 : 1 + 0.35 * Math.exp(-(k - 0.12) * 16);
      l.sprite.position.set(l.x + l.drift * k, l.y + 0.9 * (1 - (1 - k) ** 2), l.z);
      const gap = Math.max(2.4, camera.position.distanceTo(l.sprite.position));
      const s = l.size * pop * (0.2 + gap * 0.08);
      l.sprite.scale.set(s * (W / H), s, 1);
      l.sprite.material.opacity = Math.min(1, (1 - k) * 2.6);
    }
  });
  return <primitive object={onStage()} />;
}
