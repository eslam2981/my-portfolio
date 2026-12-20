/**
 * Real-time material + lighting tuning so the robot reads as the approved DARK GRAPHITE in a real browser
 * (v2 looked light silver/chrome on real GPUs: the exported clearcoat mirrored the bright RoomEnvironment).
 *  - graphite: mid-dark (#30343B; near-black got lost on #0A0C10), satin roughness, light clearcoat, fine micro-grain normal map (no mirror look)
 *  - satin / gunmetal trims: darker brushed metal with anisotropy
 *  - black glass lens: real reflections
 *  - a custom dark studio environment (big soft top box, two strip lights, faint lime kicker) instead of RoomEnvironment
 */
import {
  BackSide,
  BoxGeometry,
  CanvasTexture,
  Color,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  NoColorSpace,
  Vector2,
  type Material,
  type Object3D,
} from 'three';

let grainTex: CanvasTexture | null = null;
/** Tileable micro-grain normal map (subtle machined / bead-blasted metal). */
function grainNormal() {
  if (grainTex) return grainTex;
  const N = 256;
  const h = new Float32Array(N * N);
  // value noise, 3 octaves, tileable
  const rnd = (x: number, y: number, s: number) => {
    const v = Math.sin(((x % s) + s) % s * 127.1 + (((y % s) + s) % s) * 311.7 + s * 17.3) * 43758.5453;
    return v - Math.floor(v);
  };
  for (const [s, a] of [[16, 0.5], [48, 0.3], [128, 0.2]] as const) {
    const c = N / s;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const gx = x / c, gy = y / c, ix = Math.floor(gx), iy = Math.floor(gy), fx = gx - ix, fy = gy - iy;
        const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
        const v = (rnd(ix, iy, s) * (1 - ux) + rnd(ix + 1, iy, s) * ux) * (1 - uy) + (rnd(ix, iy + 1, s) * (1 - ux) + rnd(ix + 1, iy + 1, s) * ux) * uy;
        h[y * N + x] += v * a;
      }
  }
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d')!;
  const img = g.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const dx = (h[y * N + ((x + 1) % N)] - h[y * N + ((x - 1 + N) % N)]) * 2.2;
      const dy = (h[((y + 1) % N) * N + x] - h[((y - 1 + N) % N) * N + x]) * 2.2;
      const l = Math.hypot(dx, dy, 1);
      const i = (y * N + x) * 4;
      img.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((-dy / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  g.putImageData(img, 0, 0);
  grainTex = new CanvasTexture(cv);
  grainTex.wrapS = grainTex.wrapT = RepeatWrapping;
  grainTex.repeat.set(6, 6);
  grainTex.colorSpace = NoColorSpace;
  return grainTex;
}

type Recipe = Partial<{
  color: string;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  envMapIntensity: number;
  grain: number;
  anisotropy: number;
  specularIntensity: number;
}>;

/**
 * Body finish presets. ONE shared colour param drives every body part (head, torso, arms, hands, finger
 * segments); trims/joints get a contrasting tone from the same preset.
 * Switch with setRobotFinish('graphite' | 'titanium') or the <RobotOverlay finish="..."> prop.
 */
export const FINISHES = {
  graphite: { body: '#30343b', bodyMetal: 0.4, bodyRough: 0.4, bodyEnv: 1.0, matte: '#262a31', gun: '#3a3e46', trim: '#7d828b' },
  titanium: { body: '#8c929b', bodyMetal: 0.72, bodyRough: 0.4, bodyEnv: 0.62, matte: '#30343b', gun: '#30343b', trim: '#30343b' },
};
export type FinishName = keyof typeof FINISHES;
export let FINISH: (typeof FINISHES)['graphite'] = FINISHES.titanium; // approved 2026-12-06 02:16
export function setRobotFinish(name: FinishName | (typeof FINISHES)['graphite']) {
  FINISH = typeof name === 'string' ? FINISHES[name] ?? FINISHES.titanium : name;
}
function recipes(): Record<string, Recipe> {
  const F = FINISH;
  return {
    ...RECIPES,
    Graphite: { ...RECIPES.Graphite, color: F.body, metalness: F.bodyMetal, roughness: F.bodyRough, envMapIntensity: F.bodyEnv },
    GraphiteMatte: { ...RECIPES.GraphiteMatte, color: F.matte },
    Gunmetal: { ...RECIPES.Gunmetal, color: F.gun },
    Satin: { ...RECIPES.Satin, color: F.trim },
  };
}

/**
 * Theme wave: every tuned material carries a dark and a light colour and
 * repaints bottom-up in screen space while the site theme switches, on
 * the same clock as the page wave (see src/theme/theme.js). Below the
 * wave front the robot already wears the target theme, above it the
 * previous one; at rest both ends equal the current theme.
 */
// One coherent silver family in light: head, torso and arms share the
// same value range so no part reads as a separate dark piece; only the
// black-glass face/core stays dark, as designed.
const LIGHT_COLORS: Record<string, string> = {
  Graphite: '#ccd3db',
  GraphiteMatte: '#b4bdc7',
  Gunmetal: '#a3adb8',
  Satin: '#bcc4cd',
  BlackGlass: '#0a0d11',
};
const initialTheme = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light' ? 1 : 0;
export const themeUniforms = {
  uThemeFrom: { value: initialTheme },
  uThemeTo: { value: initialTheme },
  uWaveFront: { value: 1 },
  uWaveDir: { value: 1 },
  uViewportH: { value: 900 },
};
export function setThemeWave(
  from: 'dark' | 'light',
  to: 'dark' | 'light',
  progress: number,
  front = 1 - progress,
  rising = true,
) {
  // Once the wave completes, from == to: the robot's appearance is
  // locked to the current theme wherever it roams on screen. The
  // screen-space front only exists while switching.
  themeUniforms.uThemeFrom.value = (progress >= 1 ? to : from) === 'light' ? 1 : 0;
  themeUniforms.uThemeTo.value = to === 'light' ? 1 : 0;
  // gl_FragCoord.y grows from the bottom; front is measured from the top.
  themeUniforms.uWaveFront.value = 1 - front;
  themeUniforms.uWaveDir.value = rising ? 1 : -1;
  if (typeof window !== 'undefined') {
    themeUniforms.uViewportH.value = window.innerHeight * Math.min(window.devicePixelRatio || 1, 2);
  }
}

const RECIPES: Record<string, Recipe> = {
  Graphite: { color: '#30343b', metalness: 0.4, roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.3, envMapIntensity: 1.0, grain: 0.22, specularIntensity: 0.6 },
  GraphiteMatte: { color: '#262a31', metalness: 0.25, roughness: 0.6, clearcoat: 0, envMapIntensity: 0.75, grain: 0.35, specularIntensity: 0.5 },
  Gunmetal: { color: '#3a3e46', metalness: 1, roughness: 0.38, clearcoat: 0, envMapIntensity: 1.0, grain: 0.18, anisotropy: 0.45 },
  Satin: { color: '#7d828b', metalness: 1, roughness: 0.3, clearcoat: 0, envMapIntensity: 0.85, grain: 0.12, anisotropy: 0.6 },
  BlackGlass: { color: '#020304', metalness: 0, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25, specularIntensity: 1 },
};

/**
 * Swap the GLB materials for tuned materials (shared per material name).
 * `physical` adds clearcoat + anisotropy (MeshPhysicalMaterial) for
 * desktop GPUs; the lite tier uses plain MeshStandardMaterial — same
 * colours and env reflections, a much cheaper fragment shader on phones.
 */
export function tuneMaterials(root: Object3D, physical = true) {
  const made = new Map<string, MeshPhysicalMaterial | MeshStandardMaterial>();
  const active = recipes();
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const src = (Array.isArray(m.material) ? m.material[0] : m.material) as MeshStandardMaterial & Material;
    const r = src && active[src.name];
    if (!r) return;
    let mm = made.get(src.name);
    if (!mm) {
      mm = physical ? new MeshPhysicalMaterial({ name: src.name }) : new MeshStandardMaterial({ name: src.name });
      mm.color = new Color(r.color ?? '#111');
      mm.metalness = r.metalness ?? 0;
      mm.roughness = r.roughness ?? 0.5;
      mm.envMapIntensity = r.envMapIntensity ?? 1;
      if (mm instanceof MeshPhysicalMaterial) {
        mm.clearcoat = r.clearcoat ?? 0;
        mm.clearcoatRoughness = r.clearcoatRoughness ?? 0.3;
        mm.specularIntensity = r.specularIntensity ?? 1;
        if (r.anisotropy) {
          mm.anisotropy = r.anisotropy;
          mm.anisotropyRotation = Math.PI / 2;
        }
      }
      if (r.grain) {
        mm.normalMap = grainNormal();
        mm.normalScale = new Vector2(r.grain, r.grain);
      }
      const darkColor = new Color(r.color ?? '#111');
      const lightColor = new Color(LIGHT_COLORS[src.name] ?? r.color ?? '#111');
      mm.onBeforeCompile = (shader) => {
        shader.uniforms.uThemeFrom = themeUniforms.uThemeFrom;
        shader.uniforms.uThemeTo = themeUniforms.uThemeTo;
        shader.uniforms.uWaveFront = themeUniforms.uWaveFront;
        shader.uniforms.uWaveDir = themeUniforms.uWaveDir;
        shader.uniforms.uViewportH = themeUniforms.uViewportH;
        shader.uniforms.uDarkColor = { value: darkColor };
        shader.uniforms.uLightColor = { value: lightColor };
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <common>',
            `#include <common>
             uniform float uThemeFrom;
             uniform float uThemeTo;
             uniform float uWaveFront;
             uniform float uWaveDir;
             uniform float uViewportH;
             uniform vec3 uDarkColor;
             uniform vec3 uLightColor;`,
          )
          .replace(
            '#include <color_fragment>',
            `#include <color_fragment>
             float themeFrontY = uWaveFront * uViewportH;
             float themeSide = smoothstep(themeFrontY - 40.0, themeFrontY + 40.0, gl_FragCoord.y);
             float themePassed = uWaveDir > 0.0 ? 1.0 - themeSide : themeSide;
             float themeMix = mix(uThemeFrom, uThemeTo, themePassed);
             diffuseColor.rgb = mix(uDarkColor, uLightColor, themeMix);`,
          )
          // The dark studio env would keep a highly metallic silver
          // reading graphite on the bright cyclorama; in light theme
          // the same wave also eases metalness so the diffuse silver
          // carries, keeping the robot clear instead of washed out.
          .replace(
            '#include <metalnessmap_fragment>',
            `#include <metalnessmap_fragment>
             metalnessFactor *= mix(1.0, 0.45, themeMix);`,
          );
      };
      mm.customProgramCacheKey = () => 'robot-theme-wave';
      made.set(src.name, mm);
    }
    m.material = mm;
    m.castShadow = false;
    m.receiveShadow = false;
  });
  return made;
}

/** Dark studio environment for reflections (no HDR download): one large soft top box, two vertical strips, a faint lime kicker. */
export function makeStudioEnvScene(accent = '#CEFF00') {
  const s = new Scene();
  const room = new Mesh(new BoxGeometry(20, 12, 20), new MeshBasicMaterial({ color: new Color('#030405'), side: BackSide }));
  room.position.y = 3;
  s.add(room);
  const panel = (w: number, h: number, intensity: number, color: string, pos: [number, number, number], look: [number, number, number]) => {
    const mat = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(intensity) });
    const p = new Mesh(new PlaneGeometry(w, h), mat);
    p.position.set(...pos);
    p.lookAt(...look);
    s.add(p);
  };
  panel(7, 4, 2.4, '#ffffff', [0, 8.5, 1.5], [0, 0, 0]); // big soft top box
  panel(1.2, 6, 3.0, '#f4f1ec', [-7, 3, 3], [0, 1.5, 0]); // warm key strip (left-front)
  panel(1.1, 7, 2.6, '#c9d6ff', [7.5, 3, -2], [0, 1.5, 0]); // cool strip (right-back) — edge reflections
  panel(1.1, 7, 2.2, '#bcd0ff', [-7.5, 3, -3], [0, 1.5, 0]); // cool strip (left-back) — rim reflections
  panel(0.5, 5, 1.2, accent, [5, 2, -7], [0, 1.5, 0]); // faint lime kicker (back-right)
  panel(10, 1.2, 0.35, '#ffffff', [0, -1.2, 6], [0, 1.5, 0]); // low bounce card
  return s;
}

export const SRGB = SRGBColorSpace;
