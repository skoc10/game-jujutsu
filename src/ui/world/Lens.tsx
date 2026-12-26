import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { HalfFloatType, PMREMGenerator, Vector2, WebGLRenderTarget, type Texture, type WebGLRenderer } from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { setReflections } from '../three/model/material';

/** Gives polished steel, wet eyes and ice something to reflect. Must come before any character in the scene. */
export function Reflections() {
  const { gl } = useThree();
  let room = rooms.get(gl);
  if (!room) {
    const pmrem = new PMREMGenerator(gl);
    room = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    rooms.set(gl, room);
  }
  setReflections(room);
  return null;
}

/** One reflected room per canvas, gone when its canvas is. */
const rooms = new WeakMap<WebGLRenderer, Texture>();

/** Composes the final picture: antialiasing in a deep target, and light that spills over from whatever burns brightly. */
export function Lens({ quality, onSlow }: { quality: number; onSlow: () => void }) {
  const { gl, scene, camera, size, viewport } = useThree();
  const parts = useMemo(() => {
    const target = new WebGLRenderTarget(4, 4, { type: HalfFloatType, samples: [4, 2, 0][quality]! });
    const composer = new EffectComposer(gl, target);
    const bloom = new UnrealBloomPass(new Vector2(4, 4), 0.36, 0.5, 0.9);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    return { composer, bloom };
  }, [gl, scene, camera, quality]);
  useEffect(
    () => () => {
      parts.composer.passes.forEach((p) => p.dispose());
      parts.composer.dispose();
    },
    [parts],
  );
  useEffect(() => {
    parts.composer.setPixelRatio(viewport.dpr);
    parts.composer.setSize(size.width, size.height);
  }, [parts, size, viewport.dpr]);

  const pace = useRef({ sum: 0, count: 0, rest: 4 });
  useFrame((_, dt) => {
    parts.composer.render(dt);
    // a hidden or stalled page says nothing about the machine
    const p = pace.current;
    if (document.hidden || !document.hasFocus() || dt > 0.12) return void Object.assign(p, { sum: 0, count: 0 });
    p.rest -= dt;
    if (p.rest > 0) return;
    p.sum += dt;
    if (++p.count < 150) return;
    if (p.sum / p.count > 1 / 48 && quality < 2) {
      p.rest = 5;
      onSlow();
    }
    Object.assign(p, { sum: 0, count: 0 });
  }, 1);
  return null;
}
