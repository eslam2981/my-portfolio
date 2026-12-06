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
  private lines: { indent: number; toks: { w: number; c: string }[] }[] = [];
  private scroll = 0;
  private texT = 0;
  private caret = 0;
  private lidA = 0;
  private glow = 0;
  private mats: { dispose: () => void }[] = [];
  private geos: { dispose: () => void }[] = [];
  private kL = new Vector3();
  private kR = new Vector3();
  tris = 0;
  /** soft code-glow light at the screen: lights the robot's face / lens while it codes */
  readonly light = new PointLight('#ffe4bd', 0, 0, 2);
  /** world scale of one laptop unit (set by the overlay each frame) */
  lightScale = 1;

  private accent: string;

  constructor(accent = '#CEFF00') {
    this.accent = accent;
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
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 320;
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
    // restrained on-brand palette: accent keywords, soft white/greys, one muted cool accent
    const pal = [this.accent, '#e6e8ec', '#a9afb9', '#6f7682', '#8a9bb8', '#c9ccd2'];
    let indent = 0;
    for (let i = 0; i < 64; i++) {
      if (i % 9 === 0) indent = 0;
      const toks: { w: number; c: string }[] = [];
      const k = 1 + Math.floor(Math.random() * 4);
      for (let j = 0; j < k; j++) toks.push({ w: 12 + Math.random() * 70, c: j === 0 && Math.random() < 0.4 ? pal[0] : pal[1 + Math.floor(Math.random() * 5)] });
      this.lines.push({ indent, toks });
      if (Math.random() < 0.3) indent = Math.min(3, indent + 1);
      else if (Math.random() < 0.25) indent = Math.max(0, indent - 1);
    }
  }
  private draw() {
    const g = this.ctx;
    g.fillStyle = '#07090b';
    g.fillRect(0, 0, 512, 320);
    // title bar + tabs
    g.fillStyle = '#0d1014';
    g.fillRect(0, 0, 512, 22);
    g.fillStyle = '#1a1f26';
    g.fillRect(8, 6, 70, 12);
    g.fillStyle = 'rgba(206,255,0,.7)';
    g.fillRect(8, 18, 70, 2);
    g.fillStyle = '#12161b';
    g.fillRect(84, 6, 56, 12);
    const lh = 13;
    const first = Math.floor(this.scroll);
    const off = (this.scroll - first) * lh;
    g.save();
    g.beginPath();
    g.rect(0, 24, 512, 296);
    g.clip();
    for (let i = 0; i < 24; i++) {
      const L = this.lines[(first + i) % this.lines.length];
      const y = 30 + i * lh - off;
      g.fillStyle = '#2a3039';
      g.fillRect(10, y + 3, 10, 5); // line number
      let x = 34 + L.indent * 18;
      for (const t of L.toks) {
        g.fillStyle = t.c;
        g.globalAlpha = 0.85;
        g.fillRect(x, y + 2, t.w, 6);
        x += t.w + 7;
      }
      g.globalAlpha = 1;
      if (i === 14) {
        // active line + blinking caret
        g.fillStyle = this.accent + '0f';
        g.fillRect(28, y - 1, 484, lh);
        if (this.caret % 1 < 0.55) {
          g.fillStyle = this.accent;
          g.fillRect(x, y, 2, 10);
        }
      }
    }
    g.restore();
    // minimap
    g.fillStyle = 'rgba(255,255,255,.04)';
    g.fillRect(470, 26, 36, 290);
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
    this.glowMat.color.set(this.accent).multiplyScalar(0.22 * g);
  }
  /** typing 0..1 scrolls the code + moves the caret */
  update(dt: number, typing: number) {
    this.caret += dt;
    this.light.intensity = 0.7 * this.glow * this.lightScale * this.lightScale * (0.92 + 0.08 * Math.sin(this.caret * 7.3));
    this.scroll += dt * typing * 0.9;
    this.texT += dt;
    if (this.glow > 0.01 && this.lidA > 0.2 && this.texT > 1 / 15) {
      this.texT = 0;
      this.draw();
    }
  }
  /** world-space key points for the two hands (on the keyboard, left / right half) */
  keyPoints(side: 'L' | 'R', phase: number, out: Vector3) {
    const { W, D, T } = LAPTOP;
    const sx = side === 'L' ? -1 : 1;
    out.set(sx * W * (0.17 + 0.05 * Math.sin(phase * 1.7)), T + 0.009, -D * 0.12 + 0.03 * Math.sin(phase * 2.3)); // fingertip just on the keycaps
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
