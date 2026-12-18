/**
 * RoamBrain — locomotion over the WHOLE page for the overlay robot (screen-space, framework-agnostic).
 *
 *  - zones:   [data-robot-zone="hero" | "contact" | …]  the robot lives in the most visible zone, flies away between zones
 *  - targets: [data-robot-target] (+ data-robot-effect="ripple|decode|bounce|underline|circle|pulse|push|highlight")
 *             it flies to them in arcs (banking, flips), acts on them with its hands / scan beam, animates the text, comes back
 *  - drag:    grab → it dangles (springs), throw → it tumbles and recovers with a stabilising spin; it STAYS where it lands
 *  - rotate:  right-drag / shift-drag / two-finger twist → spins with inertia and keeps the new facing
 *  - hero exit is scrubbed by scroll (reversible); contact entrance flies in to the form and points at it
 * All positions are viewport px (body centre). The overlay maps px ↔ world and feeds `RoamOutput` to the controller.
 */
import type { Vector3 } from 'three';
import type { RobotController, RobotDrive } from './robotController';
import type { HandPose } from './hands';
import { TextFxManager, type FxDrive, type FxHandle, type TextEffect } from './textfx';

const TAU = Math.PI * 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};
const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
const easeOut = (u: number) => 1 - Math.pow(1 - u, 3);
const damp = (c: number, t: number, l: number, dt: number) => c + (t - c) * (1 - Math.exp(-l * dt));
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(arr: [T, number][]) => {
  let r = Math.random() * arr.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of arr) if ((r -= w) <= 0) return v;
  return arr[arr.length - 1][0];
};

/** Second-order dynamics (f Hz, damping z, response r: r<0 anticipates, r>1 overshoots). */
class SO2 {
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  private px: number;
  private py: number;
  constructor(public f: number, public z: number, public r: number, x = 0, y = 0) {
    this.x = this.px = x;
    this.y = this.py = y;
  }
  set(f: number, z: number, r: number) {
    this.f = f;
    this.z = z;
    this.r = r;
  }
  snap(x: number, y: number) {
    this.x = this.px = x;
    this.y = this.py = y;
    this.vx = this.vy = 0;
  }
  update(dt: number, tx: number, ty: number) {
    const k1 = this.z / (Math.PI * this.f), k2b = 1 / (TAU * this.f) ** 2, k3 = (this.r * this.z) / (TAU * this.f);
    const k2 = Math.max(k2b, (dt * dt) / 2 + (dt * k1) / 2, dt * k1);
    const dxt = (tx - this.px) / dt, dyt = (ty - this.py) / dt;
    this.px = tx;
    this.py = ty;
    this.x += dt * this.vx;
    this.y += dt * this.vy;
    this.vx += (dt * (tx + k3 * dxt - this.x - k1 * this.vx)) / k2;
    this.vy += (dt * (ty + k3 * dyt - this.y - k1 * this.vy)) / k2;
  }
}

export interface RoamEnv {
  /** viewport px → world point on the robot plane (z = 0); `lift` moves toward the camera in world units. */
  toWorld: (x: number, y: number, out: Vector3, lift?: number) => Vector3;
  /** robot height in px right now */
  size: () => number;
  /** world-space points on the laptop prop (last frame's transform): keys / grips */
  laptopPoint?: (kind: 'key' | 'grip', side: 'L' | 'R', phase: number, out: Vector3) => Vector3 | null;
}

export type PartName = 'head' | 'antL' | 'antR' | 'handL' | 'handR' | 'armL' | 'armR';
export type Anchors = Partial<Record<PartName, { x: number; y: number }>>;

export interface LaptopState {
  visible: boolean;
  x: number;
  y: number;
  /** depth in robot model units (toward the camera) */
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  lid: number;
  glow: number;
  typing: number;
  /** total keystrokes fired so far (the overlay hands each one to the laptop: caret + key dip) */
  keys: number;
  /** side of the most recent keystroke */
  keySide: 'L' | 'R';
}

/** coding pose (see stepLaptop): robot body yaw while typing (neg = turns toward the viewer's left / the page).
    -0.62 (was -1.12): more front-on so BOTH arms stay visible over the keyboard instead of the far
    arm hiding behind the torso — the lid cheat below still turns the screen toward the camera. */
const CODE_FACE = -0.62;
/** laptop lid turned this much (rad) from facing the robot squarely toward the camera, so its screen reads from the side.
    1.4 (was 0.85): the robot now types more front-on (CODE_FACE -0.62, both arms visible), so the
    lid needs a bigger turn to keep the screen facing the camera — 0.9 left it edge-on and invisible. */
const CODE_CHEAT = 1.4;
const CODE_DIST = 0.2; // front edge of the laptop: model units in front of the body axis
const CODE_DROP = 0.27; // laptop height below the body origin (model units)
const CODE_PITCH = 0.12; // deck tipped toward the robot
const CODE_LOOK_Y = 1.7; // head look target below the head (× size)
const CODE_SIDE = 0.05; // lateral nudge (model units)
const CODE_HEAD_DOWN = 16; // extra head pitch (deg) while typing

export interface RoamOptions {
  roam: boolean;
  drag: boolean;
  reducedMotion: boolean;
  accent: string;
  /** Home spot inside the first zone, as fractions of that zone's box. */
  home: { x: number; y: number };
  /** Contact zone home (fractions). */
  contactHome: { x: number; y: number };
  /** Seconds between roaming beats [min, max]. */
  roamInterval: [number, number];
  textEffects: boolean;
  /** phone light mode: home = [data-robot-home] slot, else peek from the right edge */
  lite?: boolean;
}

export interface RoamOutput {
  x: number;
  y: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  visible: boolean;
  alpha: number;
  scrollProgress: number;
  pointer: { x: number; y: number } | null;
  drive: RobotDrive;
  /** true while the brain needs frames (flying, acting, effects) */
  busy: boolean;
  laptop: LaptopState;
}

type Flip = 'none' | 'front' | 'back' | 'barrel' | 'spin';

interface Flight {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  t: number;
  T: number;
  flip: Flip;
  flipDir: number;
  onDone?: () => void;
  /** anticipation wind-up before big visible moves (seconds left / total) */
  antT: number;
  antDur: number;
  /** unit travel direction + distance (for the wind-up) */
  dx: number;
  dy: number;
  dist: number;
}

interface Zone {
  el: HTMLElement | null; // null = the whole page
  name: string;
  rect: DOMRect;
  vis: number;
}

interface Visit {
  el: HTMLElement;
  effect: TextEffect;
  phase: 'approach' | 'act' | 'leave';
  t: number;
  T: number;
  side: number; // -1 robot left of element, +1 right
  handles: FxHandle[];
  hit: number;
  hitDone: boolean;
  drive: FxDrive;
}

const EFFECTS: TextEffect[] = ['ripple', 'decode', 'bounce', 'push', 'underline', 'circle', 'pulse', 'highlight'];

function defaultEffect(el: HTMLElement): TextEffect {
  const tag = el.tagName.toLowerCase();
  if (tag === 'button' || tag === 'a' || el.getAttribute('role') === 'button') return 'pulse';
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return 'highlight';
  if (/^h[1-3]$/.test(tag)) return 'decode';
  return 'underline';
}

export class RoamBrain {
  private o: RoamOptions;
  private env: RoamEnv;
  private ctl: RobotController | null = null;
  readonly fx: TextFxManager;
  private pos = new SO2(2.2, 0.62, -0.35);
  private time = 0;
  private W = 1;
  private H = 1;
  private zone: Zone | null = null;
  private zoneName = '';
  private state: 'boot' | 'idle' | 'fly' | 'visit' | 'held' | 'thrown' | 'recover' | 'away' | 'enter' | 'code' = 'boot';
  private flight: Flight | null = null;
  private visit: Visit | null = null;
  private nextBeat = 4.2;
  private visitsSinceHome = 0;
  private spot = { x: 0.76, y: 0.5 }; // where it rests now (fractions of the zone box)
  private homes = new Map<string, { x: number; y: number }>();
  private visible = false;
  private alpha = 1;
  private tilt = { x: 0, z: 0 };
  private flipAng = 0;
  private flipAxis: Flip = 'none';
  private yawFace = 0;
  private yawUser = 0;
  private yawUserVel = 0;
  private pitchUser = 0;
  private spinExtra = 0;
  private held = { on: false, ox: 0, oy: 0, px: 0, py: 0, hist: [] as { x: number; y: number; t: number }[], rotating: false, lastX: 0, twist: 0 };
  private thrown = { vx: 0, vy: 0, spin: 0, ax: 0, az: 0, t: 0 };
  private recoverT = 0;
  /* rigid-body physics for throws (fixed 120 Hz steps + interpolation) */
  private ph = { x: 0, y: 0, vx: 0, vy: 0, ax: 0, az: 0, wx: 0, wz: 0, px: 0, py: 0, pax: 0, paz: 0, acc: 0, t: 0, phase: 'fly' as 'fly' | 'recover', recT: 0, tx: 0, tz: 0, bounced: 0 };
  /* grabbed parts */
  private anchors: Anchors = {};
  private part: { name: PartName; relX: number; relY: number; held: boolean } | null = null;
  private partOff = { x: 0, y: 0, vx: 0, vy: 0 };
  private tug = { x: 0, y: 0 };
  /* laptop / coding behaviour */
  private code: { phase: string; t: number; tapL: number; tapR: number; poseL: boolean; poseR: boolean; tapT: number; strikeT: number; lastSide: 'L' | 'R' } | null = null;
  private lap = { visible: false, x: 0, y: 0, z: 0.38, yaw: 0, pitch: 0.55, roll: 0, lid: 0, glow: 0, typing: 0, attached: false, k: 0, free: false, sx: 0, sy: 0 };
  private lapSO = new SO2(2.3, 0.72, 0);
  private lastCodeT = -30;
  private lastShowcaseT = 0;
  private lapV = { a: null as unknown as Vector3, b: null as unknown as Vector3 };
  private pointer: { x: number; y: number } | null = null;
  private targetsCache: { t: number; list: HTMLElement[]; text: DOMRect[] } = { t: -1, list: [], text: [] };
  private zonesCache: HTMLElement[] | null = null;
  private lastVisitEl: HTMLElement | null = null;
  private enterPointT = -1;
  private drive: RobotDrive = {};
  /** smoothed emitter thrust / trail: they spool up and down instead of snapping between states */
  private thrustSm = 0.45;
  private trailSm = 0;
  private lastGesture = '';
  private wv = { a: null as unknown as Vector3, b: null as unknown as Vector3 };
  private startedAt = 0;

  constructor(env: RoamEnv, opts: Partial<RoamOptions> = {}, V3: new () => Vector3) {
    this.env = env;
    this.o = {
      roam: true,
      drag: true,
      reducedMotion: false,
      accent: '#CEFF00',
      home: { x: 0.76, y: 0.5 },
      contactHome: { x: 0.8, y: 0.5 },
      roamInterval: [1.6, 3.4],
      textEffects: true,
      ...opts,
    };
    this.fx = new TextFxManager(this.o.accent, this.o.textEffects && !this.o.reducedMotion);
    this.wv = { a: new V3(), b: new V3() };
    this.lapV = { a: new V3(), b: new V3() };
    this.v3a = new V3();
    this.v3b = new V3();
    this.spot = { ...this.o.home };
  }

  attach(ctl: RobotController) {
    this.ctl = ctl;
  }

  setPointer(p: { x: number; y: number } | null) {
    this.pointer = p;
  }

  /* ------------------------------------------------------------------ zones & targets */
  private zones(): HTMLElement[] {
    if (!this.zonesCache || this.time - this.targetsCache.t > 2) this.zonesCache = Array.from(document.querySelectorAll<HTMLElement>('[data-robot-zone]'));
    return this.zonesCache;
  }
  private pickZone(): Zone | null {
    const els = this.zones();
    if (!els.length) return { el: null, name: 'hero', rect: new DOMRect(0, 0, this.W, this.H), vis: 1 };
    let best: Zone | null = null;
    for (const el of els) {
      const r = el.getBoundingClientRect();
      const vis = Math.max(0, Math.min(r.bottom, this.H) - Math.max(r.top, 0)) / Math.min(this.H, Math.max(1, r.height));
      const name = el.dataset.robotZone || 'zone';
      if (!best || vis > best.vis) best = { el, name, rect: r, vis };
    }
    return best;
  }
  private heroProgress(): number {
    const els = this.zones();
    const hero = els.find((e) => e.dataset.robotZone === 'hero') ?? els[0];
    if (!hero) return 0;
    const r = hero.getBoundingClientRect();
    return clamp(-r.top / Math.max(1, r.height * 0.62), 0, 1);
  }
  private targets(): HTMLElement[] {
    if (this.time - this.targetsCache.t > 0.75) {
      const root: ParentNode = this.zone?.el ?? document;
      const list = Array.from(root.querySelectorAll<HTMLElement>('[data-robot-target]')).filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 4 && r.bottom > 40 && r.top < this.H - 40 && r.right > 0 && r.left < this.W;
      });
      const text = Array.from(root.querySelectorAll<HTMLElement>('[data-robot-target],h1,h2,h3,p,li,input,textarea,button')).map((e) => e.getBoundingClientRect());
      this.targetsCache = { t: this.time, list, text };
    }
    return this.targetsCache.list;
  }
  private zoneBox() {
    const r = this.zone?.rect ?? new DOMRect(0, 0, this.W, this.H);
    return r;
  }
  private fracToPx(f: { x: number; y: number }) {
    const r = this.zoneBox();
    return this.clampPx(r.left + f.x * r.width, r.top + f.y * Math.min(r.height, Math.max(this.H, 1)));
  }
  private pxToFrac(x: number, y: number) {
    const r = this.zoneBox();
    return { x: (x - r.left) / Math.max(1, r.width), y: (y - r.top) / Math.max(1, Math.min(r.height, this.H)) };
  }
  private clampPx(x: number, y: number) {
    const s = this.env.size();
    const mx = s * 0.34, mt = s * 0.55, mb = s * 0.55;
    // peek mode (phone, no home slot): may rest half outside the right edge
    const mr = this.peekHome && this.state !== 'visit' ? -s * 0.02 : mx;
    return { x: clamp(x, mx, this.W - mr), y: clamp(y, mt, this.H - mb) };
  }
  private peekHome = false;
  /** a reserved home slot (<RobotHome /> / [data-robot-home]) in the current zone, if laid out */
  private homeSlot(): DOMRect | null {
    const z = this.zone?.el;
    if (!z) return null;
    // several slots may exist (e.g. one per breakpoint): use the first one that is actually laid out
    for (const el of Array.from(z.querySelectorAll<HTMLElement>('[data-robot-home]'))) {
      const r = el.getBoundingClientRect();
      if (r.height > 40 && r.width > 40) return r;
    }
    return null;
  }
  /** random free spot in the visible part of the zone, not on top of text */
  private freeSpot(minDist = 0.25): { x: number; y: number } {
    const s = this.env.size();
    const r = this.zoneBox();
    this.targets();
    const text = this.targetsCache.text;
    let best = this.clampPx(this.W * 0.75, this.H * 0.5), bestScore = -1e9;
    for (let i = 0; i < 24; i++) {
      const x = rand(Math.max(r.left, 0) + s * 0.4, Math.min(r.right, this.W) - s * 0.4);
      const y = rand(Math.max(r.top, 0) + s * 0.6, Math.min(r.bottom, this.H) - s * 0.6);
      const c = this.clampPx(x, y);
      let overlap = 0;
      for (const t of text) {
        const ox = Math.max(0, Math.min(c.x + s * 0.3, t.right) - Math.max(c.x - s * 0.3, t.left));
        const oy = Math.max(0, Math.min(c.y + s * 0.5, t.bottom) - Math.max(c.y - s * 0.5, t.top));
        overlap += ox * oy;
      }
      const d = Math.hypot(c.x - this.pos.x, c.y - this.pos.y) / this.W;
      const score = -overlap / (s * s) + (d > minDist ? 0.3 : -1) + Math.random() * 0.2;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  /* ------------------------------------------------------------------ flights */
  private fly(x1: number, y1: number, opts: { T?: number; arc?: number; flip?: Flip; onDone?: () => void } = {}) {
    const x0 = this.pos.x, y0 = this.pos.y;
    const d = Math.hypot(x1 - x0, y1 - y0);
    const s = this.env.size();
    const T = opts.T ?? clamp(0.55 + d / 900, 0.7, 1.7);
    const arc = opts.arc ?? rand(0.18, 0.38) * (Math.random() < 0.5 ? -1 : 1);
    // control point: midpoint pushed perpendicular (and a bit upward: flying things arc up)
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    const nx = -(y1 - y0) / Math.max(1, d), ny = (x1 - x0) / Math.max(1, d);
    const cx = mx + nx * d * arc, cy = my + ny * d * arc - Math.min(d * 0.25, s * 0.6);
    const flip = opts.flip ?? (d > s * 1.4 && Math.random() < 0.55 ? pick<Flip>([['front', 1], ['back', 1], ['barrel', 1.3], ['spin', 0.8]]) : 'none');
    // anticipation: before a big visible move the robot shifts its weight back for
    // a beat (a wind-up), so departures read as physical instead of linear starts
    const big = d > s * 0.9 && this.state !== 'enter' && this.state !== 'code';
    const antDur = big ? 0.22 : 0;
    this.flight = { x0, y0, x1, y1, cx, cy, t: 0, T, flip, flipDir: x1 > x0 ? 1 : -1, onDone: opts.onDone, antT: antDur, antDur, dx: (x1 - x0) / Math.max(1, d), dy: (y1 - y0) / Math.max(1, d), dist: d };
    this.state = this.state === 'enter' || this.state === 'code' ? this.state : 'fly';
    if (this.ctl) this.ctl.autoOn = false;
    this.pos.set(2.4, 0.6, -0.3);
  }
  private stepFlight(dt: number) {
    const f = this.flight!;
    if (f.antT > 0) {
      // wind-up: pull back opposite the travel direction, easing out and back
      f.antT -= dt;
      const a = clamp(1 - f.antT / Math.max(0.01, f.antDur), 0, 1);
      const back = Math.sin(a * Math.PI) * 0.045 * f.dist;
      this.drive.thrust = 0.35; // emitter idles down during the wind-up
      return { x: f.x0 - f.dx * back, y: f.y0 - f.dy * back + back * 0.25 };
    }
    f.t += dt;
    const u = clamp(f.t / f.T, 0, 1);
    const e = ease(u);
    const a = (1 - e) * (1 - e), b = 2 * (1 - e) * e, c = e * e;
    const x = a * f.x0 + b * f.cx + c * f.x1, y = a * f.y0 + b * f.cy + c * f.y1;
    // flip runs through the middle of the flight
    const fu = smooth(0.18, 0.82, u);
    this.flipAxis = f.flip;
    this.flipAng = f.flip === 'none' ? 0 : ease(fu) * TAU * (f.flip === 'back' ? -1 : 1) * (f.flip === 'barrel' ? f.flipDir : 1);
    this.drive.thrust = 0.5 + 0.9 * Math.sin(Math.PI * u);
    this.drive.trail = 1.6;
    this.drive.look = f.flip === 'none' ? 0.5 : 0;
    if (u >= 1) {
      this.flipAng = 0;
      this.flipAxis = 'none';
      this.flight = null;
      const done = f.onDone;
      if (this.state === 'fly') this.state = 'idle';
      if (this.ctl && this.state !== 'code') this.ctl.autoOn = true;
      done?.();
    }
    return { x, y };
  }

  /* ------------------------------------------------------------------ beats */
  private scheduleBeat(k = 1) {
    const [a, b] = this.o.roamInterval;
    this.nextBeat = this.time + rand(a, b) * k;
  }
  private beat() {
    const s = this.env.size();
    const tg = this.targets().filter((e) => e !== this.lastVisitEl);
    const home = this.fracToPx(this.homes.get(this.zoneName) ?? this.defaultHome());
    const atHome = Math.hypot(this.pos.x - home.x, this.pos.y - home.y) < s * 0.4;
    if (this.zoneName === 'hero' && this.time - this.lastCodeT > 28 && this.time > 12 && Math.random() < 0.3) return this.startCode();
    const choice = pick<'visit' | 'move' | 'zigzag' | 'home' | 'stay'>([
      // phones: slot → short visit down to the text → straight back up into the slot
      ['visit', tg.length ? 0.48 : 0],
      ['move', this.o.lite ? 0 : 0.2],
      ['zigzag', this.o.lite ? 0.08 : 0.1],
      ['home', atHome ? 0 : this.o.lite ? (this.visitsSinceHome >= 1 ? 0.95 : 0.3) : this.visitsSinceHome >= 2 ? 0.6 : 0.16],
      ['stay', this.o.lite ? 0.14 : 0.1],
    ]);
    if (choice === 'visit') {
      const el = tg[Math.floor(Math.random() * tg.length)];
      return this.startVisit(el);
    }
    if (choice === 'move') {
      const p = this.freeSpot();
      this.spot = this.pxToFrac(p.x, p.y);
      return this.fly(p.x, p.y, { onDone: () => this.scheduleBeat() });
    }
    if (choice === 'zigzag') {
      // back and forth across the zone with a barrel roll each way
      const r = this.zoneBox();
      const far = this.clampPx(this.pos.x > this.W / 2 ? Math.max(r.left, 0) + s * 0.6 : Math.min(r.right, this.W) - s * 0.6, this.pos.y + rand(-0.2, 0.2) * s);
      const back = { x: this.pos.x, y: this.pos.y };
      return this.fly(far.x, far.y, {
        T: 1.15,
        arc: 0.22,
        flip: 'barrel',
        onDone: () => this.fly(back.x, back.y, { T: 1.2, arc: -0.2, flip: Math.random() < 0.5 ? 'front' : 'barrel', onDone: () => this.scheduleBeat() }),
      });
    }
    if (choice === 'home') {
      this.visitsSinceHome = 0;
      this.spot = { ...(this.homes.get(this.zoneName) ?? this.defaultHome()) };
      return this.fly(home.x, home.y, { onDone: () => this.scheduleBeat(0.8) });
    }
    // stay: let the controller act (acting beat / showcase)
    this.scheduleBeat(0.7);
  }
  private defaultHome() {
    this.peekHome = false;
    const slot = this.homeSlot();
    if (slot) return this.pxToFrac(slot.left + slot.width / 2, slot.top + slot.height / 2 + this.env.size() * 0.09); // pivot sits a bit below the visual centre
    if (this.o.lite && this.zoneName !== 'contact') {
      // no slot on a phone: peek in from the right edge (head + one arm visible), never over the text
      this.peekHome = true;
      const s = this.env.size();
      const r = this.zoneBox();
      return this.pxToFrac(this.W + s * 0.08, r.top + Math.min(r.height, this.H) * 0.42);
    }
    return this.zoneName === 'contact' ? this.o.contactHome : this.o.home;
  }

  /* ------------------------------------------------------------------ target visits */
  private startVisit(el: HTMLElement) {
    const eff = (el.dataset.robotEffect as TextEffect) || defaultEffect(el);
    const effect = EFFECTS.includes(eff) ? eff : defaultEffect(el);
    const r = el.getBoundingClientRect();
    const s = this.env.size();
    const side = r.left + r.width / 2 > this.W * 0.55 ? -1 : 1;
    this.lastVisitEl = el;
    this.visitsSinceHome++;
    this.visit = { el, effect, phase: 'approach', t: 0, T: 0, side, handles: [], hit: 0, hitDone: false, drive: { x: 0, y: 0, progress: 0 } };
    const ap = this.approachPoint(this.visit, r, s);
    this.fly(ap.x, ap.y, {
      onDone: () => {
        if (!this.visit) return;
        this.visit.phase = 'act';
        this.visit.t = 0;
        this.visit.T = this.o.lite ? Math.max(0.8, this.actDuration(this.visit, r) * 0.6) : this.actDuration(this.visit, r); // phones: dense text, keep overlaps short
        this.state = 'visit';
        if (this.ctl) {
          this.ctl.autoOn = false;
          this.ctl.showcaseOn = false;
        }
        if (this.fx.enabled) {
          const h = this.fx.start(el, effect);
          if (h) this.visit.handles.push(h);
          if (effect === 'decode') {
            const h2 = this.fx.start(el, 'highlight');
            if (h2) this.visit.handles.push(h2);
          }
        }
      },
    });
    this.state = 'fly';
  }
  private approachPoint(v: Visit, r: DOMRect, s: number) {
    const cy = r.top + r.height / 2;
    switch (v.effect) {
      case 'ripple':
        return this.clampPx(r.left - s * 0.25, r.top - s * 0.42);
      case 'bounce': {
        const x = r.left + r.width * rand(0.25, 0.75);
        return this.clampPx(x, r.top - s * 0.62);
      }
      case 'underline':
      case 'circle':
        return this.clampPx(r.left + s * 0.15, r.bottom + s * 0.36);
      case 'pulse':
      case 'push':
        return this.clampPx(v.side > 0 ? r.right + s * 0.42 : r.left - s * 0.42, cy + s * 0.12);
      default:
        // eye (≈0.37·size above the body centre) level with the text it scans
        return this.clampPx(v.side > 0 ? r.right + s * 0.46 : r.left - s * 0.46, cy + s * 0.34);
    }
  }
  private actDuration(v: Visit, r: DOMRect) {
    switch (v.effect) {
      case 'ripple':
        return clamp(0.9 + r.width / 700, 1.3, 2.4);
      case 'decode':
        return 2.3;
      case 'bounce':
        return 1.6;
      case 'underline':
        return clamp(0.8 + r.width / 800, 1.1, 2.0);
      case 'circle':
        return 1.9;
      case 'pulse':
        return 1.9;
      case 'push':
        return 1.5;
      default:
        return 1.8;
    }
  }
  /** per-frame visit choreography; returns the target body position */
  private stepVisit(dt: number): { x: number; y: number } {
    const v = this.visit!;
    v.t += dt;
    const r = v.el.getBoundingClientRect();
    const s = this.env.size();
    const u = clamp(v.t / v.T, 0, 1);
    const d = this.drive;
    const nearSideHand: 'L' | 'R' = v.side > 0 ? 'L' : 'R'; // element on the robot's screen-left → screen-left hand
    const cy = r.top + r.height / 2;
    let x = this.pos.x, y = this.pos.y;
    const w = this.wv.a;
    const fd = v.drive;
    fd.x = this.pos.x;
    fd.y = this.pos.y;
    this.yawFace = clamp(((r.left + r.width / 2 - this.pos.x) / s) * 0.35, -0.75, 0.75);
    const handTo = (side: 'L' | 'R', px: number, py: number, wgt: number, mode: 'reach' | 'aim' = 'reach', pose: HandPose = 'point') => {
      const p = this.env.toWorld(px, py, side === 'L' ? this.wv.a : this.wv.b, 0.15 * (s / 300));
      const req = { to: p.clone(), w: wgt, mode };
      if (side === 'L') {
        d.ikL = req;
        d.handL = pose;
      } else {
        d.ikR = req;
        d.handR = pose;
      }
    };
    switch (v.effect) {
      case 'ripple': {
        const e = ease(u);
        x = lerp(r.left - s * 0.25, r.right + s * 0.3, e);
        y = r.top - s * 0.42 + Math.sin(u * Math.PI * 3) * s * 0.05;
        this.yawFace = 0.5;
        this.tilt.z = damp(this.tilt.z, -0.22, 6, dt);
        d.handL = 'spread';
        d.handR = 'open';
        d.trail = 2;
        fd.x = this.pos.x;
        break;
      }
      case 'decode': {
        fd.progress = smooth(0.12, 0.9, u);
        const px = r.left + r.width * fd.progress;
        d.scan = { to: this.env.toWorld(px, cy, w).clone(), opacity: Math.min(smooth(0, 0.15, u), 1 - smooth(0.88, 1, u)), sweep: fd.progress, radius: this.env.toWorld(0, 0, this.wv.b).distanceTo(this.env.toWorld(0, r.height * 0.75, w)) };
        handTo(nearSideHand, v.side > 0 ? r.right : r.left, cy, 0.85 * Math.min(smooth(0, 0.2, u), 1 - smooth(0.85, 1, u)), 'aim', 'point');
        x = v.side > 0 ? r.right + s * 0.46 : r.left - s * 0.46;
        y = cy + s * 0.34 + Math.sin(v.t * 2) * s * 0.02;
        break;
      }
      case 'bounce': {
        x = this.pos.x;
        const land = r.top - s * 0.5;
        const k = u < 0.35 ? smooth(0, 0.35, u) : 1 - smooth(0.75, 1, u) * 0.6;
        y = lerp(r.top - s * 0.62, land, k);
        if (!v.hitDone && u > 0.3) {
          v.hitDone = true;
          fd.hit = 1;
          this.ctl?.burst(0.55);
        }
        d.handL = 'spread';
        d.handR = 'spread';
        d.ground = 1;
        d.groundY = this.env.toWorld(0, r.top + 2, this.wv.b).y;
        d.poolPulse = v.hitDone ? 1 - smooth(0.3, 0.7, u) : 0;
        break;
      }
      case 'underline':
      case 'circle': {
        const prog = smooth(0.08, 0.85, u);
        fd.progress = prog;
        let px: number, py: number;
        if (v.effect === 'underline') {
          px = r.left - 4 + (r.width + 8) * prog;
          py = r.bottom + 6;
          x = px + s * 0.1;
          y = r.bottom + s * 0.36;
        } else {
          const a = -2.3 + prog * (TAU + 0.45);
          px = r.left + r.width / 2 + Math.cos(a) * (r.width / 2 + 18);
          py = r.top + r.height / 2 + Math.sin(a) * (r.height / 2 + 12);
          x = px + s * 0.2;
          y = py + s * 0.3;
        }
        this.ctl && (this.ctl.pen = Math.min(smooth(0.05, 0.12, u), 1 - smooth(0.86, 0.95, u)));
        handTo('R', px, py, 0.95 * Math.min(smooth(0, 0.1, u), 1 - smooth(0.9, 1, u)), 'reach', 'point');
        this.yawFace = -0.25;
        break;
      }
      case 'pulse':
      case 'push': {
        const edgeX = v.side > 0 ? r.right : r.left;
        const reachK = v.effect === 'pulse' ? Math.exp(-(((u - 0.38) / 0.12) ** 2)) : Math.exp(-(((u - 0.4) / 0.1) ** 2));
        x = (v.side > 0 ? r.right + s * 0.42 : r.left - s * 0.42) - v.side * reachK * s * (v.effect === 'push' ? 0.18 : 0.08);
        y = cy + s * 0.12;
        handTo(nearSideHand, edgeX - v.side * 6, cy, Math.min(1, reachK * 1.6), 'reach', u < 0.3 ? 'point' : u < 0.55 ? 'tap' : 'point');
        if (!v.hitDone && u > 0.38) {
          v.hitDone = true;
          fd.hit = 1;
          this.ctl?.burst(0.35);
        }
        if (u > 0.62) {
          // little celebration: thumbs-up with the other hand
          const other: 'L' | 'R' = nearSideHand === 'L' ? 'R' : 'L';
          if (other === 'L') d.handL = 'thumbs';
          else d.handR = 'thumbs';
        }
        break;
      }
      default: {
        // highlight: point + soft scan on inputs / generic targets
        fd.progress = smooth(0.1, 0.8, u);
        handTo(nearSideHand, v.side > 0 ? r.right : r.left, cy, 0.85 * Math.min(smooth(0, 0.2, u), 1 - smooth(0.85, 1, u)), 'aim', 'point');
        d.scan = { to: this.env.toWorld(r.left + r.width * fd.progress, cy, w).clone(), opacity: 0.7 * Math.min(smooth(0, 0.2, u), 1 - smooth(0.85, 1, u)), sweep: fd.progress, radius: this.env.toWorld(0, 0, this.wv.b).distanceTo(this.env.toWorld(0, r.height * 0.6, w)) };
        x = v.side > 0 ? r.right + s * 0.46 : r.left - s * 0.46;
        y = cy + s * 0.34;
        if (u > 0.8) {
          const other: 'L' | 'R' = nearSideHand === 'L' ? 'R' : 'L';
          if (other === 'L') d.handL = 'count2';
          else d.handR = 'count2';
        }
      }
    }
    if (fd.hit && v.hitDone && v.hit === 0) v.hit = 1;
    if (u >= 1) {
      for (const h of v.handles) h.end();
      this.visit = null;
      if (this.ctl) {
        this.ctl.pen = 0;
        this.ctl.showcaseOn = true;
        this.ctl.autoOn = true;
      }
      this.state = 'idle';
      this.yawFace = 0;
      const p = this.clampPx(x, y);
      this.spot = this.pxToFrac(p.x, p.y);
      // leave the text area right away (never block reading for long)
      const free = this.o.lite ? this.fracToPx(this.homes.get(this.zoneName) ?? this.defaultHome()) : this.freeSpot(0.05); // phones: straight back up into the slot
      this.fly(free.x, free.y, { T: 0.9, flip: Math.random() < 0.35 ? 'barrel' : 'none', onDone: () => this.scheduleBeat(0.8) });
      this.spot = this.pxToFrac(free.x, free.y);
      if (Math.random() < 0.45) this.ctl?.play(pick([['nod', 1], ['idea', 0.6], ['happy_spin', 0.5]]));
    }
    return this.clampPx(x, y);
  }
  private driveFx(dt: number) {
    if (!this.fx.active) return;
    const map = new Map<FxHandle, FxDrive>();
    if (this.visit) {
      const fd = this.visit.drive;
      fd.x = this.pos.x;
      fd.y = this.pos.y;
      for (const h of this.visit.handles) map.set(h, fd);
    }
    this.fx.tick(dt, map, { x: this.pos.x, y: this.pos.y, progress: 1 });
  }
  private abortVisit() {
    if (!this.visit) return;
    for (const h of this.visit.handles) h.end();
    this.visit = null;
    if (this.ctl) {
      this.ctl.pen = 0;
      this.ctl.autoOn = true;
      this.ctl.showcaseOn = true;
    }
  }

  /* ------------------------------------------------------------------ user input */
  hitTest(x: number, y: number) {
    const s = this.env.size();
    return this.visible && Math.abs(x - this.pos.x) < s * 0.36 && y > this.pos.y - s * 0.62 && y < this.pos.y + s * 0.42;
  }
  get robotBox() {
    const s = this.env.size();
    return { x: this.pos.x - s * 0.36, y: this.pos.y - s * 0.62, w: s * 0.72, h: s * 1.04, visible: this.visible };
  }
  setAnchors(a: Anchors) {
    this.anchors = a;
  }
  /** which part is under the pointer (null = body) */
  /** individual part grabbing (desktop); the mobile light mode drags the whole robot only */
  partGrab = true;
  private pickPart(x: number, y: number): PartName | null {
    const s = this.env.size();
    const R: Record<PartName, number> = { antL: 0.085, antR: 0.085, handL: 0.1, handR: 0.1, armL: 0.075, armR: 0.075, head: 0.15 };
    let best: PartName | null = null, bd = 1e9;
    for (const k of Object.keys(R) as PartName[]) {
      const p = this.anchors[k];
      if (!p) continue;
      const d = Math.hypot(p.x - x, p.y - y) / (R[k] * s);
      if (d < 1 && d < bd) {
        bd = d;
        best = k;
      }
    }
    return best;
  }
  grab(x: number, y: number, rotate = false) {
    if (!this.o.drag || this.o.reducedMotion) return;
    if (this.state === 'thrown') return; // let the physics play out
    const h = this.held;
    h.px = x;
    h.py = y;
    h.lastX = x;
    h.hist = [{ x, y, t: this.time }];
    const part = rotate || !this.partGrab ? null : this.pickPart(x, y);
    if (part) {
      // a single part on its spring joint; the body gets tugged along
      const a = this.anchors[part]!;
      this.part = { name: part, relX: a.x - this.pos.x, relY: a.y - this.pos.y, held: true };
      h.on = true;
      h.rotating = false;
      this.ctl?.surprise(0.45);
      if (this.ctl) this.ctl.autoOn = false;
      if (this.code) this.endCode(false);
      if (this.ctl) this.ctl.autoOn = false;
      return;
    }
    this.abortVisit();
    if (this.code) this.code.phase = 'held';
    this.flight = null;
    this.flipAng = 0;
    this.flipAxis = 'none';
    h.on = true;
    h.rotating = rotate;
    h.ox = x - this.pos.x;
    h.oy = y - this.pos.y;
    if (!rotate) {
      this.state = 'held';
      this.ctl?.surprise(1);
      this.pos.set(4.2, 0.65, 0.2); // pointer smoothing: weightier follow — a heavier mass lags the hand slightly
    }
    if (this.ctl) this.ctl.autoOn = false;
  }
  moveHeld(x: number, y: number) {
    const h = this.held;
    if (!h.on) return;
    if (h.rotating) {
      const dx = x - h.lastX;
      h.lastX = x;
      this.yawUserVel = damp(this.yawUserVel, dx * 0.012 * 60, 12, 1 / 60);
      this.yawUser += dx * 0.012;
      this.pitchUser = clamp(this.pitchUser + (y - h.py) * 0.002, -0.35, 0.35);
      h.py = y;
      return;
    }
    h.px = x;
    h.py = y;
    h.hist.push({ x, y, t: this.time });
    while (h.hist.length > 2 && this.time - h.hist[0].t > 0.1) h.hist.shift();
  }
  twist(deltaRad: number) {
    this.yawUser += deltaRad;
    this.yawUserVel = deltaRad * 60;
  }
  release() {
    const h = this.held;
    if (!h.on) return;
    h.on = false;
    if (this.part) {
      this.part.held = false; // springs back with a damped wobble
      return;
    }
    if (h.rotating) {
      h.rotating = false;
      if (this.ctl) this.ctl.autoOn = true;
      if (this.state !== 'held') return;
    }
    // release velocity: pointer velocity over the last ~0.1 s (robust to jitter), blended with the body's own momentum
    const A = h.hist[0], Bp = h.hist[h.hist.length - 1];
    const dtv = Math.max(1 / 60, Bp.t - A.t);
    const vx = 0.7 * ((Bp.x - A.x) / dtv) + 0.3 * this.pos.vx, vy = 0.7 * ((Bp.y - A.y) / dtv) + 0.3 * this.pos.vy;
    const sp = Math.hypot(vx, vy);
    if (sp > 900) this.startThrow(vx, vy);
    else {
      if (this.code) this.endCode(false);
      this.settleHere(); // gentle drop = new home
    }
  }
  private startThrow(vx: number, vy: number) {
    this.abortVisit(); // any running text effect fades out and restores the text
    if (this.code) this.endCode(true);
    const sc = clamp(Math.hypot(vx, vy), 0, 5200) / Math.max(1, Math.hypot(vx, vy));
    const P = this.ph;
    P.x = P.px = this.pos.x;
    P.y = P.py = this.pos.y;
    P.vx = vx * sc;
    P.vy = vy * sc;
    // angular momentum from the throw: spin follows the lateral speed, pitch tumble from vertical
    P.ax = P.pax = this.tilt.x;
    P.az = P.paz = this.tilt.z;
    P.wz = -P.vx / 260;
    P.wx = P.vy / 420 + (Math.random() - 0.5) * 2;
    P.acc = 0;
    P.t = 0;
    P.phase = 'fly';
    P.recT = 0;
    P.bounced = 0;
    this.state = 'thrown';
    this.ctl?.surprise(0.7);
  }
  /** fixed-step rigid-body integration (120 Hz) */
  private physStep(h: number) {
    const P = this.ph;
    const s = this.env.size();
    const W = this.W, H = this.H;
    P.px = P.x;
    P.py = P.y;
    P.pax = P.ax;
    P.paz = P.az;
    P.t += h;
    const sp = Math.hypot(P.vx, P.vy);
    if (P.phase === 'fly') {
      // gravity vs a weak idle thrust, linear + quadratic air drag, free tumble with angular drag
      P.vy += 1150 * h;
      const dl = 0.55 + 0.00028 * sp;
      P.vx -= P.vx * dl * h;
      P.vy -= P.vy * dl * h;
      P.wx *= Math.exp(-0.35 * h);
      P.wz *= Math.exp(-0.35 * h);
      // soft bounds: it may fly off-screen a little, the "walls" are a soft cushion beyond the edges
      const B = s * 1.35, floor = H - s * 0.42;
      if (P.x < -B && P.vx < 0) this.bounce('x');
      if (P.x > W + B && P.vx > 0) this.bounce('x');
      if (P.y < -B && P.vy < 0) this.bounce('y');
      if (P.y > floor && P.vy > 0) this.bounce('floor');
      if ((P.t > 1.15 && sp < 700) || P.t > 2.4) {
        P.phase = 'recover';
        P.recT = 0;
        // target upright = the nearest full turn (keeps the motion continuous, no unwinding pop)
        P.tx = Math.round(P.ax / TAU) * TAU;
        P.tz = Math.round(P.az / TAU) * TAU;
        this.ctl?.burst(0.9);
      }
    } else {
      // hover emitter catches it: critically damped PD on position (ω≈6.5) and attitude (ω≈7.5)
      P.recT += h;
      const tgt = this.clampPx(clamp(P.x, s * 0.5, W - s * 0.5), clamp(P.y, s * 0.7, H - s * 0.6));
      const wp = 6.5, wa = 7.5;
      P.vx += (wp * wp * (tgt.x - P.x) - 2 * wp * P.vx) * h;
      P.vy += (wp * wp * (tgt.y - P.y) - 2 * wp * P.vy) * h;
      P.wx += (wa * wa * (P.tx - P.ax) - 2 * wa * P.wx) * h;
      P.wz += (wa * wa * (P.tz - P.az) - 2 * wa * P.wz) * h;
    }
    P.x += P.vx * h;
    P.y += P.vy * h;
    P.ax += P.wx * h;
    P.az += P.wz * h;
  }
  private bounce(k: 'x' | 'y' | 'floor') {
    const P = this.ph;
    if (k === 'x') {
      P.vx *= -0.45;
      P.wz = -P.wz * 0.6 + P.vy / 500;
    } else {
      P.vy *= -0.42;
      P.vx *= 0.8;
      P.wx = -P.wx * 0.55 + P.vx / 600;
    }
    P.bounced++;
    this.ctl?.burst(0.35);
  }
  private settleHere() {
    const p = this.clampPx(this.pos.x, this.pos.y);
    this.spot = this.pxToFrac(p.x, p.y);
    this.homes.set(this.zoneName, { ...this.spot }); // dropped here = new home
    this.state = 'recover';
    this.recoverT = 0;
    this.pos.set(3, 0.5, 0);
    this.ctl?.burst(0.6);
    this.scheduleBeat(1.6);
  }
  /** a click is a physical poke (no showcase trigger): a small impulse away from the finger */
  click(x?: number, y?: number) {
    if (this.state === 'held' || this.state === 'thrown') return;
    const dx = this.pos.x - (x ?? this.pos.x - 1), dy = this.pos.y - (y ?? this.pos.y);
    const l = Math.max(1, Math.hypot(dx, dy));
    this.pos.vx += (dx / l) * 420;
    this.pos.vy += (dy / l) * 260;
    this.ctl?.surprise(0.35);
  }
  hover() {
    if (this.state === 'idle') this.ctl?.wave();
  }
  goHome() {
    this.homes.delete(this.zoneName);
    this.yawUser = 0;
    this.pitchUser = 0;
    this.yawUserVel = 0;
    this.abortVisit();
    this.spot = { ...this.defaultHome() };
    const p = this.fracToPx(this.spot);
    this.fly(p.x, p.y, { flip: 'front', onDone: () => this.scheduleBeat() });
  }


  /* ------------------------------------------------------------------ grabbed parts (spring joints) */
  private pv = [] as Vector3[];
  private stepPart(dt: number) {
    const P = this.part;
    const o = this.partOff;
    const s = this.env.size();
    if (!P) {
      this.tug.x = damp(this.tug.x, 0, 6, dt);
      this.tug.y = damp(this.tug.y, 0, 6, dt);
      return;
    }
    const restX = this.pos.x + P.relX, restY = this.pos.y + P.relY;
    const LIM: Record<PartName, number> = { head: 0.14, antL: 0.2, antR: 0.2, armL: 0.2, armR: 0.2, handL: 0.26, handR: 0.26 };
    const lim = LIM[P.name] * s;
    let gx = 0, gy = 0, ex = 0, ey = 0;
    if (P.held) {
      const px = this.held.px - restX, py = this.held.py - restY;
      const l = Math.hypot(px, py);
      if (l > 1e-3) {
        const soft = lim * Math.tanh(l / lim);
        gx = (px / l) * soft;
        gy = (py / l) * soft;
        ex = px - gx;
        ey = py - gy;
      }
    }
    // spring-damper, sub-stepped at 240 Hz: stiff + critically damped while held, a loose damped wobble on release
    const f = P.held ? 9 : 3.4, z = P.held ? 1 : 0.26;
    const w = TAU * f;
    const n = Math.max(1, Math.ceil(dt * 240));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      o.vx += (w * w * (gx - o.x) - 2 * z * w * o.vx) * h;
      o.vy += (w * w * (gy - o.y) - 2 * z * w * o.vy) * h;
      o.x += o.vx * h;
      o.y += o.vy * h;
    }
    // no interpenetration: hands / arms stay out of the torso ellipse and the head sphere
    if (P.name.startsWith('hand') || P.name.startsWith('arm')) {
      for (const [cx, cy, rx, ry] of [[this.pos.x, this.pos.y + s * 0.02, s * 0.2, s * 0.28], [this.pos.x, this.pos.y - s * 0.37, s * 0.17, s * 0.17]]) {
        const qx = restX + o.x - cx, qy = restY + o.y - cy;
        const e = Math.hypot(qx / rx, qy / ry);
        if (e < 1 && e > 1e-4) {
          o.x += qx / e - qx;
          o.y += qy / e - qy;
          o.vx *= 0.5;
          o.vy *= 0.5;
        }
      }
    }
    this.tug.x = damp(this.tug.x, ex * 0.85, 7, dt);
    this.tug.y = damp(this.tug.y, ey * 0.85, 7, dt);
    // px → world offsets for the controller
    const k = this.env.toWorld(100, 0, this.v3a).x - this.env.toWorld(0, 0, this.v3b).x;
    const kw = k / 100;
    while (this.pv.length < 3) this.pv.push(this.v3a.clone());
    const off = this.pv[0].set(o.x * kw, -o.y * kw, 0);
    const parts: NonNullable<RobotDrive['parts']> = {};
    const nm = P.name;
    if (nm === 'head') parts.head = off;
    else if (nm === 'antL') parts.antL = off;
    else if (nm === 'antR') parts.antR = off;
    else if (nm === 'armL') parts.armL = off;
    else if (nm === 'armR') parts.armR = off;
    else {
      const side = nm === 'handL' ? 'L' : 'R';
      const armOff = this.pv[1].copy(off).multiplyScalar(0.35);
      if (side === 'L') parts.armL = armOff;
      else parts.armR = armOff;
      const to = this.env.toWorld(restX + o.x, restY + o.y, this.pv[2], 0.1 * (s / 300));
      const wgt = P.held ? 1 : clamp(Math.hypot(o.x, o.y) / (s * 0.05), 0, 1);
      const req = { to, w: wgt, mode: 'reach' as const };
      if (side === 'L') {
        this.drive.ikL = req;
        this.drive.handL = P.held ? 'claw' : 'spread';
      } else {
        this.drive.ikR = req;
        this.drive.handR = P.held ? 'claw' : 'spread';
      }
    }
    this.drive.parts = parts;
    this.drive.loose = Math.max(this.drive.loose ?? 0, 0.6);
    if (!P.held && Math.hypot(o.x, o.y) < 0.4 && Math.hypot(o.vx, o.vy) < 6) {
      this.part = null;
      o.x = o.y = o.vx = o.vy = 0;
      if (this.ctl && this.state === 'idle') this.ctl.autoOn = true;
    }
  }

  /* ------------------------------------------------------------------ coding on a laptop */
  private lookAt: { x: number; y: number } | null = null;
  private codeYaw = 0;
  private lapOut: LaptopState = { visible: false, x: 0, y: 0, z: 0.38, yaw: 0, pitch: 0.55, roll: 0, lid: 0, glow: 0, typing: 0, keys: 0, keySide: 'L' };
  private edgePoint() {
    const s = this.env.size();
    const home = this.fracToPx(this.homes.get(this.zoneName) ?? this.defaultHome());
    return this.clampPx(this.W - s * 0.4, home.y);
  }
  startCode() {
    if (this.code || this.o.reducedMotion) return;
    this.abortVisit();
    this.lastCodeT = this.time;
    this.code = { phase: 'toEdge', t: 0, tapL: 0, tapR: 0.07, poseL: false, poseR: false, tapT: 0.3, strikeT: 0, lastSide: 'R' };
    this.state = 'code';
    if (this.ctl) {
      this.ctl.autoOn = false;
      this.ctl.showcaseOn = false;
    }
    const e = this.edgePoint();
    this.fly(e.x, e.y, { T: 1.0, arc: 0.12, flip: 'none', onDone: () => this.codePhase('reach') });
  }
  private codePhase(ph: string) {
    if (!this.code) return;
    this.code.phase = ph;
    this.code.t = 0;
    const s = this.env.size();
    if (ph === 'reach') {
      // the laptop waits just beyond the right edge
      const e = this.edgePoint();
      this.lap.visible = true;
      this.lap.attached = false;
      this.lap.free = false;
      this.lap.x = this.W + s * 0.62;
      this.lap.y = e.y + s * 0.2;
      this.lap.sx = this.lap.x; // glide-in start (off-screen right)
      this.lap.sy = this.lap.y;
      this.lap.lid = 0;
      this.lap.glow = 0;
      this.lap.k = 0;
      this.lapSO.snap(this.lap.x, this.lap.y);
    } else if (ph === 'carry') {
      const home = this.fracToPx(this.homes.get(this.zoneName) ?? this.defaultHome());
      // coding spot: home, nudged right + down so the laptop clears the headline's right
      // end (the headline runs wide on desktop) instead of covering "interfaces / engineering"
      this.spot = this.pxToFrac(home.x + s * 0.16, home.y + s * 0.05);
      this.fly(home.x, home.y, { T: 1.5, arc: -0.12, flip: 'none', onDone: () => this.codePhase('open') });
    } else if (ph === 'nod') this.ctl?.play('nod');
    else if (ph === 'toEdge2') {
      const e = this.edgePoint();
      this.fly(e.x, e.y, { T: 1.2, arc: 0.1, flip: 'none', onDone: () => this.codePhase('push') });
    }
  }
  private stepCode(dt: number): { x: number; y: number } {
    const c = this.code!;
    c.t += dt;
    const s = this.env.size();
    let x = this.pos.x, y = this.pos.y;
    const D: Record<string, number> = { reach: 1.25, open: 1.1, type: 3.0, think: 1.6, type2: 2.2, nod: 1.1, close: 0.9, push: 1.5, held: 1e9 };
    const T = D[c.phase] ?? 1;
    const u = clamp(c.t / T, 0, 1);
    if (c.phase === 'reach') {
      const e = this.edgePoint();
      x = e.x;
      // the laptop glides in from the right edge toward the robot's hand on one
      // ease-in-out — it arrives with ~zero velocity instead of springing at the robot
      if (!this.lap.attached) {
        const g = ease(clamp(u / 0.55, 0, 1));
        this.lap.x = lerp(this.lap.sx, e.x + s * 0.55, g);
        this.lap.y = lerp(this.lap.sy, e.y + s * 0.2, g);
        this.lapSO.snap(this.lap.x, this.lap.y);
        if (u >= 0.55) {
          this.lap.attached = true;
          this.lapSO.set(2.0, 0.7, 0);
        }
      }
      // body dips under the load right after it takes the laptop
      y = e.y + s * 0.055 * Math.sin(Math.PI * smooth(0.55, 1, u));
    }
    const next: Record<string, string> = { reach: 'carry', open: 'type', type: 'think', think: 'type2', type2: 'nod', nod: 'close', close: 'toEdge2' };
    if (u >= 1 && next[c.phase]) this.codePhase(next[c.phase]);
    else if (u >= 1 && c.phase === 'push') {
      this.endCode(false);
      const home = this.fracToPx(this.homes.get(this.zoneName) ?? this.defaultHome());
      this.spot = this.pxToFrac(home.x, home.y);
      this.fly(home.x, home.y, { T: 1.2, flip: 'none', onDone: () => this.scheduleBeat(0.8) });
    } else if (c.phase === 'push') {
      // The body itself pushes: it travels right with the laptop, half out of the
      // frame, so the hand never has to let go before the laptop is off-screen.
      // A short wind-up dip first (weight into the push), then one ease-in-out.
      const e = this.edgePoint();
      const g = ease(clamp((u - 0.08) / 0.92, 0, 1));
      x = lerp(e.x, this.W + s * 0.34, g);
      y = e.y + s * 0.03 * Math.sin(Math.PI * clamp(u / 0.25, 0, 1)) - s * 0.02 * g;
    } else if (c.phase !== 'reach') {
      const p = this.fracToPx(this.spot);
      x = p.x;
      y = p.y + Math.sin(this.time * 0.8) * s * 0.012;
    }
    return { x, y };
  }
  endCode(thrown: boolean) {
    if (!this.code) return;
    this.code = null;
    this.lastCodeT = this.time;
    this.lookAt = null;
    this.codeYaw = 0;
    if (this.lap.visible) {
      // let go physically: it keeps its momentum and glides out through the right edge (no vanishing)
      this.lap.attached = false;
      this.lap.free = true;
      this.lapFree.vx = clamp(this.lapSO.vx, 0, thrown ? 500 : 450); // velocity-matched: no instant fling
      this.lapFree.vy = this.lapSO.vy;
    }
    if (this.state === 'code') this.state = 'idle';
    if (this.ctl) {
      this.ctl.autoOn = true;
      this.ctl.showcaseOn = true;
    }
  }
  private lapFree = { vx: 0, vy: 0 };
  private lapYaw = Math.PI;
  private lapZ = 0.5;
  private stepLaptop(dt: number) {
    const L = this.lap, out = this.lapOut, c = this.code;
    const s = this.env.size();
    const u = s / 1.86; // px per model unit
    this.lookAt = null;
    if (!L.visible) {
      out.visible = false;
      return;
    }
    const ph = c?.phase ?? '';
    const typeK = ph === 'open' ? ease(clamp(c!.t / 1.0, 0, 1)) : ph === 'close' ? 1 - ease(clamp(c!.t / 0.8, 0, 1)) : /type|think|nod/.test(ph) ? 1 : ph === 'held' ? L.k : 0;
    L.k = typeK;
    // Physically correct coding pose (fix 2026-12-06): the laptop always faces the ROBOT (its user side toward the chest).
    //  carry  : robot faces the viewer, closed laptop held level in front of the chest (yaw = robot yaw + π)
    //  typing : robot turns to a 3/4 view (CODE_FACE), the laptop floats in front of its chest along its facing direction,
    //           screen toward the robot; a small cheat (CODE_CHEAT) turns the lid a little toward the camera so the
    //           screen + code glow are seen at an angle from the side; deck tipped slightly toward the robot.
    const T: Record<string, number | undefined> = {}; // (tuning overrides removed; values live in the CODE_* constants)
    const FACE = T.face ?? CODE_FACE, CHEAT = T.cheat ?? CODE_CHEAT;
    const rY = this.yawUser + this.yawFaceS; // the robot's actual facing this frame
    // laptop yaw: user side toward the robot (rY + π), lid turned CHEAT toward the camera while typing
    const yawL = rY + Math.PI + Math.sign(FACE || -1) * CHEAT * typeK;
    // place it so the front edge (user side) sits just in front of the chest along the robot's facing, keyboard under the hands
    const R0 = T.dist ?? CODE_DIST, hd = (0.38 / 2) * 1.4; // LAPTOP.D / 2 × the overlay scale (laptop.ts)
    const L0 = T.side ?? CODE_SIDE; // nudged toward the robot's own left (the near hand) so both hands land on the keys
    const cxT = Math.sin(rY) * R0 - Math.sin(yawL) * hd + Math.cos(rY) * L0, czT = Math.cos(rY) * R0 - Math.cos(yawL) * hd - Math.sin(rY) * L0;
    const cxC = Math.sin(rY) * 0.5, czC = Math.cos(rY) * 0.5;
    const lapCx = lerp(cxC, cxT, typeK), lapCz = lerp(czC, czT, typeK);
    const ox = lapCx * u;
    const oy = lerp(0.36 * u, (T.drop ?? CODE_DROP) * u, typeK);
    if (L.attached) {
      this.lapSO.update(dt, this.pos.x + ox, this.pos.y + oy);
      L.x = this.lapSO.x;
      L.y = this.lapSO.y;
    } else if (L.free) {
      // free glide to the right edge: gentle push, air drag, hover holds its height
      const F = this.lapFree;
      F.vx += (700 - F.vx) * (1 - Math.exp(-1.2 * dt));
      F.vy *= Math.exp(-3 * dt);
      L.x += F.vx * dt;
      L.y += F.vy * dt;
      this.lapSO.snap(L.x, L.y);
      L.lid = damp(L.lid, 0, 2.2, dt); // gentle close on the way out, not a snap shut
      L.glow = damp(L.glow, 0, 3, dt);
      if (L.x > this.W + s * 0.9) L.visible = false;
    }
    if (ph === 'open') {
      L.lid = ease(smooth(0.3, 1, c!.t / 1.1));
      L.glow = smooth(0.55, 1, c!.t / 1.1);
    } else if (ph === 'close') {
      L.glow = 1 - smooth(0, 0.4, c!.t / 0.9);
      L.lid = 1 - ease(smooth(0.15, 0.85, c!.t / 0.9));
    }
    const typing = ph === 'type' || ph === 'type2' ? 1 : ph === 'think' ? 0.15 : 0;
    L.typing = damp(L.typing, typing, 6, dt);
    // laptop sways with its own inertia (tilts against the follow acceleration)
    const vx = this.lapSO.vx, vy = this.lapSO.vy;
    out.visible = true;
    out.x = L.x;
    out.y = L.y;
    if (!L.free) {
      this.lapYaw = yawL;
      this.lapZ = lapCz;
    }
    out.z = this.lapZ;
    out.yaw = this.lapYaw;
    out.pitch = lerp(T.pitchC ?? -0.3, T.pitch ?? CODE_PITCH, typeK) + clamp(vy / 4000, -0.15, 0.15);
    out.roll = clamp(-vx / 3500, -0.2, 0.2);
    out.lid = L.lid;
    out.glow = L.glow;
    out.typing = L.typing;
    if (!c || ph === 'toEdge') return;
    // ---- hands
    const lp = this.env.laptopPoint;
    if (!lp) return;
    const d = this.drive;
    const carrying = L.attached && (ph === 'reach' || ph === 'carry' || ph === 'toEdge2' || ph === 'push' || ph === 'held' || ph === 'close' || ph === 'open');
    if (ph === 'reach' && !L.attached) {
      // reach toward the laptop as it glides in (not off-screen into the void)
      const wgt = smooth(0, 0.3, c.t / 1.25);
      d.ikR = { to: this.env.toWorld(L.x - s * 0.12, L.y + s * 0.05, this.pv3(0), 0.1), w: wgt, mode: 'aim' };
      d.handR = 'open';
    } else if (ph === 'push') {
      // Glued contact: the right hand stays ON the laptop's screen-left edge for
      // the whole push — its IK target is the laptop's actual grip point every
      // frame, and the laptop stays attached to the body, so hand and laptop
      // move as one with no gap and no free-floating glide. Release only once
      // the laptop is fully past the right edge.
      // same grip the right hand already holds from carry (yaw π: local L edge
      // is screen-right) — no hand-off, no jump, contact never breaks
      const gPush = lp('grip', 'L', 0, this.pv3(0));
      if (gPush) d.ikR = { to: gPush, w: 1, mode: 'reach' };
      d.handR = 'claw';
      const gLeft = lp('grip', 'R', 0, this.pv3(1));
      if (gLeft) d.ikL = { to: gLeft, w: 1 - smooth(0, 0.35, c.t / 1.5), mode: 'reach' };
      d.handL = 'claw';
      if (L.attached && L.x > this.W + s * 0.3) {
        L.attached = false;
        L.free = true;
        this.lapFree.vx = clamp(this.lapSO.vx, 0, 400);
        this.lapFree.vy = 0;
      }
    } else if (carrying && typeK < 0.5) {
      const gw = ph === 'reach' ? smooth(0.42, 0.7, c.t / 1.25) : 1;
      const gL = lp('grip', 'R', 0, this.pv3(0)), gR = lp('grip', 'L', 0, this.pv3(1)); // laptop faces the robot: its right edge is on the rig's L (screen-left) side
      if (gL) d.ikL = { to: gL, w: gw * (1 - typeK * 2), mode: 'reach' };
      if (gR) d.ikR = { to: gR, w: gw * (1 - typeK * 2), mode: 'reach' };
      d.handL = 'claw';
      d.handR = 'claw';
    } else if (typeK >= 0.5 || ph === 'type' || ph === 'type2' || ph === 'think' || ph === 'nod') {
      // typing: BOTH hands palm-down on the home row, alternating keystrokes L/R/L/R in a
      // human rhythm (~5–8 keys/s, occasional double on one hand). Each strike dips the
      // striking finger AND its keycap together and advances the caret one character, so the
      // code on screen appears exactly as typed. Wrists stay put — only fingers move.
      const typingNow = (ph === 'type' || ph === 'type2') && L.typing > 0.5;
      if (typingNow) {
        c.tapT -= dt;
        c.strikeT -= dt;
        if (c.strikeT <= 0) { c.poseL = false; c.poseR = false; }
        if (c.tapT <= 0) {
          // alternate hands (80%), sometimes two in a row on the same hand (20%)
          const side: 'L' | 'R' = Math.random() < 0.8 ? (c.lastSide === 'L' ? 'R' : 'L') : c.lastSide;
          c.lastSide = side;
          if (side === 'L') c.poseL = true; else c.poseR = true;
          c.strikeT = 0.09; // the striking finger stays down briefly
          c.tapT = 0.09 + Math.random() * 0.09;
          out.keys += 1;
          out.keySide = side;
        }
      } else {
        c.poseL = false;
        c.poseR = false;
      }
      const tw = smooth(0.5, 1, typeK);
      // palm-down: roll each forearm ~80° about its own axis so the palm faces the keyboard,
      // not the camera (bind pose has the palms facing inward — GLB inspection: fingers -Y,
      // palm +X left / -X right; a ∓90° roll about the forearm axis brings the palm down)
      const twist = 1.4 * tw;
      // laptop turned around (|yaw| > 90°): its local left key half is on the robot's other side
      const kL = lp('key', 'R', this.time * 1.3, this.pv3(0));
      if (kL) {
        if (c.poseL && L.typing > 0.5) kL.y -= 0.003 * (s / 300);
        d.ikL = { to: kL, w: tw, mode: 'reach', twist: -twist };
      }
      d.handL = L.typing > 0.5 ? (c.poseL ? 'typePress' : 'type') : 'type';
      if (ph === 'think') {
        const k = 0.85 * Math.min(smooth(0, 0.3, c.t / 1.6), 1 - smooth(0.8, 1, c.t / 1.6));
        // the near hand (robot's own left = rig R when it faces the viewer's left) comes up to the chin, in front of the turned head
        const kpx = this.env.toWorld(1, 0, this.pv3(2)).x - this.env.toWorld(0, 0, this.pv3(3)).x;
        const fY = this.yawUser + this.yawFaceS;
        d.ikR = { to: this.env.toWorld(this.pos.x + Math.sin(fY) * 0.2 * u, this.pos.y - s * 0.21, this.pv3(1), Math.cos(fY) * 0.24 * u * kpx), w: k, mode: 'reach' };
        d.handR = 'point';
        this.lookAt = { x: this.pos.x + Math.sin(this.yawUser + this.yawFaceS) * s * 0.5, y: this.pos.y - s * 0.95 }; // eyes up, thinking
        d.headPitch = -6 * k;
      } else {
        const kR = lp('key', 'L', this.time * 1.1 + 2, this.pv3(1));
        if (kR) {
          if (c.poseR && L.typing > 0.5) kR.y -= 0.003 * (s / 300);
          d.ikR = { to: kR, w: tw, mode: 'reach', twist };
        }
        d.handR = L.typing > 0.5 ? (c.poseR ? 'typePress' : 'type') : 'type';
        this.lookAt = { x: this.pos.x + (T.lookX ?? 0) * s, y: this.pos.y - s * 0.37 + (T.lookY ?? CODE_LOOK_Y) * s }; // head tilts down at the screen in front of it (body already faces it)
        d.headPitch = CODE_HEAD_DOWN * smooth(0.3, 1, typeK);
      }
    }
    this.codeYaw = lerp(0, FACE, typeK);
    d.look = 1;
  }
  private pvs: Vector3[] = [];
  private pv3(i: number) {
    while (this.pvs.length <= i) this.pvs.push(this.v3a.clone());
    return this.pvs[i];
  }

  /* ------------------------------------------------------------------ main step */
  update(dt: number, W: number, H: number): RoamOutput {
    dt = clamp(dt, 1e-4, 1 / 20);
    this.time += dt;
    this.W = W;
    this.H = H;
    this.drive = {};
    const s = this.env.size();
    const ctl = this.ctl;
    const reduce = this.o.reducedMotion;
    const roam = this.o.roam && !reduce;

    // zone tracking
    const z = this.pickZone();
    const prog = this.heroProgress();
    const zoneOk = z && z.vis >= 0.35 ? z : null;
    const firstZone = this.zones()[0];
    const inHero = !!zoneOk && (zoneOk.el === null || zoneOk.el === firstZone || zoneOk.name === 'hero');
    this.zone = zoneOk ?? this.zone;
    if (this.state === 'boot') {
      // fast first entrance (fix 8): drop in from just above home on the body spring
      // (SO2 f=2.2, z=0.62 — settles in ~0.5 s with a small overshoot, no pop) while the
      // controller's boot intro plays on top once it lands
      this.zone = z;
      this.zoneName = z?.name ?? 'hero';
      const p = this.fracToPx(this.homes.get(this.zoneName) ?? this.defaultHome());
      this.pos.snap(p.x, p.y - s * 0.55);
      this.spot = this.pxToFrac(p.x, p.y); // rest where it booted (home slot on phones)
      this.visible = true;
      this.state = 'idle';
      this.startedAt = this.time;
      this.nextBeat = this.time + 4.2;
    }

    // zone change → fly away / enter
    const wanted = zoneOk ? zoneOk.name : '';
    if (wanted !== this.zoneName && !(this.state === 'held' || this.state === 'thrown')) {
      const leaving = this.zoneName;
      this.zoneName = wanted;
      this.abortVisit();
      if (this.code) this.endCode(true);
      if (!wanted) {
        // nothing to live in (e.g. Selected Work): after the hero the scroll exit already took it away; from other zones it flies off
        if (leaving === 'hero' || !this.visible) this.visible = false;
        else this.fly(W + s, -s * 0.8, { T: 1.1, flip: 'none', onDone: () => (this.visible = false) });
      } else if (wanted === 'hero' || inHero) {
        // back in the hero (scrolling up): ease back into the home slot on one
        // smooth ease-in-out flight — no snap, no spring swoop
        this.visible = true;
        this.flight = null;
        this.spot = { ...(this.homes.get(wanted) ?? this.defaultHome()) };
        const home = this.fracToPx(this.spot);
        this.fly(home.x, home.y, { T: 1.15, flip: 'none', onDone: () => this.scheduleBeat(1.2) });
      } else {
        // entering another zone (contact): spiral in from the top-right, land near the form, point at it
        this.visible = true;
        this.pos.snap(W + s * 0.8, -s * 0.9);
        const tg = this.targets();
        const form = tg.find((e) => /input|textarea/i.test(e.tagName)) ?? tg[0] ?? null;
        let land = this.fracToPx(this.homes.get(wanted) ?? this.defaultHome());
        // a reserved slot in this zone wins: land in the free space and point at the form from there
        if (this.homeSlot()) {
          // keep `land` (defaultHome() already resolved the slot)
        } else if (form) {
          const r = form.getBoundingClientRect();
          const side = r.left + r.width / 2 > W * 0.55 ? -1 : 1;
          land = this.clampPx(side > 0 ? r.right + s * 0.5 : r.left - s * 0.5, r.top + r.height / 2);
        }
        this.spot = this.pxToFrac(land.x, land.y);
        this.state = 'enter';
        this.fly(land.x, land.y, {
          T: 1.6,
          arc: 0.45,
          flip: 'none', // calm professional entrance: no showy flip on arrival
          onDone: () => {
            this.state = 'idle';
            ctl?.burst(1);
            this.enterPointT = 0;
            this.lastVisitEl = form;
            this.scheduleBeat(1.6);
          },
        });
      }
    }

    // ---------------- position by state
    let tx = this.pos.x, ty = this.pos.y;
    let scrollP = 0;
    if (this.state === 'held') {
      const h = this.held;
      tx = h.px - h.ox;
      ty = h.py - h.oy;
      this.drive.held = true;
      this.drive.loose = 1;
      this.drive.look = 0.6;
      this.drive.thrust = 0.9;
      this.drive.trail = 1.4;
      const vx = this.pos.vx, vy = this.pos.vy;
      this.tilt.z = damp(this.tilt.z, clamp(-vx / 1400, -0.7, 0.7), 10, dt);
      this.tilt.x = damp(this.tilt.x, clamp(vy / 2000, -0.4, 0.4), 10, dt);
    } else if (this.state === 'thrown') {
      const P = this.ph;
      P.acc += dt;
      const h = 1 / 120;
      while (P.acc >= h) {
        this.physStep(h);
        P.acc -= h;
      }
      const al = P.acc / h; // interpolate between the last two physics states (smooth at any fps)
      tx = lerp(P.px, P.x, al);
      ty = lerp(P.py, P.y, al);
      this.pos.snap(tx, ty);
      this.pos.vx = P.vx;
      this.pos.vy = P.vy;
      this.drive.loose = 1;
      this.drive.look = P.phase === 'fly' ? 0 : 0.5;
      this.drive.trail = 2;
      this.drive.thrust = P.phase === 'fly' ? 0.25 : 1.3 - 0.6 * smooth(0, 0.8, P.recT);
      this.drive.handL = P.phase === 'fly' ? 'spread' : 'open';
      this.drive.handR = P.phase === 'fly' ? 'spread' : 'open';
      if (P.phase === 'recover' && P.recT > 0.6 && Math.hypot(P.vx, P.vy) < 90 && Math.abs(P.tx - P.ax) + Math.abs(P.tz - P.az) < 0.06) {
        // upright again: drop the full turns (identical orientation → no pop) and fly back home
        this.tilt.x = P.ax - P.tx;
        this.tilt.z = P.az - P.tz;
        this.state = 'idle';
        this.pos.set(2.2, 0.62, -0.35);
        this.pos.vx = P.vx;
        this.pos.vy = P.vy;
        this.spot = { ...(this.homes.get(this.zoneName) ?? this.defaultHome()) };
        const home = this.fracToPx(this.spot);
        this.fly(home.x, home.y, { T: 1.3, arc: 0.25, flip: 'none', onDone: () => { this.ctl?.play('nod'); this.scheduleBeat(1.2); } });
      }
    } else if (this.state === 'recover') {
      this.recoverT += dt;
      const u = clamp(this.recoverT / 0.9, 0, 1);
      this.drive.thrust = 1.2 * (1 - u) + 0.4;
      this.drive.handL = u < 0.6 ? 'spread' : 'relax';
      this.drive.handR = u < 0.6 ? 'spread' : 'relax';
      if (u >= 1) {
        this.state = 'idle';
        if (ctl) ctl.autoOn = true;
        if (Math.random() < 0.5) ctl?.play('nod');
      }
    } else if (this.state === 'code' && this.code && !this.flight) {
      const p = this.stepCode(dt);
      tx = p.x;
      ty = p.y;
    } else if (this.flight) {
      const p = this.stepFlight(dt);
      tx = p.x;
      ty = p.y;
    } else if (this.state === 'visit' && this.visit) {
      const p = this.stepVisit(dt);
      tx = p.x;
      ty = p.y;
    } else if (this.visible) {
      // resting spot follows the page (zone-anchored), drifting softly so it never looks parked.
      // the drift is deliberately irregular — slow breathing amplitude + incommensurate
      // wander terms — so the hover never reads as a perfect sine loop
      const p = this.fracToPx(this.spot);
      const dr = s * 0.06;
      const br = 0.72 + 0.28 * Math.sin(this.time * 0.13 + 1.7); // slow breathing
      const wob = Math.sin(this.time * 0.31 + 0.6) * 0.5 + Math.sin(this.time * 0.083 + 2.2) * 0.5; // slow wander
      tx = p.x + (Math.sin(this.time * 0.53) * dr + Math.sin(this.time * 1.31 + 1) * dr * 0.4) * br + wob * dr * 0.35;
      ty = p.y + Math.sin(this.time * 0.71 + 2) * dr * 0.7 * br + Math.sin(this.time * 0.17 + 0.9) * dr * 0.25;
      if (roam && this.zoneName && this.time >= this.nextBeat && !(ctl?.busy && /boost_flip|orbit_spin|power_up|scan_sweep|dash|intro_boot/.test(ctl.gesture))) this.beat();
    }

    // grabbed part: spring joint with a soft limit; the excess pull tugs the whole body (with real lag)
    this.stepPart(dt);
    tx += this.tug.x;
    ty += this.tug.y;

    // hero exit scrubbed by scroll (reversible): the robot rides up with the page and spirals off to the top-right
    if (inHero && prog > 0.001 && this.state !== 'held' && this.state !== 'thrown') {
      if (this.visit) this.abortVisit();
      if (this.code) this.endCode(true);
      if (this.flight && this.state !== 'enter') this.flight = null;
      scrollP = prog;
      const p = this.fracToPx(this.spot);
      const e = prog * prog;
      tx = lerp(p.x, W + s * 0.9, e) + Math.sin(prog * Math.PI) * s * 0.35;
      ty = lerp(p.y, -s * 1.0, smooth(0.05, 1, prog));
      if (reduce) {
        tx = p.x;
        ty = p.y;
      }
      this.alpha = reduce ? 1 - smooth(0.2, 0.7, prog) : 1;
      this.nextBeat = this.time + 1.5;
      if (ctl) ctl.autoOn = false;
      this.pos.snap(lerp(this.pos.x, tx, Math.min(1, dt * 14)), lerp(this.pos.y, ty, Math.min(1, dt * 14)));
    } else {
      this.alpha = damp(this.alpha, 1, 6, dt);
      if (inHero && this.state === 'idle' && ctl && !ctl.autoOn && !this.flight) ctl.autoOn = true;
      // dynamics: anticipation on departures, overshoot + settle on arrivals
      if (this.state !== 'thrown') this.pos.update(dt, tx, ty);
    }

    // showcase moves travel across the page (dash / boost / orbit drift)
    const g = ctl?.gesture ?? '';
    if (g !== this.lastGesture) {
      this.lastGesture = g;
      if (roam && this.state === 'idle' && !this.flight && prog < 0.01) {
        const r = this.zoneBox();
        if (g === 'dash') {
          const dir = this.pos.x > W / 2 ? -1 : 1;
          const p = this.clampPx(this.pos.x + dir * Math.min(r.width * 0.35, s * 2.2), this.pos.y);
          const t0 = this.time;
          this.later(0.55, () => this.time - t0 < 1 && this.fly(p.x, p.y, { T: 0.75, arc: 0.06, flip: 'none' }));
          this.spot = this.pxToFrac(p.x, p.y);
        } else if (g === 'boost_flip') {
          const p = this.freeSpot(0.12);
          this.later(0.9, () => this.fly(p.x, p.y, { T: 1.4, arc: 0.5, flip: 'none' }));
          this.spot = this.pxToFrac(p.x, p.y);
        }
      }
    }
    this.runLater();

    // contact entrance: point at the form right after landing
    if (this.enterPointT >= 0) {
      this.enterPointT += dt;
      const el = this.lastVisitEl;
      const u = this.enterPointT;
      if (el && u < 2.6) {
        const r = el.getBoundingClientRect();
        const side = r.left + r.width / 2 > this.pos.x ? 1 : -1; // element to the robot's screen-right?
        const hand: 'L' | 'R' = side > 0 ? 'R' : 'L';
        const wgt = Math.min(smooth(0.15, 0.5, u), 1 - smooth(2.1, 2.6, u));
        const p = this.env.toWorld(side > 0 ? r.left : r.right, r.top + r.height / 2, this.wv.a, 0.1);
        const req = { to: p.clone(), w: wgt, mode: 'aim' as const };
        if (hand === 'L') {
          this.drive.ikL = req;
          this.drive.handL = 'point';
        } else {
          this.drive.ikR = req;
          this.drive.handR = 'point';
        }
        this.yawFace = side * 0.45 * wgt;
        if (u > 1.2 && u - dt <= 1.2) ctl?.play('nod');
      } else {
        this.enterPointT = -1;
        this.yawFace = 0;
      }
    }

    // ---------------- rotations: banking from lateral motion, flips, user yaw (persistent), facing targets
    if (this.state !== 'held' && this.state !== 'thrown') {
      const bank = clamp(-this.pos.vx / 1800, -0.55, 0.55);
      const pitch = clamp(this.pos.vy / 2600, -0.3, 0.3);
      this.tilt.z = damp(this.tilt.z, bank, 7, dt);
      this.tilt.x = damp(this.tilt.x, pitch + this.pitchUser, 5, dt);
    }
    if (!this.held.on || !this.held.rotating) {
      this.yawUser += this.yawUserVel * dt;
      this.yawUserVel *= Math.exp(-2.4 * dt);
    }
    this.spinExtra = damp(this.spinExtra, 0, this.state === 'recover' ? 5 : 3, dt);
    if (this.state === 'code' && this.code) this.yawFace = this.codeYaw;
    const faceYaw = this.state === 'visit' || this.state === 'code' || this.enterPointT >= 0 ? this.yawFace : clamp(this.pos.vx / 2400, -0.6, 0.6);
    this.yawFaceS = damp(this.yawFaceS, faceYaw, 5, dt);
    let rotX = this.tilt.x, rotY = this.yawUser + this.yawFaceS, rotZ = this.tilt.z;
    if (this.state === 'thrown') {
      const al = this.ph.acc * 120;
      rotX = lerp(this.ph.pax, this.ph.ax, al);
      rotZ = lerp(this.ph.paz, this.ph.az, al);
    } else if (this.state === 'recover') {
      rotZ += this.spinExtra;
      rotY += Math.sin(this.recoverT * 7) * (1 - clamp(this.recoverT / 0.9, 0, 1)) * 0.4;
    }
    if (this.flipAxis === 'front' || this.flipAxis === 'back') rotX += this.flipAng;
    else if (this.flipAxis === 'barrel') rotZ += this.flipAng;
    else if (this.flipAxis === 'spin') rotY += this.flipAng;

    // controller look input: pointer relative to the head on screen
    let ptr: { x: number; y: number } | null = null;
    const look = this.lookAt ?? this.pointer;
    if (look) {
      const hx = this.pos.x, hy = this.pos.y - s * 0.37;
      ptr = { x: clamp((look.x - hx) / (s * 1.4), -1.3, 1.3), y: clamp((hy - look.y) / (s * 1.4), -1.3, 1.3) };
    }
    // ground pool: a soft light on the "floor" under the robot (drops off as it flies high)
    if (this.drive.ground === undefined) this.drive.ground = this.state === 'idle' || this.state === 'visit' ? 1 : 0.5;
    if (this.drive.thrust === undefined) this.drive.thrust = 0.45 + 0.35 * clamp(Math.hypot(this.pos.vx, this.pos.vy) / 900, 0, 1);
    // spool the emitter + trail up/down (rate ~5/s) instead of stepping them between states
    this.thrustSm = damp(this.thrustSm, this.drive.thrust, 5, dt);
    this.drive.thrust = this.thrustSm;
    if (this.drive.trail !== undefined) {
      this.trailSm = damp(this.trailSm, this.drive.trail, 6, dt);
      this.drive.trail = this.trailSm;
    }

    this.stepLaptop(dt);
    // autonomy: a showcase move at least every ~13 s, coding at home now and then (no clicks needed)
    if (g && /boost_flip|orbit_spin|power_up|scan_sweep|dash/.test(g)) this.lastShowcaseT = this.time;
    if (roam && this.state === 'idle' && !this.flight && !this.part && prog < 0.01 && this.visible && this.time - this.lastShowcaseT > 13 && !(ctl?.busy)) {
      this.lastShowcaseT = this.time;
      ctl?.randomShowcase();
    }
    this.driveFx(dt);
    const busy = this.visible || this.fx.active;
    return (this.lastOut = {
      x: this.pos.x,
      y: this.pos.y,
      rotX,
      rotY,
      rotZ,
      visible: this.visible,
      alpha: this.alpha,
      scrollProgress: scrollP,
      pointer: ptr,
      drive: this.drive,
      busy,
      laptop: this.lapOut,
    });
  }
  /** last frame output (QA probes) */
  lastOut: RoamOutput | null = null;
  private yawFaceS = 0;
  private v3a: Vector3;
  private v3b: Vector3;
  private laterQ: { at: number; fn: () => void }[] = [];
  private later(sec: number, fn: () => void) {
    this.laterQ.push({ at: this.time + sec, fn });
  }
  private runLater() {
    for (let i = this.laterQ.length - 1; i >= 0; i--)
      if (this.time >= this.laterQ[i].at) {
        const f = this.laterQ[i].fn;
        this.laterQ.splice(i, 1);
        f();
      }
  }

  /** Scripted control for demos / tests. */
  script = {
    visit: (el: HTMLElement) => this.startVisit(el),
    flyTo: (x: number, y: number, flip: Flip = 'none') => this.fly(x, y, { flip, onDone: () => this.scheduleBeat() }),
    pauseRoam: (v: boolean) => {
      this.o.roam = !v;
    },
    zigzag: () => {
      const s = this.env.size();
      const back = { x: this.pos.x, y: this.pos.y };
      const far = this.clampPx(this.pos.x > this.W / 2 ? s * 0.8 : this.W - s * 0.8, this.pos.y - s * 0.1);
      this.fly(far.x, far.y, { T: 1.15, arc: 0.22, flip: 'barrel', onDone: () => this.fly(back.x, back.y, { T: 1.2, arc: -0.2, flip: 'front' }) });
    },
    state: () => this.state,
    code: () => this.startCode(),
    anchor: (n: PartName) => this.anchors[n] ?? null,
    home: () => this.fracToPx(this.homes.get(this.zoneName) ?? this.defaultHome()),
    throwAt: (vx: number, vy: number) => this.startThrow(vx, vy),
    pos: () => ({ x: this.pos.x, y: this.pos.y }),
  };

  dispose() {
    this.abortVisit();
    this.fx.clear();
  }
}
