import { CanvasTexture, DoubleSide, MeshLambertMaterial, MeshStandardMaterial, SRGBColorSpace, type WebGLProgramParametersWithUniforms } from 'three';
import { hash } from '../../../world/layout';
import { land } from './mood';

type Shader = WebGLProgramParametersWithUniforms;

const SHARED = /* glsl */ `
uniform sampler2DArray uColorMap; uniform sampler2DArray uRelief;
uniform float uSnow; uniform float uMoss; uniform float uWet; uniform vec3 uWash; uniform float uNight; uniform float uTime;
vec3 paintOf(vec4 t){ return t.rgb * t.rgb * 2.; }
// broad noise; 'far' is how blurred it may be, so distant ground costs little
vec4 cloudy(vec2 p, float far){ return textureLod(uColorMap, vec3(p, 15.), far); }
`;

/** Tilts the surface by the baked relief, using the slope of the texture position on screen. */
const TILT = /* glsl */ `
vec3 tilt(vec3 N, vec3 p, vec2 uv, vec2 r){
  vec3 dp1 = dFdx(p), dp2 = dFdy(p); vec2 d1 = dFdx(uv), d2 = dFdy(uv);
  vec3 a = cross(dp2, N), b = cross(N, dp1);
  vec3 T = a * d1.x + b * d2.x, B = a * d1.y + b * d2.y;
  float m = max(dot(T, T), dot(B, B)); float s = m > 0. ? inversesqrt(m) : 0.;
  return normalize(N * sqrt(max(.04, 1. - dot(r, r))) + (T * r.x + B * r.y) * s);
}`;

/** World position and normal, for snow, moss and damp that follow the land and not the piece. */
const PLACE_VERTEX = /* glsl */ `
#include <worldpos_vertex>
{
  vec4 q = vec4(transformed, 1.); vec3 k = objectNormal;
  #ifdef USE_INSTANCING
    q = instanceMatrix * q; k = mat3(instanceMatrix) * k;
  #endif
  vPlace = (modelMatrix * q).xyz; vUpward = normalize(mat3(modelMatrix) * k).y;
}`;

function weaveBuilt(shader: Shader): void {
  Object.assign(shader.uniforms, land);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec3 surf; varying vec2 vTile; flat varying float vLayer; varying vec2 vExtra; varying vec3 vPlace; varying float vUpward; varying float vLow;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTile = uv; vLayer = surf.x; vExtra = surf.yz; vLow = position.y;')
    .replace('#include <worldpos_vertex>', PLACE_VERTEX);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec2 vTile; flat varying float vLayer; varying vec2 vExtra; varying vec3 vPlace; varying float vUpward; varying float vLow;\n${SHARED}${TILT}\nfloat gRough; vec4 gRelief; float gSnow;`)
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        vec4 t = texture(uColorMap, vec3(vTile, vLayer)); gRelief = texture(uRelief, vec3(vTile, vLayer)); gRough = t.a;
        vec4 big = cloudy(vPlace.xz * .027 + vPlace.y * vec2(.031, .019), clamp(log2(length(vViewPosition) * .03), 0., 5.));
        diffuseColor.rgb *= paintOf(t) * (.72 + .56 * big.x) * uWash;
        // damp creeps up from the ground, and moss sits where water does
        float low = smoothstep(1.5, 0., vLow + (big.y - .5) * 2.2) * step(.01, vExtra.y);
        diffuseColor.rgb *= 1. - low * .42;
        float m = clamp(vExtra.y * uMoss, 0., 1.) * smoothstep(.6, .82, big.y * .75 + (.6 - gRelief.b) * .3 + max(vUpward, 0.) * .2 + low * .24);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.075, .11, .03) * (.5 + t.g * 1.3) * uWash, m * .88);
        gRough = mix(gRough, 1., m);
        gSnow = uSnow * smoothstep(.34, .62, vUpward + (big.x - .5) * .7 + (gRelief.b - .5) * .2);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.37, .44, .53) * (.85 + big.y * .3), gSnow);
        gRough = mix(gRough, .8, gSnow) * (1. - uWet * .35);
      }`,
    )
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(gRough, .04, 1.);')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vLayer > 12.5 && vLayer < 13.5 ? .55 : 0.;')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = tilt(normal, -vViewPosition, vTile, (gRelief.rg * 2. - 1.) * (1. - gSnow * .8));')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vExtra.x * (.55 + .9 * gRelief.b) * mix(.16, .8, uNight);')
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= .55 + .45 * smoothstep(.1, .7, gRelief.b);');
}

/** The one material all still scenery is made of. */
export const built = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
built.onBeforeCompile = weaveBuilt;
built.customProgramCacheKey = () => 'land-built';

// ---------- Leaves ----------

/** Boughs, leaves and ivy, drawn once with a brush: left half a fir bough, right half a spray of broad leaves. */
function paintLeaves(): CanvasTexture {
  const s = 512;
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [s * 2, s];
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, s * 2, s);
  g.lineCap = 'round';
  const line = (x0: number, y0: number, x1: number, y1: number, w: number, c: string) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  };
  const green = (h: number, l: number) => `hsl(${h}, 30%, ${l}%)`;
  // the bough grows upward from the bottom middle; twigs leave it at a slant and carry the needles
  const twig = (x: number, y: number, dx: number, dy: number, len: number, seed: number) => {
    line(x, y, x + dx * len, y + dy * len, 4, '#4a3626');
    const count = Math.floor(len / 3.2);
    for (let i = 0; i < count; i++) {
      const t = i / count;
      for (const side of [-1, 1]) {
        const r = (0.55 + hash(i + seed, side) * 0.5) * 34 * (1 - t * 0.55);
        const a = Math.atan2(dy, dx) + side * (0.75 + hash(i, seed) * 0.4);
        const [px, py] = [x + dx * len * t, y + dy * len * t];
        line(px, py, px + Math.cos(a) * r, py + Math.sin(a) * r, 3.4, green(92 + hash(i, seed + 3) * 34, 42 + hash(i, seed + 5) * 34));
      }
    }
  };
  for (let i = 0; i < 9; i++) {
    const y = s - 20 - i * 50;
    const len = 205 * (1 - i / 10.5);
    for (const side of [-1, 1]) twig(s / 2, y, side * 0.84, -0.54, len * (0.86 + hash(i, side + 7) * 0.28), i * 7 + side);
  }
  twig(s / 2, s - 6, 0, -1, s - 50, 99);
  // broad leaves, back ones darker
  for (let i = 0; i < 120; i++) {
    const a = hash(i, 1) * 6.28;
    const r = Math.sqrt(hash(i, 2)) * 205;
    const [x, y] = [s * 1.5 + Math.cos(a) * r, s / 2 + Math.sin(a) * r];
    const size = 26 + hash(i, 3) * 22;
    g.save();
    g.translate(x, y);
    g.rotate(a + (hash(i, 4) - 0.5) * 1.8);
    const light = 30 + (i / 120) * 34 + hash(i, 6) * 12;
    g.fillStyle = green(76 + hash(i, 5) * 36, light);
    g.beginPath();
    g.moveTo(-size, 0);
    g.quadraticCurveTo(-size * 0.1, -size * 0.72, size, 0);
    g.quadraticCurveTo(-size * 0.1, size * 0.72, -size, 0);
    g.fill();
    line(-size * 0.9, 0, size * 0.8, 0, 1.6, green(80, light * 0.7));
    g.restore();
  }
  // colour bleeds past the edges, so far-off leaves do not get a dark rim
  const image = g.getImageData(0, 0, s * 2, s);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]! < 8) [d[i], d[i + 1], d[i + 2]] = [96, 118, 74];
  g.putImageData(image, 0, 0);
  const t = new CanvasTexture(canvas);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const SWAY = /* glsl */ `
#include <begin_vertex>
{
  vec3 root = vec3(0.);
  #ifdef USE_INSTANCING
    root = instanceMatrix[3].xyz;
  #endif
  float gust = sin(uTime * .9 + root.x * .07 + root.z * .05) * .6 + sin(uTime * 2.1 + root.x * .3) * .25;
  float bend = position.y * position.y * .0016;
  float flutter = sin(uTime * 3.4 + position.x * 2.1 + position.z * 2.7 + root.x) * .035 * length(position.xz);
  transformed += vec3(gust * bend + flutter * .4, flutter * .5, gust * bend * .6);
}`;

function weaveLeaves(shader: Shader): void {
  Object.assign(shader.uniforms, land);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nuniform float uTime; varying vec3 vPlace; varying float vUpward;')
    .replace('#include <begin_vertex>', SWAY)
    .replace('#include <worldpos_vertex>', PLACE_VERTEX);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPlace; varying float vUpward; uniform vec3 uLeaf; uniform float uTurn; uniform float uSnow; uniform float uNight;')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      // leaves right against the eye thin out, so a branch never blinds the hunter
      { float gap = length(vViewPosition), grit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); if (gap < 1.5 && smoothstep(.5, 1.5, gap) < grit) discard; }
      diffuseColor.rgb = mix(diffuseColor.rgb * uLeaf, dot(diffuseColor.rgb, vec3(.35, .55, .1)) * uLeaf * 1.9, uTurn);
      float lying = uSnow * smoothstep(.1, .75, vUpward) * smoothstep(.12, .5, dot(diffuseColor.rgb, vec3(3.)) + .1);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .58, .68), lying * .85);`,
    )
    // a leaf is lit the same from both sides, and lets some light through
    .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * mix(.28, .05, uNight);');
}

export const leaves = new MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: DoubleSide, alphaTest: 0.42, alphaToCoverage: true });
leaves.onBeforeCompile = weaveLeaves;
leaves.customProgramCacheKey = () => 'land-leaves';

/** Painted on first use; needs a page to paint on. */
export function readyLeaves(): void {
  if (!leaves.map) leaves.map = paintLeaves();
}

// ---------- Ground ----------

/** Metres across the painted map of roads, yards and shade. */
export const MAP_SPAN = 320;

function weaveGround(shader: Shader): void {
  Object.assign(shader.uniforms, land);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPlace; varying vec3 vFacing;')
    .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvPlace = (modelMatrix * vec4(transformed, 1.)).xyz; vFacing = normalize(mat3(modelMatrix) * objectNormal);');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>\nvarying vec3 vPlace; varying vec3 vFacing; uniform sampler2D uMask; uniform vec3 uGrass; uniform vec3 uVein; uniform float uVeins;\n${SHARED}\n#define LAYER(map, size, id) textureGrad(map, vec3(w / size, id), gx / size, gy / size)\nvec2 gTilt; float gRough; float gCave; float gVein;`)
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      {
        vec2 w = vPlace.xz; float dist = length(vViewPosition), blur = clamp(log2(dist * dist * .006), 0., 6.);
        vec3 m = texture2D(uMask, w / ${MAP_SPAN}. + .5).rgb;
        vec4 wide = cloudy(w * .0131, max(0., blur - 3.)), near = cloudy(w * .071 + .3, blur);
        vec2 gx = dFdx(w), gy = dFdy(w); // slopes are taken once, so layers that do not show can be skipped
        // the same grass at two sizes, so its pattern never shows
        mat2 turned = mat2(.8, .6, -.6, .8);
        float mixB = smoothstep(.35, .65, near.x) * .6;
        vec3 color = mix(paintOf(LAYER(uColorMap, 3.4, 8.)), paintOf(textureGrad(uColorMap, vec3(turned * w / 8.3, 8.), turned * gx / 8.3, turned * gy / 8.3)), mixB) * uGrass * uGrass * (.62 + wide.x * .8);
        vec3 rA = LAYER(uRelief, 3.4, 8.).rgb;
        vec2 tl = (rA.rg * 2. - 1.) * (1. - mixB); float rough = 1., high = rA.b, cave = 1.;
        // trodden earth wins first where the grass is thin
        float worn = max(m.r, smoothstep(.6, .78, wide.y) * .5);
        float kD = worn + (near.y - .5) * .55;
        if (kD > .28) {
          vec4 dA = LAYER(uColorMap, 3.6, 9.); vec3 dR = LAYER(uRelief, 3.6, 9.).rgb;
          kD = smoothstep(.42, .6, kD + (dR.b - high) * .22);
          color = mix(color, paintOf(dA) * vec3(.155, .118, .082) * uWash * (.7 + wide.x * .6), kD); tl = mix(tl, dR.rg * 2. - 1., kD); rough = mix(rough, dA.a, kD); high = mix(high, dR.b, kD);
        }
        float kG = m.g + (near.x - .5) * .5;
        if (kG > .14) {
          vec4 pA = LAYER(uColorMap, 2.2, 10.); vec3 pR = LAYER(uRelief, 2.2, 10.).rgb;
          kG = smoothstep(.4, .6, kG + (pR.b - high) * .25);
          color = mix(color, paintOf(pA) * vec3(.12, .118, .115) * uWash * (.7 + wide.x * .6), kG); tl = mix(tl, pR.rg * 2. - 1., kG); rough = mix(rough, pA.a, kG); high = mix(high, pR.b, kG);
        }
        // bare rock on the slopes beyond the valley, and snow on what is high
        float steep = 1. - vFacing.y, bare = 0., cap = 0.;
        vec2 uR = vec2(w.x + w.y * .4, vPlace.y * 1.1 + w.y * .3) / 26., rx = dFdx(uR), ry = dFdy(uR);
        if (vPlace.y > 1.) {
          vec4 kA = textureGrad(uColorMap, vec3(uR, 1.), rx, ry); vec3 kR = textureGrad(uRelief, vec3(uR, 1.), rx, ry).rgb;
          bare = smoothstep(.12, .3, steep + (near.x - .5) * .12) * smoothstep(2., 9., vPlace.y);
          color = mix(color, paintOf(kA) * vec3(.15, .16, .19) * uWash, bare); tl = mix(tl, (kR.rg * 2. - 1.) * 1.6, bare); rough = mix(rough, .95, bare);
          cap = smoothstep(.0, .3, smoothstep(46., 92., vPlace.y + (wide.x - .5) * 34.) - steep * .8 + (kR.b - .5) * .3) * smoothstep(30., 50., vPlace.y);
        }
        float lying = max(cap, uSnow * smoothstep(.62, .3, steep) * smoothstep(-.1, .35, near.x + .2 - worn * .28));
        if (lying > .004) {
          vec4 sA = LAYER(uColorMap, 5., 12.); vec3 sR = LAYER(uRelief, 5., 12.).rgb;
          color = mix(color, paintOf(sA) * vec3(.44, .5, .59) * uWash, lying); tl = mix(tl, sR.rg * 2. - 1., lying); rough = mix(rough, .75, lying);
        }
        // the foot of walls and trees stays dark
        cave = (1. - m.b * .72 * (1. - bare)) * (.6 + .4 * smoothstep(.1, .6, high));
        // wet ground: darker, smoother, puddles in the low spots
        float pool = uWet * smoothstep(.6, .35, high * .5 + near.y * .5) * (1. - bare);
        color *= 1. - uWet * .32 - pool * .25; rough = mix(rough, .16, pool); tl *= 1. - pool * .9;
        vec4 v = cloudy(w * .031 + (near.xy - .5) * .05, max(0., blur - 1.)); gVein = smoothstep(.79, .9, v.z) * (1. - smoothstep(6., 20., vPlace.y));
        diffuseColor.rgb = color * mix(1., cave, .75); gTilt = tl; gRough = rough; gCave = cave;
      }`,
    )
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(gRough, .06, 1.);')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(normalize(vFacing + vec3(gTilt.x, 0., gTilt.y)), 0.)).xyz);')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uVein * gVein * uVeins * (.7 + .3 * sin(uTime * 1.3 + vPlace.x * .3 + vPlace.z * .2));')
    .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= gCave;')
    // the far range stands beyond the fog: it pales, but its peaks never vanish
    .replace(
      '#include <fog_fragment>',
      `#ifdef USE_FOG
        float air = smoothstep(fogNear, fogFar, vFogDepth) * mix(1., .4, smoothstep(4., 70., vPlace.y));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, air);
      #endif`,
    );
}

export const ground = new MeshStandardMaterial({ roughness: 1 });
ground.onBeforeCompile = weaveGround;
ground.customProgramCacheKey = () => 'land-ground';

// ---------- Grass ----------

/** The square of grass that travels ahead of the hunter, in metres. */
export const LAWN = 42;

export const blades = new MeshLambertMaterial({ side: DoubleSide });
export const lawn = { uEye: { value: [0, 0] as [number, number] }, uFoot: { value: [0, 0] as [number, number] } };
blades.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, land, lawn);
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
      attribute vec4 spot; uniform vec2 uEye; uniform vec2 uFoot; uniform float uTime; uniform float uTall; uniform sampler2D uMask; uniform sampler2DArray uColorMap; uniform float uSnow; uniform float uBloom;
      varying float vTip; varying vec4 vHue; varying float vPetal;`)
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
    .replace(
      '#include <begin_vertex>',
      `// every tuft keeps its own place in the world; the square just wraps round the hunter
      vec2 at = spot.xy + floor((uEye - spot.xy) / ${LAWN}. + .5) * ${LAWN}.;
      vec3 m = texture2D(uMask, at / ${MAP_SPAN}. + .5).rgb; vec4 wide = textureLod(uColorMap, vec3(at * .0131, 15.), 0.), near = textureLod(uColorMap, vec3(at * .071 + .3, 15.), 0.);
      float worn = max(max(m.r, m.g), smoothstep(.6, .78, wide.y) * .5) + (near.y - .5) * .5;
      float gap = distance(at, uFoot); vec2 rim = abs(at - uEye);
      float size = (.3 + spot.z * .5) * smoothstep(.56, .3, worn) * (.35 + near.x * 1.15) * smoothstep(${LAWN / 2}., ${LAWN / 2 - 7}., max(rim.x, rim.y)) * uTall * step(max(abs(at.x), abs(at.y)), 140.) * (1. - smoothstep(.75, .95, m.b));
      float c = cos(spot.w * 6.283), s = sin(spot.w * 6.283);
      vec3 q = vec3(position.x * c - position.z * s, position.y, position.x * s + position.z * c);
      float wind = sin(uTime * 1.5 + at.x * .22 + at.y * .13) * .5 + sin(uTime * 3.1 + at.x * .9 + at.y * .7) * .2 + .35;
      // blades part round the hunter's feet
      vec2 away = normalize(at - uFoot + .001) * smoothstep(1.3, .2, gap) * .35;
      q.xz *= .7 + size * .5; q.y *= size;
      q.xz += (vec2(.22, .1) * wind * size + away) * position.y * position.y;
      vec3 transformed = vec3(at.x + q.x, q.y - .02, at.y + q.z);
      // flowers (marked in their normals) keep to patches of meadow
      if (normal.z > .5) { size = min(size, .62) * step(spot.z, uBloom) * step(.52, near.y) * step(.46, wide.x); }
      vPetal = normal.x;
      if (size < .06) transformed = vec3(0., -9., 0.);
      vTip = position.y; vHue = vec4(wide.x, near.x, spot.z, spot.w);`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vTip; varying vec4 vHue; varying float vPetal; uniform vec3 uGrass; uniform float uSnow; uniform vec3 uVein; uniform float uVeins; uniform float uNight;')
    .replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec3 low = vec3(.3, .46, .2), high = mix(vec3(.95, 1.25, .5), vec3(1.5, 1.3, .62), smoothstep(.55, .95, vHue.z));
      diffuseColor.rgb = mix(low, high, vTip) * uGrass * uGrass * (.62 + vHue.x * .8) * (.8 + vHue.w * .4);
      if (vPetal > .5) {
        vec3 bloom = vHue.w < .34 ? vec3(.8, .78, .7) : vHue.w < .6 ? vec3(.86, .56, .08) : vHue.w < .84 ? vec3(.36, .24, .72) : vec3(.72, .13, .12);
        diffuseColor.rgb = mix(vec3(.7, .45, .06), bloom, smoothstep(1.2, 1.6, vPetal)) * mix(vec3(1.), uGrass * 1.6, .35);
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .58, .66), uSnow * smoothstep(.3, .9, vTip) * .8);`,
    )
    .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vTip * mix(.25, .04, uNight) + uVein * uVeins * .35 * smoothstep(.75, 1., vTip) * max(step(.8, vHue.w), step(.5, vPetal));');
};
blades.customProgramCacheKey = () => 'land-blades';
