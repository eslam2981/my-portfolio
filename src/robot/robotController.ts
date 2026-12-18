/**
 * RobotController v3 — character layer for the "eslam-robot" GLB (three.js / R3F).
 * (Locomotion over the page — roaming, drag/throw/rotate, flips — lives in roam.ts; this file animates the body.)
 *
 * Per-frame layering:
 *   1. idle_float               (base loop, always on)
 *   2. acting / showcase clips  (ADDITIVE over idle, ref = "rest"), cross-faded, weighted random scheduler
 *   3. scroll_exit              (ADDITIVE, scrubbed by hero scroll progress 0..1)
 *   4. procedural character layer:
 *        - non-repeating layered-noise float with banking (pivoting around the body centre)
 *        - look-at chain: eye leads -> head (2nd-order, overshoot) -> body follows with lag
 *        - lean-in when the cursor comes close, small startle on a fast cursor flick
 *        - blinks (incl. doubles) + saccades, breathing chest glow
 *        - damped springs on antennas + arms driven by real head/body acceleration (react to everything)
 *   5. articulated hands (pose library + finger follow-through) and 2-bone arm IK for point / tap / frame
 *   6. FX (world space, all soft + additive): light ribbons, shock rings, volumetric scan beam, hover emitter
 */
import { HoverFx, Ribbon, ScanBeam, ShockRing } from './fx';
import { ArmIK, RobotHand, type HandPose } from './hands';
import {
  AdditiveBlending,
  AnimationAction,
  AnimationClip,
  AnimationMixer,
  AnimationUtils,
  CanvasTexture,
  Color,
  Euler,
  LoopOnce,
  LoopRepeat,
  Material,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Sprite,
  SpriteMaterial,
  Vector3,
} from 'three';

export type RobotMode = 'hero' | 'contact';

/** Calm acting variations (picked at random, weighted). */
export const IDLE_VARIATIONS = [
  'notice',
  'type_review',
  'stretch_arch',
  'shy_wave',
  'happy_spin',
  'antenna_signal',
  'idea',
  'curious_lean',
  'look_around',
] as const;
/** Strong "hero" moves (first load, every ~20–30 s, on click). */
export const SHOWCASE_MOVES = ['boost_flip', 'orbit_spin', 'power_up', 'scan_sweep', 'dash'] as const;

export type RobotGesture =
  | (typeof IDLE_VARIATIONS)[number]
  | (typeof SHOWCASE_MOVES)[number]
  | 'intro_boot'
  | 'wave'
  | 'nod'
  | 'point_form'
  | 'contact_enter';

export interface RobotControllerOptions {
  mode: RobotMode;
  /** Respect prefers-reduced-motion: calmer idle, no showcase/spins, no big entrances. */
  reducedMotion?: boolean;
  /** Seconds between calm variations [min, max]. */
  variationInterval?: [number, number];
  /** Seconds between showcase moves [min, max]. */
  showcaseInterval?: [number, number];
  /** Random scheduler on/off (off for scripted demos). */
  autoVariations?: boolean;
  /** Hero: play the intro_boot entrance on the first frame (default true). */
  intro?: boolean;
  /** Max look angles toward the pointer (degrees). */
  lookRange?: { yaw: number; pitch: number };
  /** Base emissive intensity of the lime parts. */
  glow?: number;
  /** Lime accent (site accent). */
  accent?: string;
  /** Light trails / shockwaves / scan beam / hover emitter. */
  effects?: boolean;
  /** Parent for world-space effects (trails, shock rings, scan beam, hover emitter). Defaults to root.parent. */
  fxParent?: Object3D | null;
}

/** Per-frame drive from the locomotion brain (all optional). Points are in WORLD space. */
export interface RobotDrive {
  handL?: HandPose;
  handR?: HandPose;
  /** Arm IK targets (finger tips), weight 0..1. 'aim' = straight pointing arm. */
  ikL?: { to: Vector3; w: number; mode?: 'reach' | 'aim'; twist?: number } | null;
  ikR?: { to: Vector3; w: number; mode?: 'reach' | 'aim'; twist?: number } | null;
  /** Volumetric scan beam from the eye to a world point. */
  scan?: { to: Vector3; opacity: number; sweep: number; radius: number } | null;
  /** Hover emitter: thrust 0..1, ground pool visibility 0..1, world y of the "ground", pool pulse. */
  thrust?: number;
  ground?: number;
  groundY?: number | null;
  poolPulse?: number;
  /** Being held by the user (surprised eye, loose dangling springs). */
  held?: boolean;
  /** 0..1 extra spring looseness (throws, tumbles). */
  loose?: number;
  /** Look weight multiplier (0 = keep the head straight, e.g. during flips). */
  look?: number;
  /** Extra head pitch in degrees (+ = down), smoothed; e.g. looking down at the laptop screen. */
  headPitch?: number;
  /** Trail strength multiplier override (e.g. force trails during dashes). */
  trail?: number;
  /** Grabbed parts: WORLD-space pull offsets (already spring-filtered + limited by the brain). */
  parts?: { head?: Vector3 | null; armL?: Vector3 | null; armR?: Vector3 | null; antL?: Vector3 | null; antR?: Vector3 | null };
}

export interface RobotFrameInput {
  /** Pointer relative to the robot's head on screen, roughly -1..1 (x right, y up). null = no pointer. */
  pointer: { x: number; y: number } | null;
  /** Hero: 0 at top of the hero, 1 when the hero has scrolled away. */
  scrollProgress?: number;
  drive?: RobotDrive;
}

const D2R = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
const damp = (cur: number, target: number, lambda: number, dt: number) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
const gauss = (t: number, c: number, w: number) => Math.exp(-((t - c) * (t - c)) / (2 * w * w));
const win = (t: number, a: number, b: number, c: number, d: number) => smooth(a, b, t) * (1 - smooth(c, d, t));

/** Smooth 1D value noise (deterministic per seed), sum of octaves, range ~[-1, 1]. */
function makeNoise(seed: number) {
  const r = (i: number) => {
    const x = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
    return (x - Math.floor(x)) * 2 - 1;
  };
  const n1 = (t: number) => {
    const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
    return r(i) * (1 - u) + r(i + 1) * u;
  };
  return (t: number) => 0.62 * n1(t) + 0.28 * n1(t * 2.13 + 17.3) + 0.1 * n1(t * 4.7 + 41.9);
}

/** Second-order dynamics (frequency f Hz, damping z, response r). */
class SecondOrder {
  y: number;
  yd = 0;
  private xp: number;
  private k1: number;
  private k2: number;
  private k3: number;
  constructor(f: number, z: number, r: number, x0 = 0) {
    this.k1 = z / (Math.PI * f);
    this.k2 = 1 / ((TAU * f) ** 2);
    this.k3 = (r * z) / (TAU * f);
    this.y = x0;
    this.xp = x0;
  }
  update(dt: number, x: number) {
    const xd = (x - this.xp) / dt;
    this.xp = x;
    const k2 = Math.max(this.k2, (dt * dt) / 2 + (dt * this.k1) / 2, dt * this.k1); // stable at low fps
    this.y += dt * this.yd;
    this.yd += (dt * (x + this.k3 * xd - this.y - this.k1 * this.yd)) / k2;
    return this.y;
  }
}

/** Damped spring driven toward a target. */
class Spring {
  x = 0;
  v = 0;
  constructor(public hz: number, public zeta: number) {}
  update(dt: number, target: number) {
    const w = TAU * this.hz;
    const steps = Math.ceil(dt / (1 / 240));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      this.v += (w * w * (target - this.x) - 2 * this.zeta * w * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  return new CanvasTexture(c);
}
let haloTex: CanvasTexture | null = null;
const haloTexture = () =>
  (haloTex ??= canvasTex(128, 128, (g) => {
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.18, 'rgba(255,255,255,0.55)');
    grd.addColorStop(0.45, 'rgba(255,255,255,0.12)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
  }));
type GlowKey = 'antL' | 'antR' | 'iris' | 'chest' | 'ring';
interface GlowPart {
  mat: MeshStandardMaterial;
  halo: Sprite;
  haloBase: number;
}
interface Trail {
  src: () => Object3D | null;
  rib: Ribbon;
  alpha: number;
  bodyOffset: boolean;
  last: Vector3 | null;
  speed: number;
}

/** Clip-timed FX cues: shockwaves [time, size] and the scan-fan window [in0, in1, out0, out1]. */
interface Cues {
  shock?: [number, number][];
  scan?: [number, number, number, number];
}
const CUES: Record<string, Cues> = {
  intro_boot: { shock: [[1.36, 1.0]] },
  boost_flip: { shock: [[0.98, 0.8], [2.31, 1.15]] },
  orbit_spin: { shock: [[1.96, 0.75]] },
  power_up: { shock: [[1.22, 1.2], [1.34, 0.8]] },
  dash: { shock: [[0.72, 0.45], [1.96, 0.45]] },
  contact_enter: { shock: [[1.43, 1.0]] },
  scan_sweep: { scan: [0.55, 0.85, 3.15, 3.45] },
  power_up_fist: {},
};

export class RobotController {
  readonly root: Object3D;
  readonly mixer: AnimationMixer;
  readonly mode: RobotMode;
  private opts: Required<Omit<RobotControllerOptions, 'mode'>>;
  private actions = new Map<string, AnimationAction>();
  private idle!: AnimationAction;
  private scrollAction: AnimationAction | null = null;
  private current: AnimationAction | null = null;
  private currentName = '';
  private lastVariation = '';
  private lastShowcase = '';
  private nextVariationAt = 0;
  private nextShowcaseAt = 0;
  private showcaseCycle = 0;
  private helloCount = 0;
  private time = 0;
  private queue: { name: RobotGesture; at: number }[] = [];
  private introStarted = false;
  private introDone = false;
  private bootGlow = 1;
  private listeners = new Set<(e: { type: 'finished'; name: string }) => void>();
  private rig: Object3D | null;
  private body: Object3D | null;
  private head: Object3D | null;
  private eye: Object3D | null;
  private armL: Object3D | null;
  private armR: Object3D | null;
  private foreL: Object3D | null;
  private foreR: Object3D | null;
  private antL: Object3D | null;
  private antR: Object3D | null;
  private antTipL: Object3D | null;
  private antTipR: Object3D | null;
  private hoverRing: Object3D | null;
  private emitter: Object3D | null;
  private handL: RobotHand | null = null;
  private handR: RobotHand | null = null;
  private ikL: ArmIK | null = null;
  private extraPitch = 0;
  private ikR: ArmIK | null = null;
  private ikWL = 0;
  private ikWR = 0;
  private handPrev = { L: new Vector3(), R: new Vector3(), vL: new Vector3(), vR: new Vector3(), ok: false };
  private scanBeam: ScanBeam | null = null;
  private hoverFx: HoverFx | null = null;
  private shockRings: ShockRing[] = [];
  private fxParent: Object3D;
  private worldScale = 1;
  private heldK = 0;
  private looseK = 0;
  private flare = 0;
  private noise = [makeNoise(1), makeNoise(2), makeNoise(3), makeNoise(4), makeNoise(5), makeNoise(6)];
  private headYaw = new SecondOrder(1.7, 0.52, 0);
  private headPitch = new SecondOrder(1.7, 0.55, 0);
  private bodyYaw = new SecondOrder(0.9, 0.6, 0);
  private eyeX = 0;
  private eyeY = 0;
  private sacc = { x: 0, y: 0, next: 1 };
  private blink = { next: 2.5, t: -1, double: false };
  private close = 0;
  private startle = new Spring(2.2, 0.45);
  private startleCool = 0;
  private eyePop = 0;
  private lastPointer: { x: number; y: number } | null = null;
  private antSpr = { Lx: new Spring(2.6, 0.2), Lz: new Spring(2.6, 0.2), Rx: new Spring(2.5, 0.2), Rz: new Spring(2.5, 0.2) };
  private armSpr = { Lx: new Spring(1.8, 0.32), Lz: new Spring(1.8, 0.32), Rx: new Spring(1.7, 0.32), Rz: new Spring(1.7, 0.32) };
  private kin = {
    head: { p: new Vector3(), v: new Vector3(), q: new Quaternion(), ok: false },
    body: { p: new Vector3(), v: new Vector3(), q: new Quaternion(), ok: false },
  };
  private glow = new Map<GlowKey, GlowPart>();
  private jointMats: MeshStandardMaterial[] = [];
  private trails: Trail[] = [];
  private firedCues = new Set<string>();
  private prevActionTime = 0;
  private qTmp = new Quaternion();
  private q2 = new Quaternion();
  private eTmp = new Euler();
  private vTmp = new Vector3();
  private v2 = new Vector3();
  private pivot = new Vector3(0, 1.15, 0);
  /** Rest transforms of every node the procedural layer touches (reset each frame so nothing accumulates,
   *  even when a track was pruned as constant by the optimizer). */
  private restPose: { o: Object3D; p: Vector3; q: Quaternion; s: Vector3 }[] = [];

  constructor(root: Object3D, clips: AnimationClip[], options: RobotControllerOptions) {
    this.root = root;
    this.mode = options.mode;
    this.opts = {
      reducedMotion: false,
      variationInterval: [2, 4],
      showcaseInterval: [10, 15],
      autoVariations: true,
      intro: true,
      lookRange: { yaw: 34, pitch: 18 },
      glow: 0.95,
      accent: '#CEFF00',
      effects: true,
      fxParent: null,
      ...options,
    };
    this.mixer = new AnimationMixer(root);
    const byName = new Map(clips.map((c) => [c.name, c]));
    const rest = byName.get('rest');
    const idle = byName.get('idle_float');
    if (!rest || !idle) throw new Error('eslam-robot.glb: missing rest/idle_float clips');
    this.idle = this.mixer.clipAction(idle);
    this.idle.setLoop(LoopRepeat, Infinity).play();
    if (this.opts.reducedMotion) this.idle.timeScale = 0.6;
    for (const clip of clips) {
      if (clip.name === 'rest' || clip.name === 'idle_float') continue;
      const add = AnimationUtils.makeClipAdditive(clip.clone(), 0, rest, 30);
      const a = this.mixer.clipAction(add);
      a.setLoop(LoopOnce, 1);
      a.clampWhenFinished = false;
      this.actions.set(clip.name, a);
    }
    const sa = this.actions.get('scroll_exit');
    if (sa && this.mode === 'hero') {
      sa.play();
      sa.paused = true;
      sa.setEffectiveWeight(0);
      this.scrollAction = sa;
    }
    this.mixer.addEventListener('finished', (e) => {
      const a = e.action as AnimationAction;
      if (a === this.current) {
        const name = this.currentName;
        this.current = null;
        this.currentName = '';
        this.scheduleNext();
        this.listeners.forEach((l) => l({ type: 'finished', name }));
      }
    });
    const g = (n: string) => root.getObjectByName(n) ?? null;
    this.rig = g('Rig');
    this.body = g('BodyPivot');
    this.head = g('HeadPivot');
    this.eye = g('Eye');
    this.armL = g('ArmL');
    this.armR = g('ArmR');
    this.foreL = g('ForearmL');
    this.foreR = g('ForearmR');
    this.antL = g('AntennaL');
    this.antR = g('AntennaR');
    this.antTipL = g('AntennaNodeL');
    this.antTipR = g('AntennaNodeR');
    this.hoverRing = g('Hover');
    this.emitter = g('EmitterCore');
    const handNodeL = g('HandL'), handNodeR = g('HandR');
    this.handL = new RobotHand(root, 'L');
    this.handR = new RobotHand(root, 'R');
    if (!this.handL.ok) this.handL = null;
    if (!this.handR.ok) this.handR = null;
    if (this.armL && this.foreL && handNodeL) this.ikL = new ArmIK(this.armL, this.foreL, handNodeL, 'L');
    if (this.armR && this.foreR && handNodeR) this.ikR = new ArmIK(this.armR, this.foreR, handNodeR, 'R');
    const touched = [this.rig, this.body, this.head, this.eye, this.armL, this.armR, this.foreL, this.foreR, this.antL, this.antR, handNodeL, handNodeR,
      ...(this.handL?.nodes ?? []), ...(this.handR?.nodes ?? [])];
    for (const o of touched)
      if (o) this.restPose.push({ o, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone() });

    this.fxParent = this.opts.fxParent ?? root.parent ?? root;
    this.setupGlow();
    if (this.opts.effects) this.setupFx();

    if (this.mode === 'contact') root.visible = false;
    this.scheduleNext(1.5);
    this.nextShowcaseAt = this.opts.showcaseInterval[0];
    if (this.mode === 'hero' && this.opts.intro && !this.opts.reducedMotion) {
      this.bootGlow = 0;
      this.play('intro_boot', { fade: 0 });
    }
  }

  on(fn: (e: { type: 'finished'; name: string }) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private setupGlow() {
    const accent = new Color(this.opts.accent);
    const parts: Record<GlowKey, string> = { antL: 'AntennaNodeL', antR: 'AntennaNodeR', iris: 'Iris', chest: 'ChestNode1', ring: 'EmitterCore' };
    const haloSize: Record<GlowKey, number> = { antL: 0.2, antR: 0.2, iris: 0.26, chest: 0.14, ring: 0.26 };
    const haloOpacity: Record<GlowKey, number> = { antL: 0.42, antR: 0.42, iris: 0.2, chest: 0.32, ring: 0.5 };
    // hand / wrist joint lights: subtle, share one material
    const jointMat = new Map<Material, MeshStandardMaterial>();
    this.root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      const src = (Array.isArray(m.material) ? m.material[0] : m.material) as MeshStandardMaterial;
      if (!src || src.name !== 'LimeJoint') return;
      let mm = jointMat.get(src);
      if (!mm) {
        mm = src.clone();
        mm.color = new Color('#000000');
        mm.emissive = accent.clone();
        mm.emissiveIntensity = 1.25;
        mm.toneMapped = false;
        jointMat.set(src, mm);
        this.jointMats.push(mm);
      }
      m.material = mm;
    });
    (Object.keys(parts) as GlowKey[]).forEach((key) => {
      const mesh = this.root.getObjectByName(parts[key]) as Mesh | undefined;
      if (!mesh || !mesh.isMesh) return;
      const src = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as Material;
      const mat = (src as MeshStandardMaterial).clone();
      mat.emissive = accent.clone();
      mat.color = new Color('#000000');
      mat.emissiveIntensity = this.opts.glow;
      mat.toneMapped = false;
      mesh.material = mat;
      const halo = new Sprite(
        new SpriteMaterial({ map: haloTexture(), color: accent, blending: AdditiveBlending, transparent: true, depthWrite: false, opacity: haloOpacity[key], toneMapped: false }),
      );
      this.root.updateMatrixWorld(true);
      const ws = mesh.getWorldScale(new Vector3());
      const rootScale = this.root.getWorldScale(new Vector3());
      halo.scale.setScalar(haloSize[key] / Math.max(1e-6, ws.x / rootScale.x));
      halo.renderOrder = 10;
      halo.raycast = () => {};
      mesh.add(halo);
      mesh.geometry.computeBoundingSphere();
      if (mesh.geometry.boundingSphere) halo.position.copy(mesh.geometry.boundingSphere.center);
      this.glow.set(key, { mat, halo, haloBase: haloOpacity[key] });
    });
  }

  private setupFx() {
    const accent = new Color(this.opts.accent);
    const P = this.fxParent;
    const mk = (src: () => Object3D | null, wh: number, wt: number, alpha: number, life: number, bodyOffset = false) => {
      const rib = new Ribbon(accent, 40, wh, wt, life);
      P.add(rib.mesh);
      this.trails.push({ src, rib, alpha, bodyOffset, last: null, speed: 0 });
    };
    mk(() => this.body, 0.5, 0.04, 0.32, 0.36, true);
    mk(() => this.antTipL, 0.06, 0.01, 0.9, 0.3);
    mk(() => this.antTipR, 0.06, 0.01, 0.9, 0.3);
    mk(() => this.root.getObjectByName('IndexSeg2R') ?? null, 0.05, 0.008, 0.0, 0.5); // hand light pen (underline / circle)
    for (let i = 0; i < 3; i++) {
      const r = new ShockRing(accent);
      P.add(r.mesh);
      this.shockRings.push(r);
    }
    this.scanBeam = new ScanBeam(accent);
    P.add(this.scanBeam.group);
    this.hoverFx = new HoverFx(accent);
    this.hoverFx.attach(P);
  }

  /** Light pen on the right index finger (0..1), used by underline / circle beats. */
  pen = 0;
  /** The locomotion brain can pause the random acting scheduler (e.g. during flights / visits). */
  autoOn = true;
  /** Showcase moves allowed by the brain right now (they travel; the brain disables them mid-visit). */
  showcaseOn = true;

  private scheduleNext(delay?: number) {
    const [a, b] = this.opts.variationInterval;
    this.nextVariationAt = this.time + (delay ?? a + Math.random() * (b - a));
  }

  private isShowcase(name: string) {
    return (SHOWCASE_MOVES as readonly string[]).includes(name) || name === 'intro_boot';
  }

  /** Play a gesture now (cross-fades from the current one). */
  play(name: RobotGesture, { fade = 0.3 }: { fade?: number } = {}) {
    const a = this.actions.get(name);
    if (!a) return;
    if (this.opts.reducedMotion && (this.isShowcase(name) || name === 'happy_spin' || name === 'stretch_arch')) return;
    if (this.current && this.current !== a) this.current.fadeOut(fade);
    a.reset();
    a.setEffectiveWeight(1);
    if (fade > 0) a.fadeIn(this.current ? fade : Math.min(fade, 0.15));
    a.play();
    this.current = a;
    this.currentName = name;
    this.prevActionTime = 0;
    this.firedCues.clear();
    if ((IDLE_VARIATIONS as readonly string[]).includes(name)) this.lastVariation = name;
    if (this.isShowcase(name)) {
      this.lastShowcase = name;
      const [s0, s1] = this.opts.showcaseInterval;
      this.nextShowcaseAt = this.time + s0 + Math.random() * (s1 - s0);
    }
  }

  /** Queue a gesture relative to now (seconds). */
  later(name: RobotGesture, inSeconds: number) {
    this.queue.push({ name, at: this.time + inSeconds });
  }

  get busy() {
    return !!this.current;
  }
  get gesture() {
    return this.currentName;
  }

  /** Hover: shy wave first, then a full wave. Ignored during showcase moves / entrances. */
  wave() {
    const n = this.currentName;
    if (n === 'wave' || n === 'shy_wave' || n === 'contact_enter' || this.isShowcase(n)) return;
    this.play(this.helloCount++ % 2 === 0 ? 'shy_wave' : 'wave', { fade: 0.25 });
  }

  /** Click: cycles through the showcase moves. */
  showcase() {
    const cur = this.current;
    if (this.currentName === 'contact_enter' || (cur && this.isShowcase(this.currentName) && cur.time < cur.getClip().duration * 0.75)) return;
    if (this.opts.reducedMotion) return this.play('nod');
    const order = ['boost_flip', 'power_up', 'orbit_spin', 'scan_sweep', 'dash'] as const;
    this.play(order[this.showcaseCycle++ % order.length], { fade: 0.25 });
  }

  /** Random calm variation (weighted, never twice in a row). */
  randomVariation() {
    const pool: [RobotGesture, number][] = [
      ['look_around', 2.6], ['notice', 2.4], ['curious_lean', 2.2], ['antenna_signal', 2.0], ['type_review', 2.0],
      ['idea', 1.8], ['shy_wave', 1.4], ['stretch_arch', 1.3], ['happy_spin', 1.0],
    ];
    if (this.mode === 'contact') pool.push(['point_form', 2.4], ['nod', 1.0]);
    const options = pool.filter(([n]) => n !== this.lastVariation && !(this.opts.reducedMotion && (n === 'happy_spin' || n === 'stretch_arch')));
    let r = Math.random() * options.reduce((s, [, w]) => s + w, 0);
    for (const [n, w] of options) if ((r -= w) <= 0) return this.play(n);
  }

  /** Random showcase move (weighted, never twice in a row). */
  randomShowcase() {
    const pool: [RobotGesture, number][] = [['power_up', 1.2], ['orbit_spin', 1.1], ['boost_flip', 1.0], ['scan_sweep', 1.0], ['dash', 0.8]];
    const options = pool.filter(([n]) => n !== this.lastShowcase);
    let r = Math.random() * options.reduce((s, [, w]) => s + w, 0);
    for (const [n, w] of options) if ((r -= w) <= 0) return this.play(n, { fade: 0.3 });
  }

  /** Contact section: spiral arrival + landing, point at the form, nod. Call once when visible. */
  playIntro() {
    if (this.introStarted) return;
    this.introStarted = true;
    this.root.visible = true;
    if (this.opts.reducedMotion) {
      this.introDone = true;
      this.play('nod');
      return;
    }
    this.play('contact_enter', { fade: 0 });
    const off = this.on(({ name }) => {
      if (name === 'contact_enter') {
        this.play('point_form', { fade: 0.2 });
        this.later('nod', 1.55);
      } else if (name === 'nod' || name === 'point_form') {
        this.introDone = true;
        off();
      }
    });
  }

  update(dt: number, input: RobotFrameInput) {
    dt = Math.min(Math.max(dt, 1e-4), 1 / 20);
    this.time += dt;
    const p = this.mode === 'hero' ? clamp(input.scrollProgress ?? 0, 0, 1) : 0;
    const drive: RobotDrive = input.drive ?? {};
    this.heldK = damp(this.heldK, drive.held ? 1 : 0, drive.held ? 10 : 3, dt);
    this.looseK = damp(this.looseK, drive.loose ?? 0, 6, dt);

    for (let i = this.queue.length - 1; i >= 0; i--) {
      if (this.time >= this.queue[i].at) {
        const { name } = this.queue[i];
        this.queue.splice(i, 1);
        this.play(name, { fade: 0.3 });
      }
    }
    const canVary = this.opts.autoVariations && this.autoOn && !this.opts.reducedMotion && !this.current && p < 0.02 && (this.mode === 'hero' || this.introDone);
    if (canVary && this.time >= this.nextVariationAt) {
      if (this.mode === 'hero' && this.showcaseOn && this.time >= this.nextShowcaseAt) this.randomShowcase();
      else this.randomVariation();
    }
    if (p > 0.02 && this.current && this.currentName !== 'wave') {
      this.current.fadeOut(0.3);
      this.current = null;
      this.currentName = '';
      this.scheduleNext(2.5);
    }
    if (this.scrollAction) {
      this.scrollAction.setEffectiveWeight(p > 0 && !this.opts.reducedMotion ? 1 : 0);
      this.scrollAction.time = p * this.scrollAction.getClip().duration;
    }

    for (const r of this.restPose) {
      r.o.position.copy(r.p);
      r.o.quaternion.copy(r.q);
      r.o.scale.copy(r.s);
    }
    this.mixer.update(dt);

    const gName = this.currentName;
    const gT = this.current ? this.current.time : 0;
    const show = this.isShowcase(gName) || gName === 'contact_enter';
    const calm = (1 - Math.min(1, p * 2)) * (show ? 0.25 : 1);

    // pointer analysis
    const ptr = input.pointer;
    let pSpeed = 0;
    if (ptr && this.lastPointer) pSpeed = Math.hypot(ptr.x - this.lastPointer.x, ptr.y - this.lastPointer.y) / dt;
    this.lastPointer = ptr ? { x: ptr.x, y: ptr.y } : null;
    const dist = ptr ? Math.hypot(ptr.x, ptr.y * 1.2) : 9;
    this.close = damp(this.close, ptr ? (1 - smooth(0.12, 0.5, dist)) * calm : 0, 3, dt);
    this.startleCool -= dt;
    if (ptr && pSpeed > 7 && dist < 0.9 && this.startleCool <= 0 && !show && !this.opts.reducedMotion) {
      this.startle.v += 9;
      this.eyePop = 1;
      this.startleCool = 2.5;
      this.antSpr.Lz.v += 120;
      this.antSpr.Rz.v -= 120;
      this.blink.t = 0;
      this.blink.double = false;
    }
    const st = this.startle.update(dt, 0);
    this.eyePop = damp(this.eyePop, 0, 4, dt);

    // look chain: eye leads, head (2nd order, overshoot), body follows the head with lag
    const { yaw: yr, pitch: pr } = this.opts.lookRange;
    const lookW = calm * (gName === 'contact_enter' ? 0 : 1) * (drive.look ?? 1);
    const tx = ptr ? clamp(ptr.x, -1.2, 1.2) : 0;
    const ty = ptr ? clamp(ptr.y, -1.2, 1.2) : 0;
    const tYaw = tx * yr * lookW, tPitch = -ty * pr * lookW;
    const hy = this.headYaw.update(dt, tYaw * 0.72);
    const hp = this.headPitch.update(dt, tPitch * 0.8);
    const by = this.bodyYaw.update(dt, hy * 0.42);
    this.extraPitch = damp(this.extraPitch, drive.headPitch ?? 0, 5, dt);

    // non-repeating noise float + banking, pivoting around the body centre
    const n = this.noise, t = this.time * 0.23;
    const fw = (this.opts.reducedMotion ? 0.5 : 1) * (show ? 0.35 : 1) * (1 - Math.min(1, p * 1.5));
    const nx = n[0](t) * 0.022 * fw, ny = n[1](t * 1.3) * 0.022 * fw, nz = n[2](t * 0.9) * 0.014 * fw;
    const bank = (-(n[0](t + 0.05) - n[0](t - 0.05)) / 0.1) * 0.4 * fw;
    const nrx = n[3](t * 1.1) * 1.2 * fw + 7 * this.close - 6 * st;
    const nrz = n[4](t) * 0.9 * fw + bank;
    const nry = n[5](t * 0.7) * 3 * fw;
    if (this.rig) {
      this.eTmp.set(nrx * D2R, (nry + by * 0.25) * D2R, nrz * D2R, 'YXZ');
      this.qTmp.setFromEuler(this.eTmp);
      this.vTmp.copy(this.pivot).applyQuaternion(this.qTmp);
      this.rig.position.x += nx + (this.pivot.x - this.vTmp.x);
      this.rig.position.y += ny + (this.pivot.y - this.vTmp.y) + 0.04 * st;
      this.rig.position.z += nz + (this.pivot.z - this.vTmp.z) + 0.07 * this.close;
      this.rig.quaternion.multiply(this.qTmp);
    }
    if (this.body) {
      this.eTmp.set((hp * 0.12 + 3 * this.close - 4 * st) * D2R, by * D2R, 0, 'YXZ');
      this.body.quaternion.multiply(this.qTmp.setFromEuler(this.eTmp));
    }
    if (this.head) {
      // the head rides on the body: subtract the body's share so the head lands on the target
      this.eTmp.set((hp * 0.88 + this.extraPitch) * D2R, (hy - by) * D2R, -hy * 0.06 * D2R, 'YXZ');
      this.head.quaternion.multiply(this.qTmp.setFromEuler(this.eTmp));
    }
    // eye: leads, saccades, blinks
    if (this.eye) {
      this.sacc.next -= dt;
      if (this.sacc.next <= 0) {
        this.sacc.x = (Math.random() * 2 - 1) * 0.004;
        this.sacc.y = (Math.random() * 2 - 1) * 0.003;
        this.sacc.next = 0.5 + Math.random() * 1.8;
      }
      this.eyeX = damp(this.eyeX, (tYaw / yr) * 0.012 + this.sacc.x * calm, 22, dt);
      this.eyeY = damp(this.eyeY, (-tPitch / pr) * 0.008 + this.sacc.y * calm, 22, dt);
      this.eye.position.x += this.eyeX;
      this.eye.position.y += this.eyeY;
      this.blink.next -= dt;
      if (this.blink.next <= 0 && this.blink.t < 0 && !show) {
        this.blink.t = 0;
        this.blink.double = Math.random() < 0.22;
        this.blink.next = 2.2 + Math.random() * 4.2;
      }
      let b = 0;
      if (this.blink.t >= 0) {
        this.blink.t += dt;
        const bt = this.blink.t;
        const one = (x: number) => (x < 0 ? 0 : x < 0.06 ? x / 0.06 : x < 0.18 ? 1 - (x - 0.06) / 0.12 : 0);
        b = Math.max(one(bt), this.blink.double ? one(bt - 0.22) : 0);
        if (bt > (this.blink.double ? 0.42 : 0.2)) this.blink.t = -1;
      }
      const s = 1 + 0.12 * this.close + 0.25 * this.eyePop;
      this.eye.scale.x *= s;
      this.eye.scale.y *= s * (1 - 0.88 * b);
    }

    // springs driven by real kinematics (antennas <- head, arms <- body)
    this.root.updateMatrixWorld(true);
    const headK = this.kinematics('head', this.head, dt);
    const bodyK = this.kinematics('body', this.body, dt);
    const sp = (this.opts.reducedMotion ? 0.5 : 1) * (1 + 1.1 * this.looseK + 0.9 * this.heldK);
    const lim = 1 + 1.3 * this.looseK + 1.0 * this.heldK;
    if (this.antL && this.antR && headK) {
      const { a, w } = headK;
      const lz = this.antSpr.Lz.update(dt, clamp((-a.x * 1.6 + a.y * 1.4 - w.z * 6) * sp, -26 * lim, 26 * lim));
      const rz = this.antSpr.Rz.update(dt, clamp((-a.x * 1.6 - a.y * 1.4 - w.z * 6) * sp, -26 * lim, 26 * lim));
      const lx = this.antSpr.Lx.update(dt, clamp((a.z * 1.6 + w.x * 5) * sp, -20 * lim, 20 * lim));
      const rx = this.antSpr.Rx.update(dt, clamp((a.z * 1.6 + w.x * 5) * sp, -20 * lim, 20 * lim));
      this.antL.quaternion.multiply(this.qTmp.setFromEuler(this.eTmp.set(lx * D2R, 0, lz * D2R, 'YXZ')));
      this.antR.quaternion.multiply(this.qTmp.setFromEuler(this.eTmp.set(rx * D2R, 0, rz * D2R, 'YXZ')));
    }
    if (this.armL && this.armR && bodyK) {
      const { a, w } = bodyK;
      const flare = Math.min(30, w.y * w.y * 1.2);
      const lz = this.armSpr.Lz.update(dt, clamp((-a.x * 2.2 - flare) * sp, -30 * lim, 30 * lim));
      const rz = this.armSpr.Rz.update(dt, clamp((-a.x * 2.2 + flare) * sp, -30 * lim, 30 * lim));
      const lx = this.armSpr.Lx.update(dt, clamp((a.z * 2.2 + a.y * 0.9) * sp, -24 * lim, 24 * lim));
      const rx = this.armSpr.Rx.update(dt, clamp((a.z * 2.2 + a.y * 0.9) * sp, -24 * lim, 24 * lim));
      this.armL.quaternion.multiply(this.qTmp.setFromEuler(this.eTmp.set(lx * D2R, 0, lz * D2R, 'YXZ')));
      this.armR.quaternion.multiply(this.qTmp.setFromEuler(this.eTmp.set(rx * D2R, 0, rz * D2R, 'YXZ')));
      if (this.foreL && this.foreR) {
        this.foreL.quaternion.multiply(this.qTmp.setFromEuler(this.eTmp.set(-Math.abs(lx) * 0.5 * D2R, 0, lz * 0.35 * D2R, 'YXZ')));
        this.foreR.quaternion.multiply(this.qTmp.setFromEuler(this.eTmp.set(-Math.abs(rx) * 0.5 * D2R, 0, rz * 0.35 * D2R, 'YXZ')));
      }
    }

    if (drive.parts) this.applyParts(drive.parts);
    this.updateHands(dt, drive, gName, gT);
    this.updateGlow(dt, p, gName, gT);
    if (this.opts.effects) {
      this.root.updateMatrixWorld(true);
      this.updateFx(dt, gName, gT, p, drive);
    }
    this.prevActionTime = gT;
  }

  /** Grab / startle reaction (called by the brain on pick-up or impacts). */
  surprise(strength = 1) {
    this.startle.v += 9 * strength;
    this.eyePop = Math.min(1.4, this.eyePop + strength);
    this.antSpr.Lz.v += 150 * strength;
    this.antSpr.Rz.v -= 150 * strength;
    this.armSpr.Lz.v += 90 * strength;
    this.armSpr.Rz.v -= 90 * strength;
    this.blink.t = -1;
  }
  /** Lime flare on the emitter + a soft shock ring (landing, recovery, tap). */
  burst(size = 1) {
    this.flare = Math.max(this.flare, 1);
    this.fireShock(size);
  }

  /** Default hand shapes per clip (the brain can override every frame). */
  private clipHands(g: string, t: number): [HandPose, HandPose] {
    switch (g) {
      case 'wave':
      case 'shy_wave':
        return ['relax', 'open'];
      case 'power_up':
        return t > 0.45 && t < 2.8 ? ['fist', 'fist'] : ['claw', 'claw'];
      case 'idea':
        return t > 0.9 && t < 2.2 ? ['relax', 'point'] : ['relax', 'relax'];
      case 'type_review':
        return ['tap', 'tap'];
      case 'point_form':
        return ['point', 'relax'];
      case 'boost_flip':
      case 'orbit_spin':
      case 'dash':
        return ['spread', 'spread'];
      case 'stretch_arch':
        return ['spread', 'spread'];
      case 'happy_spin':
        return ['open', 'open'];
      case 'intro_boot':
        return t < 1.3 ? ['fist', 'fist'] : ['relax', 'relax'];
      default:
        return ['relax', 'relax'];
    }
  }

  private updateHands(dt: number, d: RobotDrive, g: string, t: number) {
    this.root.updateMatrixWorld(true);
    const ws = Math.max(1e-6, this.root.getWorldScale(this.v2).x);
    const arm = (ik: ArmIK | null, req: RobotDrive['ikL'], side: 'L' | 'R') => {
      if (!ik) return;
      const key = side === 'L' ? 'ikWL' : 'ikWR';
      const w = damp(this[key], req ? req.w : 0, req ? 7 : 5, dt);
      this[key] = w;
      if (req) (side === 'L' ? this.lastIkL : this.lastIkR).copy(req.to);
      const tgtW = side === 'L' ? this.lastIkL : this.lastIkR;
      const armNode = side === 'L' ? this.armL : this.armR;
      if (w > 0.002 && armNode?.parent) {
        const local = armNode.parent.worldToLocal(this.vTmp.copy(tgtW));
        ik.solve(local, w, req?.mode ?? 'reach', req?.twist ?? 0);
        ik.straightenWrist(w * 0.75);
      }
    };
    arm(this.ikL, d.ikL, 'L');
    arm(this.ikR, d.ikR, 'R');
    this.resolveArmCollisions();
    const [cl, cr] = this.clipHands(g, t);
    const held = this.heldK > 0.5;
    this.handL?.setPose(d.handL ?? (held ? 'spread' : cl));
    this.handR?.setPose(d.handR ?? (held ? 'spread' : cr));
    if (this.mode === 'hero' && g === 'intro_boot') {
      const b = clamp((t - 1.5) / 1.4, -1, 1);
      if (this.handL) this.handL.boot = b >= 0 && b < 1 ? b : -1;
      if (this.handR) this.handR.boot = b >= 0 && b < 1 ? clamp(b - 0.08, 0, 1) : -1;
    } else {
      if (this.handL) this.handL.boot = -1;
      if (this.handR) this.handR.boot = -1;
    }
    // finger follow-through from the real hand acceleration
    this.root.updateMatrixWorld(true);
    const hp = this.handPrev;
    const hl = this.root.getObjectByName('HandL'), hr = this.root.getObjectByName('HandR');
    let aL = 0, aR = 0;
    if (hl && hr) {
      const pl = hl.getWorldPosition(new Vector3()).divideScalar(ws), pr = hr.getWorldPosition(new Vector3()).divideScalar(ws);
      if (hp.ok) {
        const vl = pl.clone().sub(hp.L).divideScalar(dt), vr = pr.clone().sub(hp.R).divideScalar(dt);
        aL = vl.distanceTo(hp.vL) / dt;
        aR = vr.distanceTo(hp.vR) / dt;
        hp.vL.lerp(vl, 0.5);
        hp.vR.lerp(vr, 0.5);
      }
      hp.L.copy(pl);
      hp.R.copy(pr);
      hp.ok = true;
    }
    this.handL?.update(dt, Math.min(aL, 60), this.time);
    this.handR?.update(dt, Math.min(aR, 60), this.time);
  }

  /**
   * Self-collision guard: hands/arms may touch the head or torso surface but
   * never pass through them. The head and torso are approximated as ellipsoids
   * (in BodyPivot space, inflated by roughly a limb radius); if an elbow,
   * wrist or fingertip ends up inside one after the clip + IK pose, the whole
   * arm is rotated about the shoulder just enough to rest on the surface.
   * This runs every frame, so clip gestures, IK reaches, typing and the
   * laptop push all get the same surface-contact behaviour.
   */
  private resolveArmCollisions() {
    const parent = this.armL?.parent ?? this.armR?.parent;
    if (!parent || !this.head) return;
    const volumes = [
      // head sphere (centre follows the animated HeadPivot)
      { c: this.head.position.clone().add(new Vector3(0, 0.02, 0)), r: new Vector3(0.38, 0.4, 0.38) },
      // torso egg
      { c: new Vector3(0, -0.2, 0), r: new Vector3(0.44, 0.54, 0.38) },
    ];
    const sides: [Object3D | null, Object3D | null, string][] = [
      [this.armL, this.foreL, 'L'],
      [this.armR, this.foreR, 'R'],
    ];
    for (const [armNode, foreNode, side] of sides) {
      if (!armNode || !foreNode) continue;
      const handNode = this.root.getObjectByName('Hand' + side);
      const tipNode = this.root.getObjectByName('Index2' + side);
      for (let iter = 0; iter < 6; iter++) {
        this.root.updateMatrixWorld(true);
        const toLocal = (o: Object3D) => parent.worldToLocal(o.getWorldPosition(new Vector3()));
        const shoulder = armNode.position.clone();
        const elbow = toLocal(foreNode);
        const pts: Vector3[] = [shoulder.clone().lerp(elbow, 0.55), elbow];
        if (handNode) {
          const wrist = toLocal(handNode);
          pts.push(elbow.clone().lerp(wrist, 0.55), wrist);
        }
        if (tipNode) {
          const tip = toLocal(tipNode);
          pts.push(tip);
          // fingertip extends past the last joint — guard that point too
          const baseNode = this.root.getObjectByName('Index1' + side);
          if (baseNode) pts.push(tip.clone().add(tip.clone().sub(toLocal(baseNode)).multiplyScalar(0.7)));
        }
        let corrected = false;
        for (const pt of pts) {
          for (const vol of volumes) {
            const rel = pt.clone().sub(vol.c);
            const q = new Vector3(rel.x / vol.r.x, rel.y / vol.r.y, rel.z / vol.r.z);
            const d = q.length();
            if (d >= 1.02 || d < 1e-6) continue;
            // outward ellipsoid normal at the point
            const n = new Vector3(rel.x / (vol.r.x * vol.r.x), rel.y / (vol.r.y * vol.r.y), rel.z / (vol.r.z * vol.r.z)).normalize();
            const lever = pt.clone().sub(shoulder);
            const leverLen = Math.max(0.12, lever.length());
            const axis = lever.clone().cross(n);
            if (axis.lengthSq() < 1e-8) continue;
            axis.normalize();
            // rotate about the shoulder until the point rests on the surface
            const depth = (1.02 - d) * Math.min(vol.r.x, vol.r.y, vol.r.z);
            const angle = Math.min(0.35, depth / leverLen);
            armNode.quaternion.premultiply(new Quaternion().setFromAxisAngle(axis, angle));
            corrected = true;
          }
        }
        if (!corrected) break;
      }
    }
    this.root.updateMatrixWorld(true);
  }

  private pA = new Vector3();
  private pB = new Vector3();
  private pC = new Vector3();
  private pQ = new Quaternion();
  private pQ2 = new Quaternion();
  /** translate a node by a world offset (floating parts: head, arms) */
  private pullTranslate(o: Object3D | null, off: Vector3 | null | undefined) {
    if (!o || !o.parent || !off || off.lengthSq() < 1e-10) return;
    o.getWorldPosition(this.pA);
    this.pB.copy(this.pA).add(off);
    o.parent.worldToLocal(this.pA);
    o.parent.worldToLocal(this.pB);
    o.position.add(this.pB.sub(this.pA));
  }
  /** rotate a node so its tip follows a world offset (antennas), angle-limited */
  private pullAim(o: Object3D | null, tip: Object3D | null, off: Vector3 | null | undefined, maxAng = 1.0) {
    if (!o || !tip || !o.parent || !off || off.lengthSq() < 1e-10) return;
    o.getWorldPosition(this.pA);
    tip.getWorldPosition(this.pB);
    const d0 = this.pC.copy(this.pB).sub(this.pA).normalize();
    const d1 = this.pB.add(off).sub(this.pA).normalize();
    this.pQ.setFromUnitVectors(d0, d1);
    const ang = 2 * Math.acos(Math.min(1, Math.abs(this.pQ.w)));
    if (ang > maxAng) this.pQ.slerp(this.pQ2.identity(), 1 - maxAng / ang);
    o.getWorldQuaternion(this.pQ2);
    this.pQ.multiply(this.pQ2); // new world rotation
    o.parent.getWorldQuaternion(this.pQ2).invert();
    o.quaternion.copy(this.pQ2.multiply(this.pQ));
  }
  private applyParts(p: NonNullable<RobotDrive['parts']>) {
    this.root.updateMatrixWorld(true);
    this.pullTranslate(this.head, p.head);
    this.pullTranslate(this.armL, p.armL);
    this.pullTranslate(this.armR, p.armR);
    this.pullAim(this.antL, this.antTipL, p.antL, 1.05);
    this.pullAim(this.antR, this.antTipR, p.antR, 1.05);
    this.root.updateMatrixWorld(true);
  }
  private lastIkL = new Vector3();
  private lastIkR = new Vector3();

  /** World linear acceleration + angular velocity of a node, expressed in the node's own frame (m/s², rad/s). */
  private kinematics(key: 'head' | 'body', o: Object3D | null, dt: number) {
    if (!o) return null;
    const k = this.kin[key];
    const rs = Math.max(1e-6, this.root.getWorldScale(this.v2).x);
    o.getWorldPosition(this.vTmp).divideScalar(rs);
    o.getWorldQuaternion(this.q2);
    if (!k.ok) {
      k.p.copy(this.vTmp);
      k.v.set(0, 0, 0);
      k.q.copy(this.q2);
      k.ok = true;
      return null;
    }
    const v = this.vTmp.clone().sub(k.p).divideScalar(dt);
    const a = v.clone().sub(k.v).divideScalar(dt);
    k.p.copy(this.vTmp);
    k.v.lerp(v, 0.6);
    const dq = this.q2.clone().multiply(k.q.clone().invert());
    if (dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w);
    const ang = 2 * Math.acos(clamp(dq.w, -1, 1));
    const sn = Math.sqrt(Math.max(1e-9, 1 - dq.w * dq.w));
    const w = new Vector3(dq.x / sn, dq.y / sn, dq.z / sn).multiplyScalar(ang / dt);
    k.q.copy(this.q2);
    const inv = this.q2.clone().invert();
    a.applyQuaternion(inv).clampLength(0, 40);
    w.applyQuaternion(inv).clampLength(0, 25);
    return { a, w };
  }

  private updateGlow(dt: number, p: number, g: string, t: number) {
    const tt = this.time;
    if (g === 'intro_boot') {
      const flick = t < 0.9 ? (t < 0.45 ? 0.15 : Math.sin(t * 41) > -0.2 ? 1 : 0.25) : 1;
      this.bootGlow = (0.1 + 0.9 * smooth(0.35, 1.5, t)) * flick;
    } else this.bootGlow = damp(this.bootGlow, 1, 6, dt);
    const breathe = 1 + 0.07 * Math.sin(tt * 1.5);
    const tg: Record<GlowKey, number> = {
      antL: 1,
      antR: 1,
      iris: breathe,
      chest: 1 + 0.22 * (0.5 + 0.5 * Math.sin(tt * 1.15 + 1)) * (0.7 + 0.3 * this.noise[2](tt * 0.4)),
      ring: 1 + 0.12 * Math.sin(tt * 2.513),
    };
    switch (g) {
      case 'intro_boot':
        tg.ring += 2.2 * gauss(t, 1.4, 0.15);
        tg.iris += 1.4 * gauss(t, 0.62, 0.08) + 1.0 * gauss(t, 1.62, 0.2);
        tg.antL += 1.6 * gauss(t, 1.5, 0.15);
        tg.antR += 1.6 * gauss(t, 1.56, 0.15);
        break;
      case 'boost_flip':
        tg.ring += 1.6 * win(t, 0.2, 0.55, 0.9, 1.05) + 2.5 * gauss(t, 0.98, 0.07) + 2.5 * gauss(t, 2.32, 0.1);
        tg.iris += 0.6 * win(t, 1.0, 1.1, 2.2, 2.4);
        break;
      case 'orbit_spin':
        tg.ring += 1.4 * win(t, 1.0, 1.2, 1.8, 2.0) + 2.0 * gauss(t, 1.96, 0.1);
        tg.antL += 1.2 * win(t, 1.0, 1.2, 1.8, 2.0);
        tg.antR += 1.2 * win(t, 1.0, 1.2, 1.8, 2.0);
        break;
      case 'power_up': {
        const off = 1 - smooth(2.4, 3.2, t);
        tg.antL += 2.0 * smooth(0.25, 0.35, t) * off;
        tg.antR += 2.0 * smooth(0.4, 0.5, t) * off;
        tg.chest += 2.2 * smooth(0.58, 0.68, t) * off;
        tg.iris += 1.8 * smooth(0.78, 0.9, t) * off;
        tg.ring += 1.6 * smooth(0.92, 1.02, t) * off + 3.0 * gauss(t, 1.22, 0.08);
        break;
      }
      case 'scan_sweep':
        tg.iris += 1.6 * win(t, 0.4, 0.6, 3.2, 3.5);
        break;
      case 'dash':
        tg.ring += 1.4 * (gauss(t, 0.66, 0.1) + gauss(t, 1.9, 0.1));
        break;
      case 'antenna_signal':
        tg.antL += 1.6 * (gauss(t, 0.55, 0.06) + gauss(t, 1.45, 0.06));
        tg.antR += 1.6 * (gauss(t, 1.0, 0.06) + gauss(t, 1.9, 0.06));
        tg.iris += 1.2 * gauss(t, 2.05, 0.1);
        tg.chest += 1.4 * gauss(t, 2.1, 0.12);
        tg.ring += 1.0 * gauss(t, 2.15, 0.15);
        break;
      case 'idea':
        tg.antL += 2.2 * win(t, 1.0, 1.08, 1.6, 2.2);
        tg.antR += 2.2 * win(t, 1.0, 1.08, 1.6, 2.2);
        tg.iris += 1.0 * gauss(t, 1.1, 0.12);
        break;
      case 'type_review':
        tg.chest += 1.0 * (0.5 + 0.5 * Math.sin(t * 24)) * win(t, 0.7, 0.8, 2.3, 2.5);
        tg.iris += 0.6 * gauss(t, 4.5, 0.15);
        break;
      case 'happy_spin':
        tg.ring += 1.2 * gauss(t, 1.4, 0.6);
        break;
      case 'stretch_arch':
        tg.antL += 0.8 * gauss(t, 1.4, 0.35);
        tg.antR += 0.8 * gauss(t, 1.5, 0.35);
        break;
      case 'shy_wave':
      case 'wave':
        tg.iris += 0.6 * gauss(t, 1.0, 0.4);
        break;
      case 'curious_lean':
        tg.iris += 0.8 * gauss(t, 1.3, 0.5);
        break;
      case 'notice':
        tg.iris += 0.7 * gauss(t, 0.3, 0.12);
        break;
      case 'contact_enter':
        tg.ring += 2.6 * gauss(t, 1.44, 0.12) + 0.8 * (1 - Math.min(1, t / 1.2));
        break;
      case 'point_form':
        tg.chest += 1.4 * gauss(t, 0.6, 0.15);
        tg.iris += 0.6 * gauss(t, 1.5, 0.25);
        break;
      case 'nod':
        tg.iris += 0.5 * gauss(t, 0.35, 0.15);
        break;
    }
    tg.iris += 0.6 * this.eyePop + 0.3 * this.close;
    this.flare = damp(this.flare, 0, 2.2, dt);
    tg.ring += 2.2 * this.flare;
    for (const m of this.jointMats) m.emissiveIntensity = (0.9 + 0.5 * this.heldK + 0.8 * this.flare) * (0.15 + 0.85 * this.bootGlow);
    if (p > 0) tg.ring += 2.0 * Math.min(1, p * 1.5);
    const boot = this.bootGlow;
    this.glow.forEach((part, key) => {
      const v = tg[key];
      part.mat.emissiveIntensity = this.opts.glow * (0.12 + 0.88 * boot) * (0.75 + 0.25 * Math.min(v, 2.4));
      (part.halo.material as SpriteMaterial).opacity = Math.min(1, part.haloBase * boot * (0.55 + 0.45 * v));
    });
  }

  private updateFx(dt: number, g: string, t: number, p: number, d: RobotDrive) {
    const cues = CUES[g];
    if (cues?.shock)
      for (const [ct, size] of cues.shock) {
        const id = g + ct;
        if (!this.firedCues.has(id) && t >= ct && this.prevActionTime <= ct + 0.05) {
          this.firedCues.add(id);
          this.fireShock(size);
        }
      }
    const ws = Math.max(1e-6, this.root.getWorldScale(this.v2).x);
    this.worldScale = ws;
    // fix 9: the FX live in the scene, so their visibility must follow the robot's OWN
    // visibility — walk the whole ancestor chain. The mover (root → pivot → mover) is what
    // the overlay hides when the robot leaves a zone; the old check only looked at the
    // pivot, so the thrust / shadow kept showing at the last spot while the robot
    // was gone — a detached energy blob floating over other sections.
    let anc: Object3D | null = this.root;
    let visible = true;
    while (anc) {
      if (!anc.visible) { visible = false; break; }
      anc = anc.parent;
    }
    for (const r of this.shockRings) r.update(dt, this.time);
    // a shock ring fired just before the robot hides must not freeze mid-flight either
    if (!visible) for (const r of this.shockRings) r.mesh.visible = false;
    else for (const r of this.shockRings) if (r.t >= 0) r.mesh.visible = true;

    // ---- volumetric scan beam
    if (this.scanBeam) {
      const sc = cues?.scan;
      let k = 0;
      const from = new Vector3(), to = new Vector3();
      const iris = this.root.getObjectByName('Iris');
      if (iris) iris.getWorldPosition(from);
      let radius = 0.55 * ws, sweep = 0.5;
      if (d.scan) {
        k = d.scan.opacity;
        to.copy(d.scan.to);
        radius = d.scan.radius;
        sweep = d.scan.sweep;
      } else if (sc && this.eye) {
        k = win(t, sc[0], sc[1], sc[2], sc[3]);
        const dir = this.vTmp.set(0, 0, 1).applyQuaternion(this.eye.getWorldQuaternion(this.q2));
        to.copy(from).addScaledVector(dir, 2.6 * ws);
        sweep = (t * 0.9) % 1;
      }
      this.scanBeam.update(this.time, visible ? k : 0, from, to, radius, sweep, ws * 4);
    }

    // ---- hover emitter: thrust column + contact shadow + motes
    if (this.hoverFx) {
      const em = new Vector3();
      (this.emitter ?? this.rig)?.getWorldPosition(em);
      const up = this.vTmp.set(0, 1, 0).applyQuaternion(this.body ? this.body.getWorldQuaternion(this.q2) : this.qTmp.identity());
      const upright = smooth(0.55, 0.92, up.y);
      const gY = d.groundY ?? em.y - 0.62 * ws;
      const h = Math.max(0, em.y - gY);
      const ground = (d.ground ?? 1) * upright * (1 - smooth(1.0 * ws, 2.2 * ws, h)) * (1 - Math.min(1, p * 1.6));
      const power = clamp((d.thrust ?? 0.4) + this.flare * 0.8, 0, 1.6) * (0.4 + 0.6 * upright);
      this.hoverFx.visible = visible;
      this.hoverFx.update(this.time, em, gY, power, ground, (d.poolPulse ?? 0) + this.flare * 1.5, ws * (1 + 0.35 * smooth(0, 1.2 * ws, h)), ws * 4, this.bootGlow);
    }

    // ---- soft light ribbons (world space, so roaming / throws draw real streaks)
    const reduce = this.opts.reducedMotion ? 0 : 1;
    for (const tr of this.trails) {
      const o = tr.src();
      if (!o) continue;
      const pos = o.getWorldPosition(new Vector3());
      if (tr.bodyOffset) pos.y += 0.1 * ws;
      let strength: number;
      if (tr.alpha === 0) {
        // the index-finger light pen
        strength = this.pen * reduce;
        tr.rib.widthHead = 0.05;
      } else {
        if (tr.last) {
          const sp = pos.distanceTo(tr.last) / dt / ws;
          tr.speed += (sp - tr.speed) * Math.min(1, dt * 12);
        }
        strength = tr.alpha * smooth(2.4, 7, tr.speed) * (d.trail ?? 1) * reduce * (1 - smooth(0.85, 1, p));
      }
      tr.last = (tr.last ?? new Vector3()).copy(pos);
      tr.rib.update(pos, this.time, visible ? strength : 0, ws);
    }
  }

  private fireShock(size: number) {
    if (!this.shockRings.length) return;
    const r = this.shockRings.find((x) => x.t < 0) ?? this.shockRings[0];
    const pos = new Vector3();
    (this.emitter ?? this.rig)?.getWorldPosition(pos);
    pos.y -= 0.12 * this.worldScale;
    r.mesh.position.copy(pos);
    r.fire(size * this.worldScale * 0.9);
  }

  dispose() {
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.root);
    this.glow.forEach((g) => {
      g.mat.dispose();
      (g.halo.material as SpriteMaterial).dispose();
    });
    this.jointMats.forEach((m) => m.dispose());
    for (const tr of this.trails) {
      tr.rib.mesh.removeFromParent();
      tr.rib.dispose();
    }
    for (const r of this.shockRings) {
      r.mesh.removeFromParent();
      r.dispose();
    }
    if (this.scanBeam) {
      this.scanBeam.group.removeFromParent();
      this.scanBeam.dispose();
    }
    if (this.hoverFx) {
      this.hoverFx.group.removeFromParent();
      this.hoverFx.shadow.removeFromParent();
      this.hoverFx.dispose();
    }
  }
}
