/**
 * RoamBrain — locomotion over the WHOLE page for the overlay robot (screen-space, framework-agnostic).
 *
 *  - zones:   [data-robot-zone="hero" | "contact" | …]  the robot lives in the most visible zone, flies away between zones
 *  - targets: [data-robot-target] (+ data-robot-effect="ripple|scan|bounce|underline|circle|pulse|push|highlight")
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
}

export type PartName = 'head' | 'antL' | 'antR' | 'handL' | 'handR' | 'armL' | 'armR';
export type Anchors = Partial<Record<PartName, { x: number; y: number }>>;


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
  /** phone light mode: home = [data-robot-home] slot, else peek from the edge */
  lite?: boolean;
  /** RTL page: the robot's designated side mirrors (home fractions flip). */
  rtl?: boolean;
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

const EFFECTS: TextEffect[] = ['ripple', 'scan', 'bounce', 'push', 'underline', 'circle', 'pulse', 'highlight'];

function defaultEffect(el: HTMLElement): TextEffect {
  const tag = el.tagName.toLowerCase();
  if (tag === 'button' || tag === 'a' || el.getAttribute('role') === 'button') return 'pulse';
  if (tag === 'input' || tag === 'textarea' || tag === 'select') return 'highlight';
  if (/^h[1-3]$/.test(tag)) return 'scan';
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
  private state: 'boot' | 'idle' | 'fly' | 'visit' | 'held' | 'thrown' | 'recover' | 'away' | 'enter' = 'boot';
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
  private lastShowcaseT = 0;
  private pointer: { x: number; y: number } | null = null;
  /** Document-space rects, refreshed at most every 2 s. Per-frame code
   *  converts with scrollY arithmetic instead of forcing layout with
   *  getBoundingClientRect after the overlay's style writes. */
  private targetsCache: { t: number; list: HTMLElement[]; text: DOMRect[] } = { t: -1, list: [], text: [] };
  private zonesCache: { t: number; w: number; els: HTMLElement[]; doc: DOMRect[] } | null = null;
  private visitRect: { t: number; doc: DOMRect } | null = null;
  private lastVisitEl: HTMLElement | null = null;
  /** recent flight destinations: new spots are scored away from these, so
   *  the robot does not fall into a there-and-back pattern */
  private recentSpots: { x: number; y: number }[] = [];
  /** idle drift personality, re-rolled on every arrival */
  private drift = { a: 0.06, f1: 0.53, f2: 1.31, p1: 0, p2: 1, wob: 0.31 };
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
  private docRect(el: HTMLElement): DOMRect {
    const r = el.getBoundingClientRect();
    return new DOMRect(r.left + window.scrollX, r.top + window.scrollY, r.width, r.height);
  }
  private viewRect(doc: DOMRect): DOMRect {
    return new DOMRect(doc.left - window.scrollX, doc.top - window.scrollY, doc.width, doc.height);
  }
  private zones(): HTMLElement[] {
    if (!this.zonesCache || this.time - this.zonesCache.t > 2 || this.zonesCache.w !== this.W) {
      const els = Array.from(document.querySelectorAll<HTMLElement>('[data-robot-zone]'));
      this.zonesCache = { t: this.time, w: this.W, els, doc: els.map((e) => this.docRect(e)) };
    }
    return this.zonesCache.els;
  }
  private pickZone(): Zone | null {
    const els = this.zones();
    if (!els.length) return { el: null, name: 'hero', rect: new DOMRect(0, 0, this.W, this.H), vis: 1 };
    let best: Zone | null = null;
    for (let i = 0; i < els.length; i++) {
      const r = this.viewRect(this.zonesCache!.doc[i]);
      const vis = Math.max(0, Math.min(r.bottom, this.H) - Math.max(r.top, 0)) / Math.min(this.H, Math.max(1, r.height));
      const name = els[i].dataset.robotZone || 'zone';
      // phones: the robot lives above the contact section only — never enter it
      if (this.W < 768 && name === 'contact') continue;
      if (!best || vis > best.vis) best = { el: els[i], name, rect: r, vis };
      // keep the current zone's rect fresh even below the visibility bar
      if (this.zone && this.zone.name === name) this.zone = { ...this.zone, rect: r };
    }
    return best;
  }
  private heroProgress(): number {
    const els = this.zones();
    const idx = els.findIndex((e) => e.dataset.robotZone === 'hero');
    const doc = this.zonesCache!.doc[idx >= 0 ? idx : 0];
    if (!doc) return 0;
    const top = doc.top - window.scrollY;
    return clamp(-top / Math.max(1, doc.height * 0.62), 0, 1);
  }
  private targets(): HTMLElement[] {
    if (this.time - this.targetsCache.t > 2) {
      const root: ParentNode = this.zone?.el ?? document;
      const list = Array.from(root.querySelectorAll<HTMLElement>('[data-robot-target]')).filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 4 && r.bottom > 40 && r.top < this.H - 40 && r.right > 0 && r.left < this.W;
      });
      const text = Array.from(root.querySelectorAll<HTMLElement>('[data-robot-target],h1,h2,h3,p,li,input,textarea,button')).map((e) => this.docRect(e));
      this.targetsCache = { t: this.time, list, text };
    }
    return this.targetsCache.list;
  }
  /** Text rects in viewport space, converted from the document cache. */
  private textRects(): DOMRect[] {
    return this.targetsCache.text.map((d) => this.viewRect(d));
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
    // peek mode (phone, no home slot): may rest half outside its home edge
    // (right in LTR, left in RTL — the robot's designated side mirrors)
    const peek = this.peekHome && this.state !== 'visit' ? -s * 0.02 : mx;
    const ml = this.o.rtl ? peek : mx;
    const mr = this.o.rtl ? mx : peek;
    let maxY = this.H - mb;
    // phones: hard floor above the contact section — roaming, dragging and
    // throwing can never carry the robot into it or over its fields
    if (this.W < 768 && this.zonesCache) {
      const els = this.zonesCache.els;
      const ci = els.findIndex((e) => e.dataset.robotZone === 'contact');
      if (ci >= 0) {
        const contactTop = this.zonesCache.doc[ci].top - window.scrollY;
        maxY = Math.min(maxY, contactTop - mb);
      }
    }
    return { x: clamp(x, ml, this.W - mr), y: clamp(y, mt, Math.max(mt, maxY)) };
  }
  /** Mirror a home fraction into the current reading direction. */
  private dirHome(f: { x: number; y: number }) {
    return this.o.rtl ? { x: 1 - f.x, y: f.y } : { ...f };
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
  /** Random free spot in the visible part of the zone: away from text and
   *  interactive elements, away from where the robot is, and away from the
   *  last few places it went — destinations keep changing. */
  private freeSpot(minDist = 0.25): { x: number; y: number } {
    const s = this.env.size();
    const r = this.zoneBox();
    this.targets();
    const text = this.textRects();
    let best = this.clampPx(this.W * rand(0.2, 0.85), this.H * rand(0.3, 0.7)), bestScore = -1e9;
    for (let i = 0; i < 44; i++) {
      // mostly uniform over the zone, sometimes hugging an edge or a corner
      const edgeBias = Math.random() < 0.22;
      const x = edgeBias
        ? (Math.random() < 0.5 ? rand(Math.max(r.left, 0) + s * 0.4, Math.max(r.left, 0) + s * 1.1) : rand(Math.min(r.right, this.W) - s * 1.1, Math.min(r.right, this.W) - s * 0.4))
        : rand(Math.max(r.left, 0) + s * 0.4, Math.min(r.right, this.W) - s * 0.4);
      const y = rand(Math.max(r.top, 0) + s * 0.6, Math.min(r.bottom, this.H) - s * 0.6);
      const c = this.clampPx(x, y);
      let overlap = 0;
      for (const t of text) {
        const ox = Math.max(0, Math.min(c.x + s * 0.3, t.right) - Math.max(c.x - s * 0.3, t.left));
        const oy = Math.max(0, Math.min(c.y + s * 0.5, t.bottom) - Math.max(c.y - s * 0.5, t.top));
        overlap += ox * oy;
      }
      const d = Math.hypot(c.x - this.pos.x, c.y - this.pos.y) / Math.max(1, this.W);
      // novelty: distance from the last few destinations (newest weighs most)
      let novelty = 0;
      this.recentSpots.forEach((p, idx) => {
        const dd = Math.hypot(c.x - p.x, c.y - p.y) / Math.max(1, this.W);
        novelty += Math.min(dd, 0.6) * (1 - idx / (this.recentSpots.length + 1));
      });
      const score = -overlap / (s * s) * 2.2 + (d > minDist ? 0.35 : -1.2) + novelty * 0.55 + Math.random() * 0.45;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }
  /** Remember a destination so the next ones avoid it; re-roll idle drift. */
  private noteArrival(x: number, y: number) {
    this.recentSpots.unshift({ x, y });
    if (this.recentSpots.length > 7) this.recentSpots.length = 7;
    this.drift = {
      a: rand(0.035, 0.085), f1: rand(0.38, 0.72), f2: rand(0.95, 1.7),
      p1: rand(0, TAU), p2: rand(0, TAU), wob: rand(0.18, 0.45),
    };
  }

  /* ------------------------------------------------------------------ flights */
  private fly(x1: number, y1: number, opts: { T?: number; arc?: number; flip?: Flip; onDone?: () => void } = {}) {
    const x0 = this.pos.x, y0 = this.pos.y;
    const d = Math.hypot(x1 - x0, y1 - y0);
    const s = this.env.size();
    const T = (opts.T ?? clamp(0.55 + d / 900, 0.7, 1.7)) * rand(0.82, 1.28);
    const arc = opts.arc ?? rand(0.1, 0.46) * (Math.random() < 0.5 ? -1 : 1);
    // control point: midpoint pushed perpendicular (and a bit upward: flying things arc up)
    const along = rand(0.3, 0.7); // control point anywhere along the route, not always the middle
    const mx = x0 + (x1 - x0) * along, my = y0 + (y1 - y0) * along;
    const nx = -(y1 - y0) / Math.max(1, d), ny = (x1 - x0) / Math.max(1, d);
    const cx = mx + nx * d * arc, cy = my + ny * d * arc - Math.min(d * 0.25, s * 0.6);
    const flip = opts.flip ?? (d > s * rand(1.0, 1.8) && Math.random() < rand(0.3, 0.7) ? pick<Flip>([['front', rand(0.6, 1.4)], ['back', rand(0.6, 1.4)], ['barrel', rand(0.7, 1.6)], ['spin', rand(0.5, 1.2)]]) : 'none');
    // anticipation: before a big visible move the robot shifts its weight back for
    // a beat (a wind-up), so departures read as physical instead of linear starts
    const big = d > s * 0.9 && this.state !== 'enter';
    const antDur = big ? rand(0.12, 0.32) : 0;
    this.flight = { x0, y0, x1, y1, cx, cy, t: 0, T, flip, flipDir: x1 > x0 ? 1 : -1, onDone: opts.onDone, antT: antDur, antDur, dx: (x1 - x0) / Math.max(1, d), dy: (y1 - y0) / Math.max(1, d), dist: d };
    this.noteArrival(x1, y1);
    this.state = this.state === 'enter' ? this.state : 'fly';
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
      if (this.ctl) this.ctl.autoOn = true;
      done?.();
    }
    return { x, y };
  }

  /* ------------------------------------------------------------------ beats */
  private scheduleBeat(k = 1) {
    const [a, b] = this.o.roamInterval;
    // uneven rhythm: sometimes quick, sometimes a long thoughtful pause
    const stretch = Math.random() < 0.18 ? rand(1.8, 3.2) : rand(0.55, 1.7);
    this.nextBeat = this.time + rand(a, b) * k * stretch;
  }
  private beat() {
    const s = this.env.size();
    const tg = this.targets().filter((e) => e !== this.lastVisitEl);
    const home = this.fracToPx(this.homes.get(this.zoneName) ?? this.defaultHome());
    const atHome = Math.hypot(this.pos.x - home.x, this.pos.y - home.y) < s * 0.4;
    // weights are re-rolled every beat, so the sequence never settles
    // into a readable pattern; "home" is a rare, jittered landing now,
    // not the point every trip returns to
    const w = () => rand(0.55, 1.6);
    const choice = pick<'visit' | 'move' | 'wander' | 'zigzag' | 'home' | 'play'>([
      ['visit', tg.length ? 0.42 * w() : 0],
      ['move', this.o.lite ? 0.1 * w() : 0.26 * w()],
      ['wander', this.o.lite ? 0 : 0.2 * w()],
      ['zigzag', (this.o.lite ? 0.05 : 0.1) * w()],
      ['home', atHome ? 0 : this.o.lite ? (this.visitsSinceHome >= 2 ? 0.5 : 0.22) : 0.07 * w()],
      ['play', 0.16 * w()],
    ]);
    if (choice === 'visit') {
      const el = tg[Math.floor(Math.random() * tg.length)];
      return this.startVisit(el);
    }
    if (choice === 'move') {
      const p = this.freeSpot(rand(0.15, 0.45));
      this.spot = this.pxToFrac(p.x, p.y);
      // sometimes via a random waypoint, so the route itself varies
      if (!this.o.lite && Math.random() < 0.4) {
        const mid = this.freeSpot(0.1);
        return this.fly(mid.x, mid.y, {
          onDone: () => this.later(rand(0.15, 0.9), () =>
            this.fly(p.x, p.y, { onDone: () => this.scheduleBeat() })),
        });
      }
      return this.fly(p.x, p.y, { onDone: () => this.scheduleBeat() });
    }
    if (choice === 'wander') {
      // a little tour: 2–3 random stops, a gesture at some of them,
      // ending wherever it ends — never back at the start
      const hops = 2 + Math.floor(Math.random() * 2);
      const hop = (n: number) => {
        const p = this.freeSpot(rand(0.12, 0.4));
        this.spot = this.pxToFrac(p.x, p.y);
        this.fly(p.x, p.y, {
          onDone: () => {
            if (Math.random() < 0.55) this.ctl?.randomVariation();
            if (n > 1) this.later(rand(0.5, 2.2), () => hop(n - 1));
            else this.scheduleBeat();
          },
        });
      };
      return hop(hops);
    }
    if (choice === 'zigzag') {
      // across the zone with a roll — and it stays over there, settling
      // at a fresh random spot instead of coming back
      const r = this.zoneBox();
      const far = this.clampPx(
        this.pos.x > this.W / 2 ? Math.max(r.left, 0) + s * rand(0.5, 1.0) : Math.min(r.right, this.W) - s * rand(0.5, 1.0),
        this.pos.y + rand(-0.35, 0.35) * s,
      );
      return this.fly(far.x, far.y, {
        T: rand(0.95, 1.4),
        arc: rand(0.12, 0.34) * (Math.random() < 0.5 ? -1 : 1),
        flip: pick<Flip>([['barrel', 2], ['front', 1], ['spin', 0.7]]),
        onDone: () => {
          const p = this.freeSpot(0.08);
          this.spot = this.pxToFrac(p.x, p.y);
          this.later(rand(0.2, 1.1), () => this.fly(p.x, p.y, { onDone: () => this.scheduleBeat() }));
        },
      });
    }
    if (choice === 'home') {
      this.visitsSinceHome = 0;
      // near home, never exactly the same point twice
      const p = this.clampPx(home.x + rand(-0.28, 0.28) * s, home.y + rand(-0.16, 0.16) * s);
      this.spot = this.pxToFrac(p.x, p.y);
      return this.fly(p.x, p.y, { onDone: () => this.scheduleBeat(rand(0.7, 1.4)) });
    }
    // play: stay put and act — a calm variation or, rarely, a showcase move
    if (Math.random() < 0.22) this.ctl?.randomShowcase();
    else this.ctl?.randomVariation();
    this.scheduleBeat(rand(0.6, 1.5));
  }
  private defaultHome() {
    this.peekHome = false;
    const slot = this.homeSlot();
    if (slot) return this.pxToFrac(slot.left + slot.width / 2, slot.top + slot.height / 2 + this.env.size() * 0.09); // pivot sits a bit below the visual centre
    if (this.o.lite && this.zoneName !== 'contact') {
      // no slot on a phone: peek in from its home edge (head + one arm visible), never over the text
      this.peekHome = true;
      const s = this.env.size();
      const r = this.zoneBox();
      const edgeX = this.o.rtl ? -s * 0.08 : this.W + s * 0.08;
      return this.pxToFrac(edgeX, r.top + Math.min(r.height, this.H) * 0.42);
    }
    return this.dirHome(this.zoneName === 'contact' ? this.o.contactHome : this.o.home);
  }

  /**
   * Language switch: while the overlay fades out with the page content,
   * move the robot to its designated side in the new direction (the home
   * slot already mirrors with the layout; fraction homes flip here), so
   * it fades back in where it belongs instead of standing in the old spot.
   */
  relocateForLanguage(rtl: boolean) {
    this.o.rtl = rtl;
    this.homes.clear();
    this.zonesCache = null; // layout flipped: re-measure zones
    this.targetsCache.t = -1;
    if (this.state === 'held' || this.state === 'thrown' || this.state === 'boot') return;
    this.abortVisit();
    this.flight = null;
    this.flipAng = 0;
    this.flipAxis = 'none';
    if (!this.visible || !this.zoneName) return;
    this.spot = this.defaultHome();
    const p = this.fracToPx(this.spot);
    this.pos.snap(p.x, p.y);
    this.state = 'idle';
    this.scheduleBeat(1.6);
  }

  /* ------------------------------------------------------------------ target visits */
  private startVisit(el: HTMLElement) {
    const eff = (el.dataset.robotEffect as TextEffect) || defaultEffect(el);
    const effect = EFFECTS.includes(eff) ? eff : defaultEffect(el);
    const r = el.getBoundingClientRect();
    const s = this.env.size();
    const roomLeft = r.left, roomRight = this.W - r.right;
    const side = roomLeft < s * 0.7 ? 1 : roomRight < s * 0.7 ? -1
      : Math.random() < 0.5 ? -1 : 1; // either side when both fit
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
          if (effect === 'scan') {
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
        return this.clampPx(r.left - s * rand(0.15, 0.38), r.top - s * rand(0.34, 0.52));
      case 'bounce': {
        const x = r.left + r.width * rand(0.25, 0.75);
        return this.clampPx(x, r.top - s * rand(0.52, 0.72));
      }
      case 'underline':
      case 'circle':
        return this.clampPx(r.left + s * rand(0.05, 0.3), r.bottom + s * rand(0.28, 0.46));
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
      case 'scan':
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
    // cached document rect (refreshed 4×/s), converted by scroll arithmetic
    if (!this.visitRect || this.time - this.visitRect.t > 0.25) {
      this.visitRect = { t: this.time, doc: this.docRect(v.el) };
    }
    const r = this.viewRect(this.visitRect.doc);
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
      case 'scan': {
        fd.progress = smooth(0.12, 0.9, u);
        // sweep follows the reading direction
        const px = this.o.rtl ? r.right - r.width * fd.progress : r.left + r.width * fd.progress;
        d.scan = { to: this.env.toWorld(px, cy, w).clone(), opacity: Math.min(smooth(0, 0.15, u), 1 - smooth(0.88, 1, u)), sweep: fd.progress, radius: this.env.toWorld(0, 0, this.wv.b).distanceTo(this.env.toWorld(0, r.height * 0.75, w)) };
        // body angled toward the sweep point itself (not the text centre),
        // tracking it as it moves; the head aims the rest of the way
        this.yawFace = clamp(((px - this.pos.x) / s) * 0.55, -0.95, 0.95);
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
          px = this.o.rtl ? r.right + 4 - (r.width + 8) * prog : r.left - 4 + (r.width + 8) * prog;
          py = r.bottom + 6;
          x = px + s * 0.1 * (this.o.rtl ? -1 : 1);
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
        this.yawFace = clamp(((r.left + r.width * fd.progress - this.pos.x) / s) * 0.55, -0.95, 0.95);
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
      // leave the text area right away (never block reading for long);
      // phones return near the slot with a random offset, desktop goes
      // to a fresh free spot — not back where it came from
      const slot = this.fracToPx(this.homes.get(this.zoneName) ?? this.defaultHome());
      const free = this.o.lite
        ? this.clampPx(slot.x + rand(-0.16, 0.16) * s, slot.y + rand(-0.1, 0.1) * s)
        : this.freeSpot(rand(0.05, 0.3));
      this.fly(free.x, free.y, {
        T: rand(0.75, 1.25),
        flip: Math.random() < 0.35 ? pick<Flip>([['barrel', 1.4], ['front', 1], ['spin', 0.6]]) : 'none',
        onDone: () => this.scheduleBeat(rand(0.6, 1.3)),
      });
      this.spot = this.pxToFrac(free.x, free.y);
      if (Math.random() < 0.45) this.ctl?.play(pick([['nod', 1], ['idea', 0.6], ['happy_spin', 0.5], ['shy_wave', 0.4], ['curious_lean', 0.5]]));
    }
    return this.clampPx(x, y);
  }
  private fxMap = new Map<FxHandle, FxDrive>();
  private fxOrigin = { x: 0, y: 0, progress: 1 };
  private driveFx(dt: number) {
    if (!this.fx.active) return;
    const map = this.fxMap;
    map.clear();
    if (this.visit) {
      const fd = this.visit.drive;
      fd.x = this.pos.x;
      fd.y = this.pos.y;
      for (const h of this.visit.handles) map.set(h, fd);
    }
    this.fxOrigin.x = this.pos.x;
    this.fxOrigin.y = this.pos.y;
    this.fx.tick(dt, map, this.fxOrigin);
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
    return this.visible && Math.abs(x - this.pos.x) < s * 0.28 && y > this.pos.y - s * 0.58 && y < this.pos.y + s * 0.38;
  }
  get robotBox() {
    const s = this.env.size();
    return { x: this.pos.x - s * 0.28, y: this.pos.y - s * 0.58, w: s * 0.56, h: s * 0.96, visible: this.visible };
  }
  /** Name of the zone the robot currently lives in ('hero', 'contact', …). */
  get currentZone() {
    return this.zoneName;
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
      if (this.ctl) this.ctl.autoOn = false;
      return;
    }
    this.abortVisit();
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
      this.settleHere(); // gentle drop = new home
    }
  }
  private startThrow(vx: number, vy: number) {
    this.abortVisit(); // any running text effect fades out and restores the text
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
      // Seamless poster handover: boot exactly at home, in the pose and place
      // the entrance poster already shows, so the crossfade has no jump. The
      // controller's boot intro plays after the fade as a wake-up.
      this.zone = z;
      this.zoneName = z?.name ?? 'hero';
      const p = this.fracToPx(this.homes.get(this.zoneName) ?? this.defaultHome());
      this.pos.snap(p.x, p.y);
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
      const c = this.clampPx(h.px - h.ox, h.py - h.oy);
      tx = c.x;
      ty = c.y;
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
      const dr = s * this.drift.a;
      const br = 0.72 + 0.28 * Math.sin(this.time * 0.13 + this.drift.p1); // slow breathing
      const wob = Math.sin(this.time * this.drift.wob + this.drift.p2) * 0.5 + Math.sin(this.time * 0.083 + 2.2) * 0.5; // slow wander
      tx = p.x + (Math.sin(this.time * this.drift.f1 + this.drift.p1) * dr + Math.sin(this.time * this.drift.f2 + this.drift.p2) * dr * 0.4) * br + wob * dr * 0.35;
      ty = p.y + Math.sin(this.time * this.drift.f1 * 1.34 + this.drift.p2) * dr * 0.7 * br + Math.sin(this.time * 0.17 + 0.9) * dr * 0.25;
      if (roam && this.zoneName && this.time >= this.nextBeat && !(ctl?.busy && /boost_flip|orbit_spin|power_up|scan_sweep|dash|intro_boot/.test(ctl.gesture))) this.beat();
    }

    // grabbed part: spring joint with a soft limit; the excess pull tugs the whole body (with real lag)
    this.stepPart(dt);
    tx += this.tug.x;
    ty += this.tug.y;

    // hero exit scrubbed by scroll (reversible): the robot rides up with the page and spirals off to the top-right
    if (inHero && prog > 0.001 && this.state !== 'held' && this.state !== 'thrown') {
      if (this.visit) this.abortVisit();
        if (this.flight && this.state !== 'enter') this.flight = null;
      scrollP = prog;
      const p = this.fracToPx(this.spot);
      const e = prog * prog;
      const exitX = this.o.rtl ? -s * 0.9 : W + s * 0.9; // leaves toward its own side
      tx = lerp(p.x, exitX, e) + Math.sin(prog * Math.PI) * s * 0.35 * (this.o.rtl ? -1 : 1);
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
        if (!this.visitRect || this.time - this.visitRect.t > 0.25) {
          this.visitRect = { t: this.time, doc: this.docRect(el) };
        }
        const r = this.viewRect(this.visitRect.doc);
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
    const faceYaw = this.state === 'visit' || this.enterPointT >= 0 ? this.yawFace : clamp(this.pos.vx / 2400, -0.6, 0.6);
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
    const look = this.pointer;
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

    // autonomy: a showcase move at least every ~13 s (no clicks needed)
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
