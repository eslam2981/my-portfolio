/**
 * Robot-driven text effects on real DOM elements.
 *
 * Rules: transforms / opacity / colour only (no layout shift), always restored afterwards,
 * text content and aria untouched — letters are never replaced or scrambled, the scan effect
 * is a smooth colour sweep over the real glyphs — disabled under prefers-reduced-motion.
 *
 * Effects: ripple | scan | bounce | push | underline | circle | pulse | highlight
 */

export type TextEffect = 'ripple' | 'scan' | 'bounce' | 'push' | 'underline' | 'circle' | 'pulse' | 'highlight';

const STYLE_ID = 'robot-textfx-style';
const CSS = `
.rfx-ch{display:inline-block;position:relative;transform-origin:50% 90%}
.rfx-layer{position:fixed;inset:0;pointer-events:none;z-index:var(--rfx-z,40);overflow:visible}
.rfx-layer svg{position:absolute;overflow:visible}
.rfx-hl{position:absolute;pointer-events:none;mix-blend-mode:screen;opacity:0;-webkit-mask-image:radial-gradient(closest-side,#000 55%,transparent 100%);mask-image:radial-gradient(closest-side,#000 55%,transparent 100%)}
.rfx-ring{position:absolute;pointer-events:none;border-radius:inherit;box-shadow:0 0 0 1.5px rgba(206,255,0,.75),0 0 24px 4px rgba(206,255,0,.35);opacity:0}
`;

function ensureStyle() {
  if (document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = CSS;
  document.head.appendChild(st);
}

let layer: HTMLDivElement | null = null;
function fxLayer() {
  if (layer && layer.isConnected) return layer;
  layer = document.createElement('div');
  layer.className = 'rfx-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);
  return layer;
}

interface Letter {
  el: HTMLSpanElement;
  cx: number; // viewport x of the letter centre at split time (+ scrollX)
  cy: number;
  ch: string;
  /** last written style values, so unchanged letters cost no style write */
  w: { transform: string; color: string; textShadow: string };
}

/** Write a style property only when the (quantised) value actually changed. */
function write(l: Letter, prop: 'transform' | 'color' | 'textShadow', value: string) {
  if (l.w[prop] !== value) {
    l.w[prop] = value;
    l.el.style[prop] = value;
  }
}

/** Split the text nodes of an element into per-letter spans; returns a restore() that puts the original nodes back. */
function split(root: HTMLElement) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeValue && n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);
  const groups: { orig: Text; nodes: Node[] }[] = [];
  const letters: Letter[] = [];
  for (const t of texts) {
    const frag = document.createDocumentFragment();
    const nodes: Node[] = [];
    const parts = (t.nodeValue ?? '').split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      if (/^\s+$/.test(part)) {
        const tn = document.createTextNode(part);
        frag.appendChild(tn);
        nodes.push(tn);
        continue;
      }
      // keep each word together (no new break opportunities)
      const word = document.createElement('span');
      word.style.whiteSpace = 'nowrap';
      // Arabic letters join inside a word: splitting per letter would
      // disconnect them, so an Arabic word moves as one unit.
      const units = /\p{Script=Arabic}/u.test(part) ? [part] : Array.from(part);
      for (const ch of units) {
        const s = document.createElement('span');
        s.className = 'rfx-ch';
        s.textContent = ch;
        word.appendChild(s);
        letters.push({ el: s, cx: 0, cy: 0, ch, w: { transform: '', color: '', textShadow: '' } });
      }
      frag.appendChild(word);
      nodes.push(word);
    }
    t.parentNode!.insertBefore(frag, t);
    t.parentNode!.removeChild(t);
    groups.push({ orig: t, nodes });
  }
  const sx = window.scrollX, sy = window.scrollY;
  for (const l of letters) {
    const r = l.el.getBoundingClientRect();
    l.cx = r.left + r.width / 2 + sx;
    l.cy = r.top + r.height / 2 + sy;
    l.el.style.width = r.width + 'px'; // fixed width: letter transforms never shift layout
  }
  const restore = () => {
    for (const g of groups) {
      const first = g.nodes[0];
      if (first?.parentNode) first.parentNode.insertBefore(g.orig, first);
      for (const n of g.nodes) n.parentNode?.removeChild(n);
    }
  };
  return { letters, restore };
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a), 0, 1);
  return x * x * (3 - 2 * x);
};

/** Damped spring (critically under-damped) for element wobbles. */
class Spr {
  x = 0;
  v = 0;
  constructor(public hz = 3, public z = 0.28) {}
  step(dt: number, target = 0) {
    const w = 2 * Math.PI * this.hz;
    const n = Math.ceil(dt / (1 / 240)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (w * w * (target - this.x) - 2 * this.z * w * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
}

export interface FxDrive {
  /** robot position in viewport px */
  x: number;
  y: number;
  /** 0..1 progress for scan / underline / circle (sweep or pen position) */
  progress?: number;
  /** impulse request (bounce / push / pulse) – set once */
  hit?: number;
}

export abstract class FxHandle {
  t = 0;
  done = false;
  ending = false;
  protected endT = 0;
  constructor(public el: HTMLElement, public kind: TextEffect) {}
  /** returns false when completely finished & restored */
  abstract tick(dt: number, d: FxDrive): boolean;
  end() {
    if (!this.ending) {
      this.ending = true;
      this.endT = this.t;
    }
  }
  abstract restore(): void;
}

/* ------------------------------------------------------------------ letter-based effects */
class LetterFx extends FxHandle {
  private s: ReturnType<typeof split>;
  private sprs: Spr[] = [];
  private lastHit = 0;
  private hitX = 0;
  private accent: string;
  private minCx = 0;
  private maxCx = 1;
  private order: number[] = [];
  constructor(el: HTMLElement, kind: TextEffect, accent: string) {
    super(el, kind);
    this.accent = accent;
    this.s = split(el);
    for (const l of this.s.letters) {
      this.minCx = Math.min(this.minCx || l.cx, l.cx);
      this.maxCx = Math.max(this.maxCx, l.cx);
    }
    this.sprs = this.s.letters.map(() => new Spr(kind === 'bounce' ? 3.2 : 4, kind === 'bounce' ? 0.22 : 0.3));
    // Reading order across the whole element: line by line (top first),
    // then along the line in the reading direction — so a two-line
    // headline scans fully, first line then second, never just a word.
    const rtl0 = document.documentElement.dir === 'rtl';
    const cys = this.s.letters.map((l) => l.cy);
    const minCy = Math.min(...cys), maxCy = Math.max(...cys);
    const multiLine = maxCy - minCy > 24;
    this.order = this.s.letters.map((l) => {
      const u = (l.cx - this.minCx) / Math.max(1, this.maxCx - this.minCx);
      const along = rtl0 ? 1 - u : u;
      return multiLine ? ((l.cy - minCy) / (maxCy - minCy)) * 0.55 + along * 0.45 : along;
    });
    el.style.setProperty('--rfx-accent', accent);
  }
  tick(dt: number, d: FxDrive) {
    this.t += dt;
    const L = this.s.letters;
    const sx = window.scrollX, sy = window.scrollY;
    const env = this.ending ? 1 - smooth(0, 1.0, this.t - this.endT) : smooth(0, 0.35, this.t);
    if (this.kind === 'ripple') {
      // letters wave in the robot's wake: a travelling bump centred on the robot x
      L.forEach((l, i) => {
        const dx = (l.cx - sx - d.x) / 90;
        const near = Math.exp(-dx * dx);
        const y = -14 * near * env * Math.sin(this.t * 10 - dx * 1.4);
        const r = 7 * near * env * Math.cos(this.t * 9 - dx * 1.2);
        this.sprs[i].step(dt, y);
        write(l, 'transform', `translateY(${this.sprs[i].x.toFixed(1)}px) rotate(${(r * 0.6).toFixed(1)}deg)`);
        write(l, 'textShadow', near * env > 0.05 ? `0 0 ${(14 * near * env).toFixed(0)}px rgba(206,255,0,${(0.55 * near * env).toFixed(2)})` : '');
      });
    } else if (this.kind === 'scan') {
      // The beam sweeps in the reading direction (left→right in LTR,
      // right→left in RTL). Letters keep their exact glyphs — only a
      // smooth lime colour wash passes over them, brightest at the
      // sweep front, settling lit behind it, then fading back.
      const p = d.progress ?? 0;
      for (let i = 0; i < L.length; i++) {
        const l = L[i];
        const ahead = p - this.order[i]; // >0 : already scanned
        // Wide soft front: colour eases in ahead of the beam and
        // settles behind it — no sudden appearance or disappearance.
        const lit = smooth(-0.1, 0.24, ahead) * env;
        const flash = Math.exp(-((ahead - 0.05) * (ahead - 0.05)) / 0.012) * env;
        // Deep lime on light so the wash stays clearly visible without
        // hurting letter readability; bright lime on dark as before.
        const light = document.documentElement.dataset.theme === 'light';
        const accent = light ? '#4d6b00' : this.accent;
        const glow = light ? '77,107,0' : '206,255,0';
        write(l, 'color', lit > 0.02 ? `color-mix(in srgb, ${accent} ${Math.round(lit * 100)}%, currentColor)` : '');
        write(l, 'textShadow', lit > 0.02 ? `0 0 ${Math.round(6 + 12 * flash)}px rgba(${glow},${((light ? 0.16 : 0.25) * lit + (light ? 0.32 : 0.5) * flash).toFixed(2)})` : '');
        write(l, 'transform', flash > 0.05 ? `translateY(${(-2 * flash).toFixed(1)}px)` : '');
      }
    } else if (this.kind === 'bounce') {
      // the word dips under the robot's weight around the landing point, then springs back
      if (d.hit && d.hit !== this.lastHit) {
        this.lastHit = d.hit;
        this.hitX = d.x + sx;
        L.forEach((l, i) => {
          const dx = (l.cx - this.hitX) / 120;
          this.sprs[i].v += 260 * Math.exp(-dx * dx);
        });
      }
      L.forEach((l, i) => {
        const y = this.sprs[i].step(dt, 0);
        const sq = 1 - clamp(y / 60, -0.12, 0.18);
        write(l, 'transform', Math.abs(y) > 0.05 ? `translateY(${y.toFixed(1)}px) scaleY(${sq.toFixed(3)})` : '');
        write(l, 'textShadow', y > 1 ? `0 0 ${Math.round(y * 0.8)}px rgba(206,255,0,${clamp(y / 30, 0, 0.5).toFixed(2)})` : '');
      });
    }
    if (this.ending && this.t - this.endT > 1.15) {
      this.restore();
      return false;
    }
    void sy;
    return true;
  }
  restore() {
    if (this.done) return;
    this.done = true;
    this.s.restore();
    this.el.style.removeProperty('--rfx-accent');
  }
}

/* ------------------------------------------------------------------ element-level effects */
class ElementFx extends FxHandle {
  private sp = new Spr(3.4, 0.2);
  private sp2 = new Spr(2.6, 0.18);
  private lastHit = 0;
  private ring: HTMLDivElement | null = null;
  private ringT = -1;
  private ringRect: DOMRect | null = null;
  private ringRectT = -1;
  private prev: { translate: string; rotate: string; scale: string; boxShadow: string; filter: string; transition: string };
  constructor(el: HTMLElement, kind: TextEffect) {
    super(el, kind);
    const st = el.style;
    this.prev = { translate: st.translate, rotate: st.rotate, scale: st.scale, boxShadow: st.boxShadow, filter: st.filter, transition: st.transition };
    st.transition = 'none';
    if (kind === 'pulse') {
      this.ring = document.createElement('div');
      this.ring.className = 'rfx-ring';
      this.ring.style.borderRadius = getComputedStyle(el).borderRadius;
      fxLayer().appendChild(this.ring);
    }
  }
  tick(dt: number, d: FxDrive) {
    this.t += dt;
    const st = this.el.style;
    if (d.hit && d.hit !== this.lastHit) {
      this.lastHit = d.hit;
      if (this.kind === 'push') {
        const r = this.el.getBoundingClientRect();
        const fromLeft = d.x < r.left + r.width / 2 ? 1 : -1;
        this.sp.v += 120 * fromLeft;
        this.sp2.v += 9 * fromLeft;
        st.transformOrigin = fromLeft > 0 ? '100% 100%' : '0% 100%';
      } else {
        this.sp.v += 1.4;
        this.ringT = 0;
      }
    }
    const env = this.ending ? 1 - smooth(0, 0.6, this.t - this.endT) : 1;
    if (this.kind === 'push') {
      const x = this.sp.step(dt, 0), r = this.sp2.step(dt, 0);
      st.translate = `${(x * 0.35).toFixed(2)}px 0px`;
      st.rotate = `${(r * 0.6).toFixed(2)}deg`;
    } else {
      // pulse: scale pop + glow + expanding ring
      const k = this.sp.step(dt, 0);
      st.scale = String((1 + 0.06 * k).toFixed(4));
      const g = clamp(Math.abs(k) * 1.2 + (this.ending ? 0 : 0.25) * smooth(0, 0.3, this.t), 0, 1) * env;
      st.boxShadow = g > 0.01 ? `0 0 ${(28 * g).toFixed(1)}px ${(4 * g).toFixed(1)}px rgba(206,255,0,${(0.45 * g).toFixed(2)})` : this.prev.boxShadow;
      st.filter = g > 0.01 ? `brightness(${(1 + 0.18 * g).toFixed(3)})` : this.prev.filter;
      if (this.ring) {
        if (!this.ringRect || this.t - this.ringRectT > 0.25) {
          this.ringRect = this.el.getBoundingClientRect();
          this.ringRectT = this.t;
        }
        const r = this.ringRect;
        if (this.ringT >= 0) this.ringT += dt;
        const u = this.ringT < 0 ? 1 : clamp(this.ringT / 0.75, 0, 1);
        const grow = 4 + 26 * (1 - Math.pow(1 - u, 3));
        Object.assign(this.ring.style, {
          left: r.left - grow + 'px',
          top: r.top - grow + 'px',
          width: r.width + grow * 2 + 'px',
          height: r.height + grow * 2 + 'px',
          opacity: String(((1 - u) * 0.9).toFixed(3)),
        });
      }
    }
    if (this.ending && this.t - this.endT > 0.8) {
      this.restore();
      return false;
    }
    return true;
  }
  restore() {
    if (this.done) return;
    this.done = true;
    const st = this.el.style;
    st.translate = this.prev.translate;
    st.rotate = this.prev.rotate;
    st.scale = this.prev.scale;
    st.boxShadow = this.prev.boxShadow;
    st.filter = this.prev.filter;
    st.transformOrigin = '';
    st.transition = this.prev.transition;
    this.ring?.remove();
  }
}

/* ------------------------------------------------------------------ light-pen strokes + scan highlight (overlay layer) */
class StrokeFx extends FxHandle {
  private svg: SVGSVGElement;
  private path: SVGPathElement;
  private glow: SVGPathElement;
  private len = 1;
  private hl: HTMLDivElement | null = null;
  private cachedRect: DOMRect | null = null;
  private cachedAt = -1;
  private lastHlX = -9999;
  constructor(el: HTMLElement, kind: TextEffect, private accent: string) {
    super(el, kind);
    const NS = 'http://www.w3.org/2000/svg';
    this.svg = document.createElementNS(NS, 'svg');
    this.path = document.createElementNS(NS, 'path');
    this.glow = document.createElementNS(NS, 'path');
    for (const p of [this.glow, this.path]) {
      p.setAttribute('fill', 'none');
      p.setAttribute('stroke', accent);
      p.setAttribute('stroke-linecap', 'round');
      this.svg.appendChild(p);
    }
    this.glow.setAttribute('stroke-width', '9');
    this.glow.style.filter = 'blur(6px)';
    this.glow.style.opacity = '0.55';
    this.path.setAttribute('stroke-width', '2.6');
    this.path.style.filter = `drop-shadow(0 0 4px ${accent})`;
    if (kind === 'highlight') {
      this.hl = document.createElement('div');
      this.hl.className = 'rfx-hl';
      fxLayer().appendChild(this.hl);
    } else fxLayer().appendChild(this.svg);
  }
  private layout() {
    const r = this.el.getBoundingClientRect();
    if (this.kind === 'underline') {
      const y = r.bottom + 6, x0 = r.left - 4, x1 = r.right + 4;
      const mid = (x0 + x1) / 2;
      const dpath = `M ${x0} ${y + 2} Q ${mid} ${y - 3} ${x1} ${y}`;
      this.path.setAttribute('d', dpath);
      this.glow.setAttribute('d', dpath);
    } else if (this.kind === 'circle') {
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2, rx = r.width / 2 + 18, ry = r.height / 2 + 12;
      // slightly open hand-drawn ellipse (starts top-left, overlaps a little)
      const pts: string[] = [];
      for (let i = 0; i <= 64; i++) {
        const a = -2.3 + (i / 64) * (Math.PI * 2 + 0.45);
        const wob = 1 + 0.03 * Math.sin(a * 3 + 1);
        pts.push(`${(cx + Math.cos(a) * rx * wob).toFixed(1)} ${(cy + Math.sin(a) * ry * wob).toFixed(1)}`);
      }
      const dpath = 'M ' + pts.join(' L ');
      this.path.setAttribute('d', dpath);
      this.glow.setAttribute('d', dpath);
    }
    this.len = this.path.getTotalLength?.() || 1;
    return r;
  }
  tick(dt: number, d: FxDrive) {
    this.t += dt;
    // layout (rect + path rebuild) at most 4×/s; dash/opacity every frame
    if (!this.cachedRect || this.t - this.cachedAt > 0.25) {
      this.cachedRect = this.layout();
      this.cachedAt = this.t;
    }
    const r = this.cachedRect;
    const env = this.ending ? 1 - smooth(0, 0.7, this.t - this.endT) : 1;
    if (this.hl) {
      // soft lime light on the scanned element, centred on the sweep line
      const p = clamp(d.progress ?? 0, 0, 1);
      const rtl = document.documentElement.dir === 'rtl';
      const x = rtl ? r.right - r.width * p : r.left + r.width * p;
      if (Math.abs(x - this.lastHlX) > 2 || this.ending) {
        this.lastHlX = x;
        Object.assign(this.hl.style, {
          left: r.left - 90 + 'px',
          top: r.top - r.height * 0.6 + 'px',
          width: r.width + 180 + 'px',
          height: r.height * 2.2 + 'px',
          background: `radial-gradient(${Math.max(60, r.height * 1.3).toFixed(0)}px ${(r.height * 0.95).toFixed(0)}px at ${(x - r.left + 90).toFixed(0)}px 50%, rgba(206,255,0,.24), rgba(206,255,0,.07) 40%, rgba(206,255,0,0) 68%)`,
        });
      }
      this.hl.style.opacity = String((env * smooth(0, 0.3, this.t)).toFixed(3));
      if (this.ending && this.t - this.endT > 0.8) {
        this.restore();
        return false;
      }
      return true;
    }
    const p = clamp(d.progress ?? 0, 0, 1);
    for (const el of [this.path, this.glow]) {
      el.setAttribute('stroke-dasharray', `${this.len} ${this.len}`);
      el.setAttribute('stroke-dashoffset', String(this.len * (1 - p)));
    }
    this.svg.style.opacity = String(env.toFixed(3));
    this.svg.style.left = '0px';
    this.svg.style.top = '0px';
    if (this.ending && this.t - this.endT > 0.8) {
      this.restore();
      return false;
    }
    return true;
  }
  restore() {
    if (this.done) return;
    this.done = true;
    this.svg.remove();
    this.hl?.remove();
  }
}

/** Owns the running effects; one per element at a time. */
export class TextFxManager {
  private running = new Map<HTMLElement, FxHandle[]>();
  readonly enabled: boolean;
  constructor(public accent = '#CEFF00', enabled = true) {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.enabled = enabled && !reduce;
    if (this.enabled) ensureStyle();
  }
  start(el: HTMLElement, kind: TextEffect): FxHandle | null {
    if (!this.enabled) return null;
    const list = this.running.get(el) ?? [];
    // letter effects can't overlap on the same element: end the previous one immediately
    const letterKinds: TextEffect[] = ['ripple', 'scan', 'bounce'];
    if (letterKinds.includes(kind))
      for (const h of list)
        if (letterKinds.includes(h.kind)) {
          h.restore();
          list.splice(list.indexOf(h), 1);
        }
    let h: FxHandle;
    if (letterKinds.includes(kind)) h = new LetterFx(el, kind, this.accent);
    else if (kind === 'push' || kind === 'pulse') h = new ElementFx(el, kind);
    else h = new StrokeFx(el, kind, this.accent);
    list.push(h);
    this.running.set(el, list);
    return h;
  }
  tick(dt: number, drives: Map<FxHandle, FxDrive>, fallback: FxDrive) {
    for (const [el, list] of this.running) {
      for (let i = list.length - 1; i >= 0; i--) {
        const h = list[i];
        // safety net: an effect whose driver went away (visit aborted / robot thrown) fades out and restores
        if (!h.ending && (!drives.has(h) || h.t > 10)) h.end();
        if (!h.tick(dt, drives.get(h) ?? fallback)) list.splice(i, 1);
      }
      if (!list.length) this.running.delete(el);
    }
  }
  get active() {
    return this.running.size > 0;
  }
  /** Immediately restore everything (unmount, reduced motion change). */
  clear() {
    for (const list of this.running.values()) for (const h of list) h.restore();
    this.running.clear();
    layer?.remove();
    layer = null;
  }
}
