import { GLSL3, LinearFilter, LinearMipmapLinearFilter, Mesh, OrthographicCamera, PlaneGeometry, RawShaderMaterial, RepeatWrapping, Scene, WebGLArrayRenderTarget, type Texture, type WebGLRenderer } from 'three';

/**
 * Every surface the world is built from, painted by the graphics card when the game starts:
 * no image files are downloaded. Each layer tiles without a seam.
 */
export const LAYER = {
  masonry: 0,
  rock: 1,
  plaster: 2,
  plank: 3,
  timber: 4,
  tile: 5,
  shingle: 6,
  bark: 7,
  grass: 8,
  dirt: 9,
  gravel: 10,
  flag: 11,
  snow: 12,
  iron: 13,
  rings: 14,
  noise: 15,
  hewn: 16,
} as const;
export type LayerName = keyof typeof LAYER;

/** How many metres one repeat of each layer covers. */
export const TILE_SIZE: Record<LayerName, number> = {
  masonry: 3.2,
  rock: 7,
  plaster: 4,
  plank: 1.8,
  timber: 1.6,
  tile: 2.2,
  shingle: 2.4,
  bark: 1.5,
  grass: 3.4,
  dirt: 3.6,
  gravel: 2.2,
  flag: 4.4,
  snow: 5,
  iron: 1.2,
  rings: 1,
  noise: 1,
  hewn: 1.8,
};

const SIZE = 512;
const COUNT = Object.keys(LAYER).length;

const VERTEX = /* glsl */ `
in vec3 position; in vec2 uv; out vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;

const FRAGMENT = /* glsl */ `
precision highp float; precision highp int;
in vec2 vUv; out vec4 result;
uniform int uLayer; uniform int uPass;

float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 h2(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }

// value noise that repeats every 'per' cells
float vn(vec2 p, vec2 per, float seed){
  vec2 i = floor(p), f = fract(p); f = f*f*(3. - 2.*f);
  vec2 s = vec2(seed * 17.3, seed * 9.1);
  return mix(mix(h1(mod(i, per) + s), h1(mod(i + vec2(1,0), per) + s), f.x),
             mix(h1(mod(i + vec2(0,1), per) + s), h1(mod(i + vec2(1,1), per) + s), f.x), f.y);
}
float fbm(vec2 u, vec2 per, float seed){
  float a = .5, s = 0., n = 0.;
  for (int i = 0; i < 5; i++){ s += a * vn(u * per, per, seed + float(i)); n += a; a *= .5; per *= 2.; }
  return s / n;
}
float ridge(vec2 u, vec2 per, float seed){
  float a = .5, s = 0., n = 0.;
  for (int i = 0; i < 5; i++){ s += a * (1. - abs(2. * vn(u * per, per, seed + float(i)) - 1.)); n += a; a *= .5; per *= 2.; }
  return s / n;
}
// cells: distance to the nearest border, distance to the centre, and an id
vec3 cells(vec2 u, vec2 per, float jitter, float seed){
  vec2 p = u * per, n = floor(p), f = fract(p), mg, mr; float md = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){
    vec2 g = vec2(i, j); vec2 o = .5 + (h2(mod(n + g, per) + seed) - .5) * jitter; vec2 r = g + o - f; float d = dot(r, r);
    if (d < md){ md = d; mr = r; mg = g; }
  }
  float id = h1(mod(n + mg, per) + seed + 3.3); float centre = sqrt(md); md = 8.;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++){
    vec2 g = mg + vec2(i, j); vec2 o = .5 + (h2(mod(n + g, per) + seed) - .5) * jitter; vec2 r = g + o - f;
    if (dot(mr - r, mr - r) > .00001) md = min(md, dot(.5 * (mr + r), normalize(r - mr)));
  }
  return vec3(md, centre, id);
}

// colour is a multiplier round 1; 'h' is the height of the surface, 0..1
struct S { vec3 c; float r; float h; };

S masonry(vec2 u){
  vec2 q = u + (vec2(fbm(u, vec2(7.), 1.), fbm(u, vec2(7.), 2.)) - .5) * .02;
  float rows = 8., r = floor(q.y * rows), ry = fract(q.y * rows), rk = mod(r, rows);
  float n = 3. + floor(h1(vec2(rk, 3.)) * 2.99);
  float qx = (q.x + h1(vec2(rk, 9.))) * n; float c = mod(floor(qx), n), rx = fract(qx);
  float id = h1(vec2(c, rk) + 11.), id2 = h1(vec2(c, rk) + 47.);
  vec2 d = vec2(min(rx, 1. - rx) / n, min(ry, 1. - ry) / rows);
  float e = d.x < .016 && d.y < .016 ? .016 - length(vec2(.016) - d) : min(d.x, d.y);
  float edge = smoothstep(.001, .013, e + (fbm(u, vec2(24.), 5.) - .5) * .008);
  float g = fbm(u, vec2(16.), 7.), pit = smoothstep(.62, .75, fbm(u, vec2(30.), 9.));
  vec3 c0 = mix(vec3(1.06, 1., .93), vec3(.93, .99, 1.07), id2) * (.72 + id * .5) * (.72 + g * .56) * (1. - pit * .25);
  return S(mix(vec3(.5, .47, .43) * (.8 + g * .4), c0, edge), mix(.98, .86 - id * .1, edge), edge * (.55 + id * .25) + g * .3 * edge - pit * .1);
}
S rock(vec2 u){
  vec2 w = u + (vec2(fbm(u, vec2(4.), 1.), fbm(u, vec2(4.), 2.)) - .5) * .16;
  float a = ridge(w, vec2(3., 5.), 3.), b = fbm(w, vec2(9., 22.), 6.), f = fbm(u, vec2(40.), 8.);
  vec3 k = cells(w, vec2(5., 7.), .95, 4.);
  float crack = smoothstep(.0, .05, k.x + (b - .5) * .06);
  float h = (a * .55 + b * .3 + k.z * .15) * mix(.72, 1., crack) + f * .1;
  vec3 c = mix(vec3(.94, .98, 1.06), vec3(1.08, 1., .9), fbm(u, vec2(3.), 12.));
  return S(c * (.45 + h * .95) * mix(.62, 1., crack) * (.86 + f * .28), .95 - a * .12, h);
}
S plaster(vec2 u){
  float a = fbm(u, vec2(3.), 1.), b = fbm(u, vec2(22.), 4.), st = fbm(u, vec2(14., 2.), 6.);
  vec2 w = u + (vec2(b, fbm(u, vec2(22.), 5.)) - .5) * .05;
  float crack = 1. - smoothstep(.0, .012, cells(w, vec2(3.), 1., 2.).x) * 1.; crack *= smoothstep(.45, .6, a);
  float gone = smoothstep(.635, .65, a * .75 + b * .25);
  vec3 c = vec3(1.02, 1., .97) * (.86 + a * .22 + (b - .5) * .14) * (.86 + st * .24);
  vec3 under = vec3(.62, .55, .47) * (.7 + b * .6);
  return S(mix(c * (1. - crack * .45), under, gone), .93, (.8 + b * .16 - crack * .3) * (1. - gone * .55));
}
float grain(vec2 u, float k, float seed){
  float w = fbm(u, vec2(k, 3.), seed) * .35;
  return fbm(vec2(u.x + w * .06, u.y), vec2(k * 7., 5.), seed + 2.);
}
S plank(vec2 u){
  float n = 7., p = floor(u.x * n), f = fract(u.x * n), id = h1(vec2(p, 5.)), id2 = h1(vec2(p, 8.));
  float butt = abs(fract(u.y - id) - .5); butt = min(.5 - butt, 1.) ;
  float gap = smoothstep(.0, .045, min(f, 1. - f)) * smoothstep(.0, .004, butt);
  vec2 kn = vec2((f - .5) / n, (fract(u.y + id2) - .5)); float kd = length(kn * vec2(1.6, .8));
  float knot = smoothstep(.03, .006, kd), ring = sin(kd * 700.) * smoothstep(.07, .02, kd);
  float g = grain(u + vec2(0., id), 6., 1. + p), split = smoothstep(.72, .8, fbm(u, vec2(60., 3.), 14.));
  float nail = smoothstep(.0075, .005, length(vec2(abs(f - .5) - .3, 0.) / n + vec2(0., butt - .022)));
  vec3 c = mix(vec3(1.08, 1., .88), vec3(.94, 1., 1.05), id2) * (.62 + id * .42) * (.62 + g * .76 + ring * .08) * (1. - knot * .55) * (1. - split * .4) * (1. - nail * .7);
  return S(c * mix(.22, 1., gap), .9, gap * (.7 + g * .3 + id * .12) - split * .25 - nail * .1);
}
S timber(vec2 u){
  float g = grain(u, 6., 3.), split = smoothstep(.66, .76, fbm(u, vec2(26., 2.), 9.)), m = fbm(u, vec2(3.), 5.);
  return S(vec3(1.04, 1., .93) * (.5 + g * .82) * (.8 + m * .4) * (1. - split * .55), .88, .6 + g * .4 - split * .55);
}
S tile(vec2 u){
  // round tiles in columns: rolls between shallow pans, each course lapping the one below
  float cols = 8., rows = 6.; vec2 id = floor(u * vec2(cols, rows)), f = fract(u * vec2(cols, rows));
  float t = h1(mod(id, vec2(cols, rows)) + 5.), g = fbm(u, vec2(30.), 3.);
  float x = f.x * 2. - 1.; float roll = abs(x) < .56 ? sqrt(max(0., 1. - pow(x / .56, 2.))) : 0.;
  float pan = abs(x) >= .56 ? .16 * pow((abs(x) - .56) / .44, 2.) * -1. : 0.;
  float lip = (1. - f.y) * .28; float shade = smoothstep(.0, .06, f.y) ;
  float h = roll * .62 + pan + lip + .1;
  return S(vec3(1., 1.01, 1.03) * (.66 + t * .42) * (.8 + g * .4) * mix(.42, 1., shade) * (.55 + .5 * smoothstep(0., .5, h)), .62 + g * .25, h);
}
S shingle(vec2 u){
  float rows = 10., cols = 8.; float r = floor(u.y * rows), fy = fract(u.y * rows);
  float qx = u.x * cols + mod(r, 2.) * .5 + (h1(vec2(mod(r, rows), 2.)) - .5) * .3; vec2 id = vec2(mod(floor(qx), cols), mod(r, rows)); float fx = fract(qx);
  float a = h1(id + 3.), b = h1(id + 31.), low = a * .16 + (b - .5) * .14 * (fx - .5) * 2.;
  float seen = smoothstep(low, low + .05, fy); // the ragged lower edge
  float side = smoothstep(.0, .06, min(fx, 1. - fx)), g = grain(u.yx * vec2(1., 1.) , 5., 2.), f2 = fbm(u, vec2(36.), 8.);
  float h = (1. - fy) * .55 * seen + seen * .25 * side + b * .16 + f2 * .12;
  vec3 c = mix(vec3(1.08, .98, .9), vec3(.92, 1., 1.08), b) * (.55 + a * .62) * (.78 + f2 * .44);
  return S(c * mix(.3, 1., seen * side), .9 - b * .12, h);
}
S bark(vec2 u){
  vec2 w = u + vec2(fbm(u, vec2(6., 3.), 2.) - .5, 0.) * .1;
  vec3 k = cells(w, vec2(9., 3.), .95, 6.); float f = fbm(u, vec2(40., 10.), 3.), deep = smoothstep(.0, .22, k.x);
  return S(mix(vec3(.42, .38, .34), mix(vec3(1.12, 1.02, .9), vec3(.95, 1., 1.), k.z) * (.72 + k.z * .4), deep) * (.68 + f * .64), .97, deep * .72 + f * .28);
}
S grass(vec2 u){
  float a = fbm(u, vec2(4.), 1.), b = fbm(u, vec2(16.), 4.), bl = max(vn(u * vec2(150., 38.), vec2(150., 38.), 2.), vn(u * vec2(38., 150.), vec2(38., 150.), 7.));
  bl = max(bl, vn(u * vec2(96.), vec2(96.), 9.) * .95);
  vec3 c = mix(vec3(.46, .74, .34), vec3(1.1, 1.18, .56), smoothstep(.3, .75, a * .5 + b * .5)) * (.35 + bl * .92);
  vec3 lf = cells(u, vec2(13.), 1., 21.); float leaf = step(.86, lf.z) * smoothstep(.27, .2, lf.y);
  c = mix(c, mix(vec3(1.2, .72, .3), vec3(.8, .62, .4), fract(lf.z * 91.)), leaf * .75);
  return S(c, .98, bl * .7 + b * .3 + leaf * .2);
}
S dirt(vec2 u){
  float a = fbm(u, vec2(3.), 1.), b = fbm(u, vec2(18.), 4.), f = fbm(u, vec2(60.), 6.);
  vec3 k = cells(u, vec2(34.), 1., 8.); float stone = step(.8, k.z) * smoothstep(.36, .2, k.y + (b - .5) * .3);
  vec3 c = mix(vec3(.9, .82, .74), vec3(1.16, 1.04, .9), a) * (.62 + b * .5 + (f - .5) * .5);
  return S(mix(c, vec3(1.02, 1.02, 1.04) * (.55 + fract(k.z * 57.) * .5), stone * .85), mix(.98, .85, stone), b * .4 + f * .2 + stone * (.5 - k.y));
}
S gravel(vec2 u){
  vec3 k = cells(u, vec2(22.), .95, 2.), m = cells(u, vec2(46.), .95, 7.); float f = fbm(u, vec2(50.), 3.);
  float big = smoothstep(.0, .16, k.x), sm = smoothstep(.0, .2, m.x);
  float t = mix(m.z, k.z, step(.35, k.z));
  vec3 c = mix(vec3(1.06, 1., .92), vec3(.92, .98, 1.08), fract(t * 37.)) * (.55 + t * .75) * (.8 + f * .4);
  return S(c * mix(.35, 1., mix(sm, big, step(.35, k.z))), .92, mix(sm * .55, .35 + big * .6, step(.35, k.z)));
}
S flag(vec2 u){
  vec2 w = u + (vec2(fbm(u, vec2(12.), 1.), fbm(u, vec2(12.), 2.)) - .5) * .02;
  vec3 k = cells(w, vec2(5., 6.), .62, 5.); float g = fbm(u, vec2(20.), 6.), e = smoothstep(.02, .075, k.x + (g - .5) * .03);
  vec3 c = mix(vec3(1.05, 1., .94), vec3(.94, 1., 1.05), fract(k.z * 13.)) * (.78 + k.z * .34) * (.74 + g * .5);
  return S(mix(vec3(.46, .48, .36) * (.7 + g * .6), c, e), mix(.98, .8, e), e * (.65 + k.z * .15) + g * .2);
}
S snow(vec2 u){
  float a = fbm(u, vec2(4.), 1.), b = fbm(u, vec2(40.), 3.);
  return S(vec3(.96, .99, 1.04) * (.9 + a * .14 + (b - .5) * .1), .72 + b * .2, a * .7 + b * .3);
}
S iron(vec2 u){
  vec3 k = cells(u, vec2(12.), 1., 2.); float r = fbm(u, vec2(8.), 4.), f = fbm(u, vec2(40.), 6.), rust = smoothstep(.52, .68, r);
  return S(mix(vec3(.9, .95, 1.02) * (.75 + f * .5), vec3(1.5, .86, .5) * (.6 + f * .7), rust), mix(.45, .92, rust), k.y * .5 + f * .4);
}
S rings(vec2 u){
  vec2 p = u - .5; float a = atan(p.y, p.x), d = length(p) * (1. + (vn(vec2(a * 2.5465 + 8., 1.), vec2(16.), 3.) - .5) * .16), g = fbm(u, vec2(30.), 2.);
  float ring = .5 + .5 * sin(d * 120. + g * 2.), rim = smoothstep(.43, .47, d);
  float check = smoothstep(.09, .0, abs(fract(a * .955) - .5) / max(.02, d * 2.)) * smoothstep(.05, .3, d) * step(.55, h1(vec2(floor(a * .955), 2.)));
  return S(mix(vec3(1.25, 1.02, .74) * (.68 + ring * .3 + g * .2) * (1. - check * .6), vec3(.5, .42, .36), rim), .92, .6 + ring * .15 - check * .5 + rim * .2);
}
S hewn(vec2 u){
  // dressed stone: fine grain, chisel marks, a few chips and stains
  float g = fbm(u, vec2(44.), 1.), m = fbm(u, vec2(5.), 3.), k = vn(vec2(u.x * 46. + u.y * 20., u.y * 46.), vec2(46.), 6.);
  float chip = smoothstep(.63, .72, fbm(u, vec2(11.), 8.)), hair = 1. - smoothstep(.0, .02, cells(u + (vec2(m, g) - .5) * .06, vec2(3.), 1., 4.).x); hair *= smoothstep(.5, .62, m);
  return S(mix(vec3(1.04, 1., .95), vec3(.95, 1., 1.05), m) * (.72 + g * .42 + m * .24 - k * .08) * (1. - chip * .2) * (1. - hair * .4), .9, .6 + g * .3 + k * .14 - chip * .3 - hair * .3);
}
S noiseField(vec2 u){
  return S(vec3(fbm(u, vec2(5.), 1.), fbm(u, vec2(9.), 20.), ridge(u, vec2(5.), 40.)), fbm(u, vec2(24.), 60.), .5);
}

S surface(vec2 u){
  if (uLayer == 0) return masonry(u); if (uLayer == 1) return rock(u); if (uLayer == 2) return plaster(u); if (uLayer == 3) return plank(u);
  if (uLayer == 4) return timber(u); if (uLayer == 5) return tile(u); if (uLayer == 6) return shingle(u); if (uLayer == 7) return bark(u);
  if (uLayer == 8) return grass(u); if (uLayer == 9) return dirt(u); if (uLayer == 10) return gravel(u); if (uLayer == 11) return flag(u);
  if (uLayer == 12) return snow(u); if (uLayer == 13) return iron(u); if (uLayer == 14) return rings(u);
  if (uLayer == 16) return hewn(u);
  return noiseField(u);
}
// how deep each surface is, as a share of its own tile
const float DEEP[17] = float[17](.011, .026, .0035, .009, .006, .03, .013, .022, .010, .011, .014, .009, .010, .004, .004, 0., .007);

void main(){
  S s = surface(vUv);
  if (uPass == 0){
    // the noise layer is data and is kept as it is; colours are stored with more steps in the dark
    result = uLayer == 15 ? vec4(s.c, s.r) : vec4(sqrt(clamp(s.c * .5, 0., 1.)), s.r);
    return;
  }
  float e = 1. / ${SIZE}.;
  float dx = surface(vUv + vec2(e, 0.)).h - surface(vUv - vec2(e, 0.)).h, dy = surface(vUv + vec2(0., e)).h - surface(vUv - vec2(0., e)).h;
  vec3 n = normalize(vec3(-vec2(dx, dy) * DEEP[uLayer] / (2. * e), 1.));
  result = vec4(n.xy * .5 + .5, clamp(s.h, 0., 1.), 1.);
}`;

export interface SurfaceArrays {
  /** rgb: colour (square it and double it), a: roughness. The last layer is plain noise. */
  color: Texture;
  /** rg: normal, b: height. */
  relief: Texture;
}

const baked = new WeakMap<WebGLRenderer, SurfaceArrays>();

/** Paints all layers, once per canvas. Takes a few milliseconds on the graphics card. */
export function bakeSurfaces(gl: WebGLRenderer): SurfaceArrays {
  const done = baked.get(gl);
  if (done) return done;
  const make = () => {
    const target = new WebGLArrayRenderTarget(SIZE, SIZE, COUNT, { depthBuffer: false, generateMipmaps: true });
    const t = target.texture;
    t.wrapS = t.wrapT = RepeatWrapping;
    t.magFilter = LinearFilter;
    t.minFilter = LinearMipmapLinearFilter;
    t.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
    return target;
  };
  const material = new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { uLayer: { value: 0 }, uPass: { value: 0 } }, depthTest: false, depthWrite: false });
  const quad = new Mesh(new PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new Scene();
  scene.add(quad);
  const camera = new OrthographicCamera();
  const before = gl.getRenderTarget();
  const targets = [make(), make()] as const;
  targets.forEach((target, pass) => {
    material.uniforms.uPass!.value = pass;
    for (let layer = 0; layer < COUNT; layer++) {
      material.uniforms.uLayer!.value = layer;
      // the smaller copies are only needed once, after the last layer
      target.texture.generateMipmaps = layer === COUNT - 1;
      gl.setRenderTarget(target, layer);
      gl.render(scene, camera);
    }
  });
  gl.setRenderTarget(before);
  quad.geometry.dispose();
  material.dispose();
  const arrays = { color: targets[0].texture, relief: targets[1].texture };
  baked.set(gl, arrays);
  return arrays;
}
