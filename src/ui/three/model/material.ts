import { AdditiveBlending, Color, DoubleSide, MeshBasicMaterial, MeshStandardMaterial, type IUniform, type Material, type Texture, type WebGLProgramParametersWithUniforms } from 'three';
import type { Slot } from './build';

/** The live dials of one character's surface, shared by all of its materials. */
export interface SurfaceDials {
  /** 0..1, white-hot for a moment after a blow. */
  flash: IUniform<number>;
  /** 0 whole, 1 burnt away. */
  dissolve: IUniform<number>;
  /** The colour the burning edge glows. */
  ember: IUniform<Color>;
  /** Light caught along the outline. */
  rim: IUniform<Color>;
  /** Brightness of the glowing parts. */
  glow: IUniform<number>;
  /** How far living flesh ripples, in metres. */
  wobble: IUniform<number>;
  /** Washes the whole surface with a colour: white leaves it alone. */
  tint: IUniform<Color>;
  time: IUniform<number>;
}

export interface SurfaceStyle {
  rim?: string;
  rimPower?: number;
  ember?: string;
  glow?: number;
  wobble?: number;
  /** Half-there: violet, see-through, bright at the edges. */
  spectral?: boolean;
  tint?: string;
}

let sky: Texture | null = null;
/** Something for polished steel and wet skin to reflect. Set once, before any character is made. */
export function setReflections(texture: Texture | null): void {
  sky = texture;
}

export function makeDials(style: SurfaceStyle): SurfaceDials {
  const rim = new Color(style.spectral ? '#b05cff' : (style.rim ?? '#8fa8ff')).multiplyScalar(style.spectral ? 1.1 : (style.rimPower ?? 0.35) * 0.6);
  return {
    flash: { value: 0 },
    dissolve: { value: 0 },
    ember: { value: new Color(style.ember ?? '#ff7a2a') },
    rim: { value: rim },
    glow: { value: (style.glow ?? 2.2) * 0.72 },
    wobble: { value: style.wobble ?? 0 },
    time: { value: 0 },
    tint: { value: new Color(style.tint ?? '#ffffff') },
  };
}

const NOISE = /* glsl */ `
float mHash(vec3 p){ p = fract(p * vec3(.1031,.1030,.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float mNoise(vec3 p){
  vec3 i = floor(p); vec3 f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(mHash(i),mHash(i+vec3(1,0,0)),f.x),mix(mHash(i+vec3(0,1,0)),mHash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(mHash(i+vec3(0,0,1)),mHash(i+vec3(1,0,1)),f.x),mix(mHash(i+vec3(0,1,1)),mHash(i+vec3(1,1,1)),f.x),f.y),f.z);
}`;

/** Grain per slot: how fine it is, how much it tints, and how deep it feels. */
const GRAIN: Record<Slot, [number, number, number]> = {
  skin: [70, 0.1, 0.0012],
  cloth: [150, 0.22, 0.0016],
  hair: [120, 0.25, 0.001],
  metal: [60, 0.18, 0.0005],
  stone: [16, 0.5, 0.012],
  ice: [7, 0.25, 0.006],
  glow: [6, 0.25, 0],
  veil: [6, 0.4, 0],
};

function weave(slot: Slot, dials: SurfaceDials, spectral: boolean) {
  const [freq, tint, depth] = GRAIN[slot];
  const bright = slot === 'glow' || slot === 'veil';
  return (shader: WebGLProgramParametersWithUniforms) => {
    Object.assign(shader.uniforms, {
      uFlash: dials.flash,
      uDissolve: dials.dissolve,
      uEmber: dials.ember,
      uRim: dials.rim,
      uGlow: dials.glow,
      uWobble: dials.wobble,
      uTime: dials.time,
      uTint: dials.tint,
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBind;\nuniform float uWobble;\nuniform float uTime;\n${NOISE}`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBind = position;
        if (uWobble > 0.) transformed += normalize(normal) * (mNoise(position * 3.2 + vec3(0., uTime * .9, uTime * .4)) - .5) * 2. * uWobble;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBind;
        uniform float uFlash; uniform float uDissolve; uniform vec3 uEmber; uniform vec3 uRim; uniform float uGlow; uniform float uTime; uniform vec3 uTint;
        ${NOISE}
        float gGrain; float gBurn;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        gGrain = mNoise(vBind * ${freq.toFixed(1)}) * .6 + mNoise(vBind * ${(freq * 0.37).toFixed(2)}) * .4;
        gBurn = 0.;
        diffuseColor.rgb *= uTint;
        if (uDissolve > 0.) {
          float n = mNoise(vBind * 5.) * .65 + mNoise(vBind * 17.) * .35;
          float edge = n - uDissolve * 1.25 + .12;
          if (edge < 0.) discard;
          gBurn = smoothstep(.13, .0, edge) * smoothstep(0., .08, uDissolve);
        }
        ${
          bright
            ? `diffuseColor.rgb *= uGlow * (${(1 - tint / 2).toFixed(2)} + ${tint.toFixed(2)} * mNoise(vBind * ${freq.toFixed(1)} + vec3(0., -uTime * 1.5, 0.)));
               diffuseColor.rgb += (vec3(.6) * uFlash + uEmber * gBurn * 1.2);`
            : `diffuseColor.rgb *= ${(1 - tint / 2).toFixed(2)} + ${tint.toFixed(2)} * gGrain;
               ${spectral ? 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.16,.07,.3), .72);' : ''}`
        }`,
      );
    if (bright) return;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          // the grain is felt as well as seen: tilt the normal by its slope on screen
          vec3 sx = dFdx(-vViewPosition); vec3 sy = dFdy(-vViewPosition);
          float hx = dFdx(gGrain) * ${depth.toFixed(5)}; float hy = dFdy(gGrain) * ${depth.toFixed(5)};
          vec3 r1 = cross(sy, normal); vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1);
          float near = clamp(1.6 - length(vViewPosition) * .09, 0., 1.);
          normal = normalize(abs(det) * normal - sign(det) * (hx * r1 + hy * r2) * near);
        }`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          float facing = clamp(dot(normalize(vViewPosition), normal), 0., 1.);
          float edge = pow(1. - facing, 3.);
          totalEmissiveRadiance += uRim * edge ${spectral ? '* 2.2 + uRim * .12' : ''};
          totalEmissiveRadiance += vec3(1., .9, .8) * uFlash * (.1 + edge * 1.3);
          totalEmissiveRadiance += uEmber * gBurn * 1.9;
        }`,
      );
  };
}

const FEEL: Record<Exclude<Slot, 'glow' | 'veil'>, { roughness: number; metalness: number }> = {
  skin: { roughness: 0.52, metalness: 0 },
  cloth: { roughness: 0.88, metalness: 0 },
  hair: { roughness: 0.42, metalness: 0.05 },
  metal: { roughness: 0.28, metalness: 0.88 },
  stone: { roughness: 0.92, metalness: 0 },
  ice: { roughness: 0.08, metalness: 0.1 },
};

export function makeMaterial(slot: Slot, dials: SurfaceDials, spectral = false): Material {
  let m: MeshBasicMaterial | MeshStandardMaterial;
  if (slot === 'glow') m = new MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  else if (slot === 'veil') m = new MeshBasicMaterial({ vertexColors: true, toneMapped: false, transparent: true, opacity: 0.55, depthWrite: false, blending: AdditiveBlending, side: DoubleSide });
  else {
    m = new MeshStandardMaterial({ vertexColors: true, ...FEEL[slot], envMap: sky, envMapIntensity: slot === 'metal' || slot === 'ice' ? 0.6 : 0.3 });
    if (slot === 'ice') Object.assign(m, { transparent: true, opacity: 0.86 });
    if (spectral) Object.assign(m, { transparent: true, opacity: 0.8 });
  }
  m.onBeforeCompile = weave(slot, dials, spectral);
  // materials with the same recipe share one compiled program
  m.customProgramCacheKey = () => `char-${slot}-${spectral}`;
  return m;
}
