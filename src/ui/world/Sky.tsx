import { Sparkles } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BackSide, Color, ShaderMaterial, Vector3, type AmbientLight, type DirectionalLight, type Group, type HemisphereLight } from 'three';
import { player } from '../../store/gameStore';
import { WORLD_HALF } from '../../world/layout';
import { land, moods, setMood } from '../three/scenery/mood';
import { bakeSurfaces } from '../three/scenery/textures';
import { air } from './particles';
import { useRealm } from './useLand';

/** One full day, in seconds. It starts in the evening so the first minutes are dusk, then night. */
const DAY_LENGTH = 300;
const DUSK_SKY = new Color('#d9825a');
export const SKY = '#0c1420';

/** Paints the surfaces of the land. Must come before anything built from them. */
export function Surfaces() {
  const { gl } = useThree();
  const { color, relief } = bakeSurfaces(gl);
  land.uColorMap.value = color;
  land.uRelief.value = relief;
  return null;
}

const dome = new ShaderMaterial({
  side: BackSide,
  depthWrite: false,
  uniforms: {
    uColorMap: land.uColorMap,
    uTime: land.uTime,
    uLow: { value: new Color(SKY) },
    uHigh: { value: new Color(SKY) },
    uSun: { value: new Vector3(0, 1, 0) },
    uDay: { value: 0 },
    uDusk: { value: 0 },
    uAurora: { value: new Color('#000000') },
    uGloom: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec3 vDir;
    void main(){ vDir = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = vec4(p.xy, p.w * .999999, p.w); }`,
  fragmentShader: /* glsl */ `
    varying vec3 vDir; uniform sampler2DArray uColorMap; uniform float uTime, uDay, uDusk, uGloom; uniform vec3 uLow, uHigh, uSun, uAurora;
    float h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
    vec4 cloudy(vec2 p){ return textureLod(uColorMap, vec3(p, 15.), 1.); }
    void main(){
      vec3 d = normalize(vDir); float h = max(d.y, 0.);
      vec3 c = mix(uLow, uHigh, pow(smoothstep(0., .7, h), .75));
      float toSun = dot(d, uSun), toMoon = -toSun;
      // the west burns at dusk
      c += vec3(1., .42, .16) * uDusk * (pow(max(toSun, 0.), 5.) * .9 + pow(max(toSun, 0.), 40.) * .8) * (1. - h * .8);
      float night = 1. - uDay;
      if (night > .01) {
        vec3 cell = d * 170.; vec3 id = floor(cell); float s = h3(id);
        float star = step(.9965, s) * smoothstep(.42, .05, length(fract(cell) - .5)) * (.55 + .45 * sin(uTime * 2. + s * 9000.));
        vec2 lane = d.xz / (h + .35); float milk = smoothstep(.45, .8, cloudy(lane * .11 + .2).x) * smoothstep(.5, .0, abs(lane.x * .7 + lane.y * .5));
        c += (vec3(.8, .88, 1.) * star * 2.6 + vec3(.12, .14, .22) * milk) * night * smoothstep(.03, .25, h);
      }
      if (uAurora.r + uAurora.g + uAurora.b > .001) c += uAurora * pow(cloudy(vec2(d.x * .5 + uTime * .004, d.z * .16)).z, 5.) * smoothstep(.08, .35, h) * (1. - h * .6) * 1.6;
      // sun and moon
      float sunUp = smoothstep(-.06, .04, uSun.y), moonUp = smoothstep(-.06, .04, -uSun.y);
      c += vec3(1., .86, .62) * (smoothstep(.9977, .9984, toSun) * 7. + pow(max(toSun, 0.), 260.) * .9 + pow(max(toSun, 0.), 18.) * .16 * uDay) * sunUp;
      vec3 side = normalize(cross(uSun, vec3(0., 0., 1.))); vec2 face = vec2(dot(d, side), dot(d, cross(side, uSun)));
      float disc = smoothstep(.99805, .9984, toMoon);
      vec3 moon = vec3(.86, .92, 1.) * (.62 + .6 * smoothstep(.35, .7, cloudy(face * 1.9 + .37).x)) * 1.7;
      c = mix(c, moon, disc * moonUp * (1. - uGloom * .5)); c += vec3(.45, .55, .85) * (pow(max(toMoon, 0.), 380.) * .5 + pow(max(toMoon, 0.), 30.) * .09) * moonUp;
      // two sheets of cloud sliding over each other
      vec2 p = d.xz / (h + .16);
      float n = cloudy(p * .052 + uTime * .0011).x * .62 + cloudy(p * .13 - uTime * .0017).y * .38, n2 = cloudy(p * .052 + uTime * .0011 + uSun.xz * .012).x * .62 + cloudy(p * .13 - uTime * .0017 + uSun.xz * .02).y * .38;
      float body = smoothstep(.5 - uGloom * .12, .74, n) * smoothstep(.015, .2, h);
      float lit = clamp(.55 + (n - n2) * 5., 0., 1.);
      vec3 cloud = mix(uLow * .8, mix(uLow * 1.5 + .02, mix(vec3(1.02, 1., .98), vec3(1.25, .62, .42), uDusk), max(uDay * (1. - uGloom), uDusk * .8)), lit);
      c = mix(c, cloud, body * (.78 - disc * moonUp * .2));
      gl_FragColor = vec4(c, 1.);
    }`,
});

/** Where the light comes from, and how strong it is. */
const beam = { dir: new Vector3(-30, 45, -40).normalize(), strength: 1, color: new Color('#cdd6ff') };

/** Turns the sky: sun and moon trade places, and the fog, the clouds and every light follow. */
export function DayCycle() {
  const ambient = useRef<AmbientLight>(null);
  const hemi = useRef<HemisphereLight>(null);
  const realm = useRealm();
  const paints = useMemo(() => ({ night: new Color(realm.night), day: new Color(realm.day), tint: new Color(), mix: new Color() }), [realm]);
  useMemo(() => setMood(realm.id), [realm]);
  useFrame(({ clock, scene, gl }) => {
    const phase = (clock.elapsedTime / DAY_LENGTH + 0.7) % 1; // 0 = sunrise, 0.25 = noon, 0.5 = sunset
    const height = Math.sin(phase * Math.PI * 2);
    const day = Math.max(0, Math.min(1, height * 2.5 + 0.5));
    air.light = 0.25 + day * 0.75;
    land.uTime.value = clock.elapsedTime;
    land.uNight.value = 1 - day;
    // the whole picture goes through the tone curve, sky included, so the night is lifted and the noon held back
    gl.toneMappingExposure = 1.6 - day * 0.5;
    // warm band at sunrise and sunset
    const dusk = Math.max(0, 1 - Math.abs(height) * 4);
    const { tint, mix } = paints;
    tint.copy(paints.night).lerp(paints.day, day).lerp(DUSK_SKY, dusk * 0.5);
    (scene.background as Color).copy(tint);
    scene.fog?.color.copy(tint);
    if (scene.fog && 'far' in scene.fog) {
      scene.fog.far = realm.fog + player.y * 6;
      scene.fog.near = scene.fog.far * 0.16;
    }
    const u = dome.uniforms;
    (u.uLow!.value as Color).copy(tint);
    // overhead the air is thinner: deeper in colour
    const [r, g, b] = [0.34 + (1 - day) * 0.2, 0.52, 0.86 - (1 - day) * 0.2];
    (u.uHigh!.value as Color).setRGB(tint.r * r, tint.g * g, tint.b * b);
    const a = phase * Math.PI * 2;
    (u.uSun!.value as Vector3).set(Math.cos(a) * 240, Math.sin(a) * 200, -120).normalize();
    u.uDay!.value = day;
    u.uDusk!.value = dusk * (realm.id === 'curse' ? 0.4 : 1);
    u.uGloom!.value = realm.id === 'curse' || realm.id === 'marsh' ? 1 : realm.id === 'ice' ? 0.5 : 0;
    (u.uAurora!.value as Color).set(moods[realm.id].vein).multiplyScalar(Math.min(1, moods[realm.id].veins) * (0.35 + (1 - day) * 0.65));

    // light falls from whichever of the two is up; it dips while they trade places
    const up = Math.sign(height) || 1;
    beam.dir.set(Math.cos(a) * 240 * up, Math.max(110, Math.abs(height) * 200), -120).normalize();
    beam.strength = (0.25 + 0.75 * Math.min(1, Math.abs(height) * 6)) * (height > 0 ? 1.5 + day * 2.9 : 2.4);
    beam.color.set(height > 0 ? '#fff0d8' : '#b7c6ff');
    if (height > 0) beam.color.lerp(mix.set('#ff9a5c'), dusk * 0.7);
    beam.color.lerp(tint, 0.12);
    if (ambient.current) {
      ambient.current.intensity = 0.75 + day * 0.35;
      ambient.current.color.set('#a5b2ea').lerp(mix.set('#e6ecf5'), day);
    }
    if (hemi.current) {
      hemi.current.intensity = 1.25 + day * 0.65;
      // what the sky and the ground throw back carries the realm's own colour
      hemi.current.color.set('#93a8ff').lerp(mix.set('#cfe2ff'), day).lerp(tint, 0.25);
      hemi.current.groundColor.set('#20281f').lerp(mix.set('#7d735a'), day);
    }
  });
  return (
    <>
      <ambientLight ref={ambient} intensity={0.85} color="#aab6e8" />
      <hemisphereLight ref={hemi} args={['#93a8ff', '#1b2420', 1.1]} />
      <mesh material={dome} frustumCulled={false} renderOrder={50}>
        <sphereGeometry args={[10, 48, 32]} />
      </mesh>
    </>
  );
}

const REACH = 36;
const TEXEL = (REACH * 2) / 2048;

/** Moonlight by night, sunlight by day. It follows the player, so shadows stay sharp across the whole map. */
export function Moonlight() {
  const light = useRef<DirectionalLight>(null);
  const spot = useMemo(() => ({ side: new Vector3(), up: new Vector3(), at: new Vector3() }), []);
  useFrame(() => {
    const l = light.current;
    if (!l) return;
    l.intensity = beam.strength;
    l.color.copy(beam.color);
    // move in whole steps of the shadow picture, so its edges do not crawl as the hunter walks
    const { side, up, at } = spot;
    side.set(0, 1, 0).cross(beam.dir).normalize();
    up.copy(beam.dir).cross(side);
    at.set(player.x, player.y * 0.5, player.z);
    const [s, t] = [at.dot(side), at.dot(up)];
    at.addScaledVector(side, Math.round(s / TEXEL) * TEXEL - s).addScaledVector(up, Math.round(t / TEXEL) * TEXEL - t);
    l.position.copy(at).addScaledVector(beam.dir, 80);
    l.target.position.copy(at);
    l.target.updateMatrixWorld();
  });
  return (
    <directionalLight
      ref={light}
      intensity={2.2}
      color="#cdd6ff"
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-camera-left={-REACH}
      shadow-camera-right={REACH}
      shadow-camera-top={REACH}
      shadow-camera-bottom={-REACH}
      shadow-camera-near={5}
      shadow-camera-far={190}
      shadow-bias={-0.0005}
      shadow-normalBias={0.04}
    />
  );
}

/** Snow drifting down over the high ground at the edges of the valley. */
export function Snowfall() {
  const ref = useRef<Group>(null);
  const realm = useRealm();
  useFrame(() => {
    if (!ref.current) return;
    // follows the hunter; shows near the mountains, and everywhere in the Buz Diyarı
    ref.current.position.set(player.x, player.y, player.z);
    ref.current.visible = realm.snow || player.y > 8 || Math.max(Math.abs(player.x), Math.abs(player.z)) > WORLD_HALF - 45;
  });
  return (
    <group ref={ref}>
      <Sparkles count={260} scale={[50, 16, 50]} position={[0, 8, 0]} size={5} speed={1.4} opacity={0.9} color="#ffffff" />
    </group>
  );
}

/** Fireflies in the valley; frost, marsh light, spirit sparks or cinders elsewhere. */
export function Motes() {
  const realm = useRealm();
  return <Sparkles key={realm.id} count={realm.id === 'valley' ? 320 : 700} scale={[WORLD_HALF * 2, 9, WORLD_HALF * 2]} position={[0, 4.5, 0]} size={realm.id === 'valley' ? 2.4 : 4} speed={0.25} opacity={0.6} color={realm.motes} />;
}
