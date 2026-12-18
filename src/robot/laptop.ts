import { FINISH } from './materials';
/**
 * Laptop prop for the "coding" behaviour — procedural, no brand, ≈7k tris, shared materials.
 * Unibody dark-graphite aluminium (chamfered rounded box), real hinge barrel, individual keycaps (instanced)
 * with lime backlight bleed, trackpad, rubber feet, thin-bezel display with glass clearcoat reflection and
 * animated abstract code. Units = robot model units (robot ≈ 1.86 tall). Origin: centre of the base bottom.
 */
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Object3D,
  PlaneGeometry,
  PointLight,
  SRGBColorSpace,
  RepeatWrapping,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export const LAPTOP = { W: 0.56, D: 0.38, T: 0.017, LT: 0.008 };

export class Laptop {
  readonly group = new Group();
  readonly lid = new Group();
  private screenTex: CanvasTexture;
  private ctx: CanvasRenderingContext2D;
  private screenMat: MeshPhysicalMaterial;
  private glowMat: MeshBasicMaterial;
  // Real, correct TypeScript — a small Hero component. The screen renders
  // these actual lines as text (tokenised below), never coloured bars.
  private static readonly CODE_SRC = [
    "import { useState } from 'react';",
    '',
    'type HeroProps = {',
    '  title: string;',
    '  onExplore: () => void;',
    '};',
    '',
    'export default function Hero({',
    '  title,',
    '  onExplore,',
    '}: HeroProps) {',
    "  const [open, setOpen] = useState(false);",
    '',
    '  return (',
    '    <section className="hero">',
    '      <h1>{title}</h1>',
    '      <button onClick={() => setOpen(true)}>',
    '        Explore live projects',
    '      </button>',
    "      {open && <p>Welcome in.</p>}",
    '    </section>',
    '  );',
    '}',
  ];
  private static readonly C = {
    plain: '#d7dbe2',
    kw: '#8aa8e8', // keywords — muted blue
    str: '#a3c9a8', // strings — muted green
    comp: '#7fc4d8', // components / hooks — muted cyan
    num: '#d19a66', // numbers — muted amber
    punct: '#6e7681',
    comment: '#5c6672',
    tag: '#8fb8d8', // JSX tags — muted steel blue
  };
  private static readonly KEYWORDS = new Set([
    'import', 'from', 'export', 'default', 'function', 'return', 'const', 'let', 'var',
    'if', 'else', 'for', 'while', 'new', 'typeof', 'true', 'false', 'null', 'type',
  ]);
  /** tiny tokenizer: strings, numbers, keywords, JSX tags, components, punctuation */
  private static tokenize(line: string): { t: string; c: string }[] {
    const C = Laptop.C;
    const out: { t: string; c: string }[] = [];
    const re = /('[^'\n]*'|"[^"\n]*"|`[^`\n]*`|\/\/.*$|\b\d+(?:\.\d+)?\b|[A-Za-z_$][\w$]*|\s+|.)/g;
    let m: RegExpExecArray | null;
    let prev = '';
    while ((m = re.exec(line)) !== null) {
      const t = m[0];
      let c = C.plain;
      if (/^['"`]/.test(t)) c = C.str;
      else if (/^\d/.test(t)) c = C.num;
      else if (/^\/\//.test(t)) c = C.comment;
      else if (/^[A-Za-z_$]/.test(t)) {
        if (Laptop.KEYWORDS.has(t)) c = C.kw;
        else if (prev === '<' || prev === '</') c = C.tag;
        else if (/^[A-Z]/.test(t) || t.startsWith('use')) c = C.comp;
        else c = C.plain;
      } else if (/^\s+$/.test(t)) c = C.plain;
      else c = C.punct;
      out.push({ t, c });
      if (t.trim()) prev = t;
    }
    return out;
  }
  private lines: { toks: { t: string; c: string }[]; len: number }[] = [];
  private scroll = 0;
  private texT = 0;
  private caret = 0;
  private lidA = 0;
  private glow = 0;
  /** the line being typed right now + how many of its characters are already on screen */
  private typeLine = 0;
  private typeChar = 0;
  /** keycap instancing (for real key travel) + the grid geometry */
  private caps: InstancedMesh | null = null;
  private keyX0 = 0;
  private keyZ0 = 0;
  private keyPitch = 0;
  /** last key target per hand, laptop-local (so press() can dip that exact keycap) */
  private lastKeyL = new Vector3();
  private lastKeyR = new Vector3();
  /** keycaps currently pressed down: {instance index, restore time} */
  private pressed: { idx: number; until: number }[] = [];
  private mats: { dispose: () => void }[] = [];
  private geos: { dispose: () => void }[] = [];
  private kL = new Vector3();
  private kR = new Vector3();
  tris = 0;
  /** soft code-glow light at the screen: lights the robot's face / lens while it codes */
  readonly light = new PointLight('#e4f6c8', 0, 0, 2);
  /** world scale of one laptop unit (set by the overlay each frame) */
  lightScale = 1;

  constructor(accent = '#CEFF00') {
    const { W, D, T, LT } = LAPTOP;
    const alu = new MeshPhysicalMaterial({ color: new Color(FINISH.body), metalness: FINISH.bodyMetal, roughness: FINISH.bodyRough, clearcoat: 0.3, clearcoatRoughness: 0.3, envMapIntensity: FINISH.bodyEnv, specularIntensity: 0.6 }); // same recipe as the robot's Graphite
    const aluDark = new MeshPhysicalMaterial({ color: new Color('#30343b'), metalness: 0.4, roughness: 0.6, envMapIntensity: 0.7 });
    const key = new MeshPhysicalMaterial({ color: new Color('#1f2228'), metalness: 0.1, roughness: 0.55, envMapIntensity: 0.6 });
    const gun = new MeshPhysicalMaterial({ color: new Color('#3a3e45'), metalness: 1, roughness: 0.3, envMapIntensity: 0.9 });
    const rubber = new MeshPhysicalMaterial({ color: new Color('#070809'), metalness: 0, roughness: 0.9 });
    const pad = new MeshPhysicalMaterial({ color: new Color('#30343b'), metalness: 0.5, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.15, envMapIntensity: 0.9 });
    this.glowMat = new MeshBasicMaterial({ color: new Color(accent).multiplyScalar(0.0), toneMapped: false });
    const bezel = new MeshPhysicalMaterial({ color: new Color('#0b0d10'), metalness: 0, roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 });
    // screen: emissive code + glass clearcoat (real env reflection on top)
    // 1024×640 with a 28px font: the code is genuinely readable in a close-up, not a blur of dashes
    const cv = document.createElement('canvas');
    cv.width = 1024;
    cv.height = 640;
    this.ctx = cv.getContext('2d')!;
    this.screenTex = new CanvasTexture(cv);
    this.screenTex.colorSpace = SRGBColorSpace;
    this.screenTex.anisotropy = 4;
    this.screenTex.wrapS = RepeatWrapping;
    this.screenTex.repeat.x = -1; // the display plane is seen from its back side after the lid flip
    this.screenTex.offset.x = 1;
    this.screenMat = new MeshPhysicalMaterial({ color: new Color('#000000'), emissive: new Color('#ffffff'), emissiveMap: this.screenTex, emissiveIntensity: 0, roughness: 0.3, metalness: 0, clearcoat: 0, envMapIntensity: 0.06, specularIntensity: 0.03 }); // anti-glare glass: no lime env flare at grazing angles
    this.mats.push(alu, aluDark, key, gun, rubber, pad, this.glowMat, bezel, this.screenMat);

    const add = (geo: BoxGeometry | PlaneGeometry | CylinderGeometry | RoundedBoxGeometry, mat: MeshPhysicalMaterial | MeshBasicMaterial, parent: Object3D, x = 0, y = 0, z = 0) => {
      const m = new Mesh(geo, mat);
      m.position.set(x, y, z);
      parent.add(m);
      this.geos.push(geo);
      this.tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
      return m;
    };
    // base unibody (chamfered)
    add(new RoundedBoxGeometry(W, T, D, 3, 0.006), alu, this.group, 0, T / 2, 0);
    // keyboard well + backlight bleed plane (lime shows only around the caps)
    const wellW = W * 0.86, wellD = D * 0.42, wellZ = -D * 0.12;
    add(new BoxGeometry(wellW, 0.002, wellD), aluDark, this.group, 0, T - 0.0008, wellZ);
    const glow = add(new PlaneGeometry(wellW * 0.98, wellD * 0.96), this.glowMat, this.group, 0, T + 0.0003, wellZ);
    glow.rotation.x = -Math.PI / 2;
    // keycaps (instanced): 4 rows × 12 + bottom row with a space bar
    const kw = (wellW - 0.012) / 12 - 0.0045;
    const capGeo = new RoundedBoxGeometry(kw, 0.004, kw, 1, 0.0013);
    const cols = 12, rows = 4;
    const caps = new InstancedMesh(capGeo, key, cols * rows + 9);
    const m4 = new Matrix4();
    let n = 0;
    const pitch = kw + 0.0045;
    const x0 = -wellW / 2 + 0.006 + pitch / 2;
    const z0 = wellZ - wellD / 2 + 0.006 + pitch / 2;
    this.keyX0 = x0;
    this.keyZ0 = z0;
    this.keyPitch = pitch;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        m4.makeTranslation(x0 + c * pitch + (r % 2) * 0.004, T + 0.0022, z0 + r * pitch);
        caps.setMatrixAt(n++, m4);
      }
    // bottom row: 4 small | space (scaled) | 4 small
    const zb = z0 + rows * pitch;
    const small = [0, 1, 2, 3, 8, 9, 10, 11];
    for (const c of small) {
      m4.makeTranslation(x0 + c * pitch, T + 0.0022, zb);
      caps.setMatrixAt(n++, m4);
    }
    m4.makeScale(4 * pitch / kw - 0.15, 1, 1).setPosition(x0 + 5.5 * pitch, T + 0.0022, zb);
    caps.setMatrixAt(n++, m4);
    caps.count = n;
    this.caps = caps;
    this.group.add(caps);
    this.geos.push(capGeo);
    this.tris += ((capGeo.index ? capGeo.index.count : capGeo.attributes.position.count) / 3) * n;
    // trackpad (glass-like, slightly recessed)
    add(new RoundedBoxGeometry(W * 0.36, 0.0016, D * 0.27, 2, 0.0008), pad, this.group, 0, T - 0.0002, D * 0.27);
    // rubber feet
    const foot = new CylinderGeometry(0.009, 0.009, 0.003, 10);
    for (const [fx, fz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(foot, rubber, this.group, fx * W * 0.4, -0.0012, fz * D * 0.4);
    // hinge barrel
    const hinge = add(new CylinderGeometry(0.0075, 0.0075, W * 0.72, 16), gun, this.group, 0, T + 0.002, -D / 2 + 0.004);
    hinge.rotation.z = Math.PI / 2;
    // lid (pivots on the hinge axis)
    this.lid.position.set(0, T + 0.002, -D / 2 + 0.004);
    this.group.add(this.lid);
    const lidBody = add(new RoundedBoxGeometry(W, LT, D, 3, 0.0035), alu, this.lid, 0, LT / 2, D / 2 - 0.004);
    void lidBody;
    // inner face: bezel + display (thin bezels)
    const bz = add(new PlaneGeometry(W * 0.97, D * 0.95), bezel, this.lid, 0, -0.0002, D / 2 - 0.004);
    bz.rotation.x = Math.PI / 2;
    const scr = add(new PlaneGeometry(W * 0.93, D * 0.86), this.screenMat, this.lid, 0, -0.0004, D / 2 - 0.004 + D * 0.015);
    scr.rotation.x = Math.PI / 2;
    scr.rotation.z = Math.PI; // texture upright when the lid is open
    // light sits just in front of the display, on the user's side
    this.light.position.set(0, -0.24, D * 0.55); // ~0.3 robot units in front of the display: lights the face, not the glass
    this.lid.add(this.light);
    this.makeCode();
    this.draw();
    this.setLid(0);
  }

  private makeCode() {
    // the real snippet, repeated so the scroll loops over genuine code
    for (let r = 0; r < 3; r++)
      for (const src of Laptop.CODE_SRC) this.lines.push({ toks: Laptop.tokenize(src), len: src.length });
  }
  private draw() {
    const g = this.ctx;
    const W = 1024, H = 640;
    g.fillStyle = '#0a0d10';
    g.fillRect(0, 0, W, H);
    // ---- title bar: traffic dots + a real tab with the filename
    g.fillStyle = '#0d1014';
    g.fillRect(0, 0, W, 40);
    const dots = ['#ff5f57', '#febc2e', '#28c840'];
    dots.forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      g.arc(24 + i * 24, 20, 7, 0, Math.PI * 2);
      g.fill();
    });
    g.fillStyle = '#161b21';
    g.beginPath();
    g.roundRect(102, 8, 150, 26, 6);
    g.fill();
    g.fillStyle = '#8aa8e8';
    g.fillRect(102, 32, 150, 3);
    g.fillStyle = '#d7dbe2';
    g.font = '15px ui-monospace, "SF Mono", "Cascadia Code", Menlo, Consolas, monospace';
    g.textBaseline = 'middle';
    g.fillText('Hero.tsx', 118, 22);
    g.fillStyle = '#4a5260';
    g.fillText('RobotStage.tsx', 268, 22);
    // ---- code: real text, 28px — legible in a close-up. The line being typed shows its
    // typed prefix in full colour and the rest dimmed (being rewritten); the caret sits
    // right after the last typed character and moves one step per keystroke.
    const lh = 36;
    const top = 48, bottom = H - 30;
    const first = Math.floor(this.scroll);
    const off = (this.scroll - first) * lh;
    const activeLine = this.typeLine % this.lines.length;
    g.save();
    g.beginPath();
    g.rect(0, top, W, bottom - top);
    g.clip();
    g.font = '28px ui-monospace, "SF Mono", "Cascadia Code", Menlo, Consolas, monospace';
    for (let i = 0; i < 16; i++) {
      const li = (first + i) % this.lines.length;
      const L = this.lines[li];
      const y = top + 10 + i * lh - off;
      const isActive = li === activeLine;
      if (isActive) {
        g.fillStyle = 'rgba(255,255,255,0.045)';
        g.fillRect(0, y - 8, W, lh);
      }
      g.fillStyle = '#4a5260';
      g.font = '15px ui-monospace, Menlo, Consolas, monospace';
      g.textAlign = 'right';
      g.fillText(String(li + 1), 46, y + 10);
      g.textAlign = 'left';
      g.font = '28px ui-monospace, "SF Mono", "Cascadia Code", Menlo, Consolas, monospace';
      let x = 62;
      if (isActive) {
        let drawn = 0;
        let endX = x;
        for (const t of L.toks) {
          const typed = Math.max(0, Math.min(t.t.length, this.typeChar - drawn));
          const rest = t.t.slice(typed);
          if (typed > 0) {
            g.fillStyle = t.c;
            g.fillText(t.t.slice(0, typed), x, y + 10);
            x += g.measureText(t.t.slice(0, typed)).width;
          }
          endX = x;
          if (rest) {
            g.save();
            g.globalAlpha = 0.28;
            g.fillStyle = t.c;
            g.fillText(rest, x, y + 10);
            g.restore();
            x += g.measureText(rest).width;
          }
          drawn += t.t.length;
        }
        if (this.caret % 1 < 0.55) {
          // blinking caret right after the last typed character
          g.fillStyle = '#CEFF00';
          g.fillRect(endX + 2, y - 2, 4, 26);
        }
      } else {
        for (const t of L.toks) {
          g.fillStyle = t.c;
          g.fillText(t.t, x, y + 10);
          x += g.measureText(t.t).width;
        }
      }
    }
    g.restore();
    // ---- scrollbar thumb (scroll position)
    const span = bottom - top;
    const thumbH = Math.max(36, (span / this.lines.length) * span * 0.4);
    const thumbY = top + ((this.scroll % this.lines.length) / this.lines.length) * (span - thumbH);
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.beginPath();
    g.roundRect(W - 12, thumbY, 6, thumbH, 3);
    g.fill();
    // ---- status bar
    g.fillStyle = '#0d1014';
    g.fillRect(0, H - 30, W, 30);
    g.fillStyle = '#6e7681';
    g.font = '13px ui-monospace, Menlo, Consolas, monospace';
    g.fillText('main*    TypeScript    UTF-8', 14, H - 15);
    g.textAlign = 'right';
    g.fillText(`Ln ${activeLine + 1}, Col ${this.typeChar + 1}`, W - 14, H - 15);
    g.textAlign = 'left';
    this.screenTex.needsUpdate = true;
  }

  /** 0 closed … 1 open (≈108°) */
  setLid(a: number) {
    this.lidA = a;
    // rotation 0 = closed (lid flat on the base, screen facing down); open = lift about the hinge
    this.lid.rotation.x = (-a * 108 * Math.PI) / 180;
  }
  setGlow(g: number) {
    this.glow = g;
    this.screenMat.emissiveIntensity = 1.15 * g;
    this.glowMat.color.set('#CEFF00').multiplyScalar(0.22 * g);
  }
  /** typing 0..1 drives the code glow; the caret itself advances only via typeChars() (one char per real keystroke) */
  update(dt: number, typing: number) {
    this.caret += dt;
    this.light.intensity = 0.7 * this.glow * this.lightScale * this.lightScale * (0.92 + 0.08 * Math.sin(this.caret * 7.3));
    this.texT += dt;
    // the view follows the line being typed (smooth, not a jump)
    const target = Math.max(0, this.typeLine - 7);
    this.scroll += (target - this.scroll) * (1 - Math.exp(-4 * dt));
    // restore keycaps whose press has ended
    if (this.pressed.length) {
      const now = this.caret;
      this.pressed = this.pressed.filter((p) => {
        if (now >= p.until) { this.setCapY(p.idx, 0); return false; }
        return true;
      });
    }
    if (this.glow > 0.01 && this.lidA > 0.2 && this.texT > 1 / 15) {
      this.texT = 0;
      this.draw();
    }
  }
  /** advance the caret by n real keystrokes (called by the overlay, one per brain tap) */
  typeChars(n: number) {
    for (let i = 0; i < n; i++) {
      const line = this.lines[this.typeLine % this.lines.length];
      if (this.typeChar >= line.len) {
        this.typeLine++;
        this.typeChar = 0;
        if (this.typeLine >= this.lines.length) {
          this.typeLine = 0;
          this.scroll = 0; // clean restart, no rewind animation
        }
      } else {
        this.typeChar++;
      }
    }
  }
  /** dip the keycap under the striking finger — real key travel: finger + key go down together */
  press(side: 'L' | 'R') {
    if (!this.caps) return;
    const last = side === 'L' ? this.lastKeyL : this.lastKeyR;
    const row = Math.max(0, Math.min(3, Math.round((last.z - this.keyZ0) / this.keyPitch)));
    const col = Math.max(0, Math.min(11, Math.round((last.x - this.keyX0) / this.keyPitch)));
    const idx = row * 12 + col;
    this.setCapY(idx, -0.0025);
    this.pressed.push({ idx, until: this.caret + 0.09 });
  }
  private setCapY(idx: number, dy: number) {
    if (!this.caps || idx < 0 || idx >= 48) return;
    const row = Math.floor(idx / 12), col = idx % 12;
    const m = new Matrix4();
    m.makeTranslation(this.keyX0 + col * this.keyPitch + (row % 2) * 0.004, LAPTOP.T + 0.0022 + dy, this.keyZ0 + row * this.keyPitch);
    this.caps.setMatrixAt(idx, m);
    this.caps.instanceMatrix.needsUpdate = true;
  }
  /** world-space key points for the two hands (on the keyboard, left / right half) */
  keyPoints(side: 'L' | 'R', phase: number, out: Vector3) {
    const { W, D, T } = LAPTOP;
    const sx = side === 'L' ? -1 : 1;
    // fingertips rest ON the keycap tops (cap top = T + 0.0042); wrists stay put — only a
    // small wander so the hands read as working the home row, not drifting around it
    const lx = sx * W * (0.17 + 0.02 * Math.sin(phase * 1.7));
    const lz = -D * 0.12 + 0.015 * Math.sin(phase * 2.3);
    out.set(lx, T + 0.0045, lz);
    (side === 'L' ? this.lastKeyL : this.lastKeyR).set(lx, T + 0.0045, lz);
    return this.group.localToWorld(out);
  }
  /** world-space grip points on the left / right edge (carrying) */
  gripPoint(side: 'L' | 'R', out: Vector3) {
    const { W, T } = LAPTOP;
    out.set((side === 'L' ? -1 : 1) * (W / 2 + 0.01), T * 0.5, 0.02);
    return this.group.localToWorld(out);
  }
  get points() {
    return { L: this.kL, R: this.kR };
  }
  dispose() {
    this.group.removeFromParent();
    this.mats.forEach((m) => m.dispose());
    this.geos.forEach((g) => g.dispose());
    this.screenTex.dispose();
  }
}
