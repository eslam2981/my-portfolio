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
  PlaneGeometry,
  RepeatWrapping,
  Scene,
  SRGBColorSpace,
  NoColorSpace,
  Vector2,
  type Material,
  type MeshStandardMaterial,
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
  emissive: string;
  emissiveIntensity: number;
  toneMapped: boolean;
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
 * segments) and the laptop shell; trims/joints get a contrasting tone from the same preset.
 * Switch with setRobotFinish('graphite' | 'titanium') or the <RobotOverlay finish="..."> prop.
 */
export const FINISHES = {
  graphite: { body: '#30343b', bodyMetal: 0.4, bodyRough: 0.4, bodyEnv: 1.0, matte: '#262a31', gun: '#3a3e46', trim: '#7d828b' },
  titanium: { body: '#8c929b', bodyMetal: 0.72, bodyRough: 0.4, bodyEnv: 0.62, matte: '#30343b', gun: '#30343b', trim: '#30343b' },
};
export type FinishName = keyof typeof FINISHES;
export let FINISH: (typeof FINISHES)['graphite'] = FINISHES.titanium; // approved 2026-12-06 02:16

/** Site accent for the robot's light parts (Pharos brass/amber instead of the package lime). */
export let ACCENT = '#f2b35b';
export function setRobotAccent(hex: string) {
  ACCENT = hex;
}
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

const RECIPES: Record<string, Recipe> = {
  Graphite: { color: '#30343b', metalness: 0.4, roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.3, envMapIntensity: 1.0, grain: 0.22, specularIntensity: 0.6 },
  GraphiteMatte: { color: '#262a31', metalness: 0.25, roughness: 0.6, clearcoat: 0, envMapIntensity: 0.75, grain: 0.35, specularIntensity: 0.5 },
  Gunmetal: { color: '#3a3e46', metalness: 1, roughness: 0.38, clearcoat: 0, envMapIntensity: 1.0, grain: 0.18, anisotropy: 0.45 },
  Satin: { color: '#7d828b', metalness: 1, roughness: 0.3, clearcoat: 0, envMapIntensity: 0.85, grain: 0.12, anisotropy: 0.6 },
  BlackGlass: { color: '#020304', metalness: 0, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.25, specularIntensity: 1 },
  // the GLB bakes its light parts in lime: recolour them to the site accent instead of shipping green
  Lime: { color: '#000000', metalness: 0, roughness: 0.4, emissive: ACCENT, emissiveIntensity: 1.1, toneMapped: false },
  LimeJoint: { color: '#000000', metalness: 0, roughness: 0.4, emissive: ACCENT, emissiveIntensity: 1.25, toneMapped: false },
};

/** Swap the GLB materials for tuned MeshPhysicalMaterials (shared per material name). */
export function tuneMaterials(root: Object3D) {
  const made = new Map<string, MeshPhysicalMaterial>();
  const RECIPES = recipes();
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh) return;
    const src = (Array.isArray(m.material) ? m.material[0] : m.material) as MeshStandardMaterial & Material;
    const r = src && RECIPES[src.name];
    if (!r) return;
    let mm = made.get(src.name);
    if (!mm) {
      mm = new MeshPhysicalMaterial({ name: src.name });
      mm.color = new Color(r.color ?? '#111');
      mm.metalness = r.metalness ?? 0;
      mm.roughness = r.roughness ?? 0.5;
      mm.clearcoat = r.clearcoat ?? 0;
      mm.clearcoatRoughness = r.clearcoatRoughness ?? 0.3;
      mm.envMapIntensity = r.envMapIntensity ?? 1;
      mm.specularIntensity = r.specularIntensity ?? 1;
      if (r.emissive) {
        mm.emissive = new Color(r.emissive);
        mm.emissiveIntensity = r.emissiveIntensity ?? 1;
        mm.toneMapped = r.toneMapped ?? true;
      }
      if (r.anisotropy) {
        mm.anisotropy = r.anisotropy;
        mm.anisotropyRotation = Math.PI / 2;
      }
      if (r.grain) {
        mm.normalMap = grainNormal();
        mm.normalScale = new Vector2(r.grain, r.grain);
      }
      made.set(src.name, mm);
    }
    m.material = mm;
    m.castShadow = false;
    m.receiveShadow = false;
  });
  return made;
}

/** Dark studio environment for reflections (no HDR download): one large soft top box, two vertical strips, a faint lime kicker. */
export function makeStudioEnvScene(accent = ACCENT) {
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
