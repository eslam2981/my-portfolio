import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  TextureLoader,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import StudioEnv from './StudioEnv';
import { ACCENT, damp } from './shared';
import { LAPTOP } from './laptopPose';

/**
 * Procedural laptop v2 (no brand). Same material language as the robot: satin titanium unibody
 * (#8C929B), graphite details (#30343B), black-glass display with a real env reflection layer.
 * Details: thin bezels + camera, hinge barrel, speaker grilles, side ports, rubber feet, power LED,
 * individual keycaps with lime backlit legends (ripple on hover), trackpad, soft contact shadow.
 * The display shows a browser window (address bar with the project's real domain) and the live
 * project's screenshot, which slowly scrolls / zooms while the pointer is over it.
 * Units: laptop width 1.6. Origin: hinge line, centre.
 */
const { W, D, T, LT, LH, SW, SH, CHIN } = LAPTOP;
const BAR = 0.062; // browser address bar height on screen

function radialTexture(stops, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const h = size / 2;
  const grd = g.createRadialGradient(h, h, 0, h, h, h);
  stops.forEach(([o, col]) => grd.addColorStop(o, col));
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function browserBarTexture(domain) {
  const w = 1024;
  const h = Math.round((w * BAR) / SW);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#15181e';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  g.fillRect(0, h - 1, w, 1);
  const cy = h / 2;
  ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => {
    g.beginPath();
    g.arc(18 + i * 15, cy, 4.6, 0, Math.PI * 2);
    g.fillStyle = col;
    g.globalAlpha = 0.85;
    g.fill();
  });
  g.globalAlpha = 1;
  // url pill
  const px = 92;
  const pw = w - px - 70;
  const ph = h - 14;
  g.fillStyle = '#0b0d11';
  g.beginPath();
  g.roundRect(px, (h - ph) / 2, pw, ph, ph / 2);
  g.fill();
  g.strokeStyle = 'rgba(206,255,0,0.22)';
  g.lineWidth = 1;
  g.stroke();
  // lock
  g.strokeStyle = '#CEFF00';
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(px + 18, cy - 1.5, 3.2, Math.PI, 0);
  g.stroke();
  g.fillStyle = '#CEFF00';
  g.fillRect(px + 13.5, cy - 1, 9, 7);
  g.font = '500 15px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  g.textBaseline = 'middle';
  g.fillStyle = '#8e96a7';
  g.fillText('https://', px + 32, cy + 0.5);
  const pre = g.measureText('https://').width;
  g.fillStyle = '#e8ecf3';
  g.fillText(domain || '', px + 32 + pre, cy + 0.5);
  // live dot
  g.fillStyle = '#CEFF00';
  g.beginPath();
  g.arc(w - 40, cy, 4, 0, Math.PI * 2);
  g.fill();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const ROWS = [
  { u: Array(14).fill(1), d: 0.05 },
  { u: [...Array(13).fill(1), 2] },
  { u: [1.5, ...Array(12).fill(1), 1.5] },
  { u: [1.8, ...Array(11).fill(1), 2.2] },
  { u: [2.3, ...Array(10).fill(1), 2.7] },
  { u: [1, 1, 1.25, 6.2, 1.25, 1, 1, 1] },
];

function buildLaptop(shotTex, domain) {
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const body = keep(new MeshPhysicalMaterial({ color: new Color('#8c929b'), metalness: 0.74, roughness: 0.38, envMapIntensity: 0.68, clearcoat: 0.3, clearcoatRoughness: 0.3 }));
  const graphite = keep(new MeshPhysicalMaterial({ color: new Color('#30343b'), metalness: 0.45, roughness: 0.5, envMapIntensity: 0.7 }));
  const rubber = keep(new MeshStandardMaterial({ color: new Color('#0c0d10'), roughness: 0.95, metalness: 0 }));
  const well = keep(new MeshStandardMaterial({ color: new Color('#0f1115'), roughness: 0.82, metalness: 0.1, emissive: new Color(ACCENT), emissiveIntensity: 0.02 }));
  const keyMat = keep(new MeshPhysicalMaterial({ color: new Color('#1b1e23'), metalness: 0.1, roughness: 0.52, envMapIntensity: 0.55, clearcoat: 0.12 }));
  const legendMat = keep(new MeshBasicMaterial({ color: new Color('#ffffff'), transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  const pad = keep(new MeshPhysicalMaterial({ color: new Color('#7d838c'), metalness: 0.6, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.18, envMapIntensity: 0.75 }));
  const bezel = keep(new MeshPhysicalMaterial({ color: new Color('#030405'), metalness: 0, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.5 }));
  const shotMat = keep(new MeshBasicMaterial({ map: shotTex, toneMapped: false, color: new Color(0.95, 0.95, 0.95) }));
  const barTex = keep(browserBarTexture(domain));
  const barMat = keep(new MeshBasicMaterial({ map: barTex, toneMapped: false }));
  const glassMat = keep(new MeshPhysicalMaterial({ color: new Color('#000000'), metalness: 0, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, transparent: true, opacity: 1, blending: AdditiveBlending, depthWrite: false }));
  const camMat = keep(new MeshPhysicalMaterial({ color: new Color('#0b0f16'), metalness: 0.2, roughness: 0.1, clearcoat: 1, envMapIntensity: 1.2 }));
  const ledMat = keep(new MeshBasicMaterial({ color: new Color(ACCENT), toneMapped: false }));
  const grilleMat = keep(new MeshBasicMaterial({ color: new Color('#16181c') }));
  const shadowTex = keep(radialTexture([[0, 'rgba(0,0,0,0.88)'], [0.45, 'rgba(0,0,0,0.45)'], [1, 'rgba(0,0,0,0)']]));
  const glowTex = keep(radialTexture([[0, 'rgba(206,255,0,0.55)'], [0.5, 'rgba(206,255,0,0.12)'], [1, 'rgba(206,255,0,0)']]));
  const spillTex = keep(radialTexture([[0, 'rgba(206,255,0,0.5)'], [0.6, 'rgba(206,255,0,0.08)'], [1, 'rgba(206,255,0,0)']], 64));

  const root = new Object3D();
  const geo = (g) => keep(g);
  const mesh = (g, m, pos, rot) => {
    const o = new Mesh(g, m);
    if (pos) o.position.set(...pos);
    if (rot) o.rotation.set(...rot);
    return o;
  };

  // ---- base ----
  root.add(mesh(geo(new RoundedBoxGeometry(W, T, D, 6, 0.02)), body, [0, T / 2, D / 2]));
  // chamfer highlight line around the deck (machined edge)
  root.add(mesh(geo(new RoundedBoxGeometry(W - 0.012, 0.0016, D - 0.012, 3, 0.0008)), keep(new MeshPhysicalMaterial({ color: new Color('#c7ccd3'), metalness: 0.9, roughness: 0.18, envMapIntensity: 1.1 })), [0, T + 0.0002, D / 2]));
  // rubber feet
  const footGeo = geo(new CylinderGeometry(0.03, 0.03, 0.008, 20));
  [[-0.66, 0.1], [0.66, 0.1], [-0.66, D - 0.1], [0.66, D - 0.1]].forEach(([x, z]) => root.add(mesh(footGeo, rubber, [x, -0.003, z])));
  // side ports (left: 2× USB-C, right: 1× USB-C + audio)
  const portGeo = geo(new RoundedBoxGeometry(0.004, 0.012, 0.05, 2, 0.003));
  [0.26, 0.34].forEach((z) => root.add(mesh(portGeo, rubber, [-W / 2 - 0.0005, T * 0.5, z])));
  root.add(mesh(portGeo, rubber, [W / 2 + 0.0005, T * 0.5, 0.3]));
  root.add(mesh(geo(new CylinderGeometry(0.0065, 0.0065, 0.004, 14)), rubber, [W / 2 + 0.0005, T * 0.5, 0.42], [0, 0, Math.PI / 2]));
  // power LED on the front lip
  root.add(mesh(geo(new CircleGeometry(0.004, 14)), ledMat, [0.58, T * 0.5, D + 0.0012]));
  // thumb scoop
  root.add(mesh(geo(new PlaneGeometry(0.3, 0.004)), graphite, [0, T * 0.55, D + 0.0003]));

  // keyboard well
  const wellZ0 = 0.085;
  const wellZ1 = 0.615;
  root.add(mesh(geo(new PlaneGeometry(1.372, wellZ1 - wellZ0)), well, [0, T + 0.0006, (wellZ0 + wellZ1) / 2], [-Math.PI / 2, 0, 0]));
  // speaker grilles either side of the keyboard
  const dot = geo(new CircleGeometry(0.0042, 8));
  const grille = [];
  for (const sx of [-1, 1])
    for (let r = 0; r < 26; r++)
      for (let c = 0; c < 3; c++) grille.push([sx * (0.745 - c * 0.014 - (r % 2) * 0.007), wellZ0 + 0.015 + r * 0.019]);
  const gr = new InstancedMesh(dot, grilleMat, grille.length);
  const tmp = new Object3D();
  grille.forEach(([x, z], i) => {
    tmp.position.set(x, T + 0.0007, z);
    tmp.rotation.set(-Math.PI / 2, 0, 0);
    tmp.scale.set(1, 1, 1);
    tmp.updateMatrix();
    gr.setMatrixAt(i, tmp.matrix);
  });
  root.add(gr);

  // keycaps + backlit legends (instanced)
  const capGeo = geo(new RoundedBoxGeometry(1, 0.012, 1, 2, 0.004));
  const legendGeo = geo(new PlaneGeometry(1, 1));
  const caps = [];
  const gap = 0.013;
  let z = 0.12;
  ROWS.forEach((row, ri) => {
    const sum = row.u.reduce((a, b) => a + b, 0);
    const unit = (1.36 - gap * (row.u.length - 1)) / sum;
    const depth = row.d ?? 0.078;
    let x = -0.68;
    row.u.forEach((u) => {
      const w = u * unit;
      caps.push([x + w / 2, z, w, depth, u]);
      x += w + gap;
    });
    z += (ri === 0 ? 0.05 : 0.078) + gap + (ri === 0 ? 0.006 : 0);
  });
  const keys = new InstancedMesh(capGeo, keyMat, caps.length);
  const legends = new InstancedMesh(legendGeo, legendMat, caps.length);
  const keyPos = [];
  caps.forEach(([x, kz, w, d, u], i) => {
    const cz = kz + d / 2 - 0.04;
    tmp.rotation.set(0, 0, 0);
    tmp.position.set(x, T + 0.0065, cz);
    tmp.scale.set(w, 1, d);
    tmp.updateMatrix();
    keys.setMatrixAt(i, tmp.matrix);
    // legend: a small glyph-sized glow on the cap's upper-left (wide keys: a short bar)
    const lw = u > 1.6 ? Math.min(w * 0.4, 0.06) : 0.014;
    tmp.position.set(u > 1.6 ? x : x - w * 0.18, T + 0.0128, cz - d * 0.16);
    tmp.rotation.set(-Math.PI / 2, 0, 0);
    tmp.scale.set(lw, u > 1.6 ? 0.004 : 0.012, 1);
    tmp.updateMatrix();
    legends.setMatrixAt(i, tmp.matrix);
    legends.setColorAt(i, new Color(ACCENT).multiplyScalar(0.12));
    keyPos.push([x, cz]);
  });
  keys.instanceMatrix.needsUpdate = true;
  legends.instanceMatrix.needsUpdate = true;
  root.add(keys);
  root.add(legends);
  // backlight spill under the keys
  const spill = mesh(geo(new PlaneGeometry(1.5, 0.62)), keep(new MeshBasicMaterial({ map: spillTex, transparent: true, opacity: 0.05, blending: AdditiveBlending, depthWrite: false, toneMapped: false })), [0, T + 0.0009, (wellZ0 + wellZ1) / 2], [-Math.PI / 2, 0, 0]);
  root.add(spill);

  // trackpad (with a machined rim)
  root.add(mesh(geo(new RoundedBoxGeometry(0.556, 0.0016, 0.326, 2, 0.0008)), graphite, [0, T + 0.0002, 0.84]));
  root.add(mesh(geo(new RoundedBoxGeometry(0.54, 0.002, 0.31, 2, 0.001)), pad, [0, T + 0.0006, 0.84]));
  // hinge barrel + end caps
  root.add(mesh(geo(new CylinderGeometry(0.02, 0.02, W * 0.86, 28)), graphite, [0, T + 0.006, 0.018], [0, 0, Math.PI / 2]));

  // ---- lid ----
  const lid = new Object3D();
  lid.position.set(0, T + 0.006, 0.018);
  root.add(lid);
  lid.add(mesh(geo(new RoundedBoxGeometry(W, LT, LH, 6, 0.011)), body, [0, LT / 2, LH / 2]));
  lid.add(mesh(geo(new PlaneGeometry(W - 0.02, LH - 0.02)), bezel, [0, -0.0006, LH / 2], [Math.PI / 2, 0, 0]));
  // camera + ambient sensor in the top bezel
  lid.add(mesh(geo(new CircleGeometry(0.009, 20)), camMat, [0, -0.0012, LH - 0.018], [Math.PI / 2, 0, 0]));
  lid.add(mesh(geo(new CircleGeometry(0.003, 12)), keep(new MeshBasicMaterial({ color: new Color('#1d2a3f') })), [0.022, -0.0012, LH - 0.018], [Math.PI / 2, 0, 0]));
  // browser bar + screenshot
  const shotH = SH - BAR;
  lid.add(mesh(geo(new PlaneGeometry(SW, BAR)), barMat, [0, -0.0011, CHIN + shotH + BAR / 2], [Math.PI / 2, 0, 0]));
  lid.add(mesh(geo(new PlaneGeometry(SW, shotH)), shotMat, [0, -0.0011, CHIN + shotH / 2], [Math.PI / 2, 0, 0]));
  // glass reflection layer over the whole display
  lid.add(mesh(geo(new PlaneGeometry(W - 0.02, LH - 0.02)), glassMat, [0, -0.0018, LH / 2], [Math.PI / 2, 0, 0]));

  // contact shadow + lime underglow
  root.add(mesh(geo(new PlaneGeometry(2.6, 1.75)), keep(new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false })), [0, -0.007, D / 2], [-Math.PI / 2, 0, 0]));
  const glow = mesh(geo(new PlaneGeometry(3, 2)), keep(new MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false })), [0, -0.008, D / 2], [-Math.PI / 2, 0, 0]);
  root.add(glow);

  // screenshot crop: fill the area below the bar, aligned to the top of the page
  const imgAspect = shotTex.image ? shotTex.image.width / shotTex.image.height : 1.6;
  const areaAspect = SW / shotH;
  const baseRepeatY = Math.min(1, imgAspect / areaAspect);
  shotTex.repeat.set(1, baseRepeatY);
  shotTex.offset.set(0, 1 - baseRepeatY);

  return {
    root,
    lid,
    glow: glow.material,
    spill: spill.material,
    legends,
    keyPos,
    shotTex,
    baseRepeatY,
    dispose: () => disposables.forEach((d) => d.dispose?.()),
  };
}

const tmpColor = new Color();
const LIME = new Color(ACCENT);

function Laptop({ src, domain, stateRef, lite, reduced, onReady }) {
  const tex = useLoader(TextureLoader, src);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  useMemo(() => {
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
  }, [tex, gl]);
  const lap = useMemo(() => buildLaptop(tex, domain), [tex, domain]);
  useEffect(() => () => lap.dispose(), [lap]);

  const anim = useRef({ lid: reduced ? LAPTOP.LID_OPEN : LAPTOP.LID_CLOSED, yaw: LAPTOP.YAW0 * (stateRef.current.side || 1), pitch: 0, lift: 0, glow: 0, t: 0, first: true, zoom: 0, scroll: 0, ripple: -1, hoverWas: false, legends: 0 });

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 30);
    const a = anim.current;
    const s = stateRef.current;
    a.t += dt;
    const open = reduced ? 1 : s.reveal;
    const ease = open * open * open * (open * (open * 6 - 15) + 10); // smootherstep: soft start and end
    const lidT = LAPTOP.LID_CLOSED + (LAPTOP.LID_OPEN - LAPTOP.LID_CLOSED) * ease;
    const face = s.hover && !lite ? s.px * 0.38 : lite ? 0 : s.px * 0.12;
    const yawT = s.side * (LAPTOP.YAW0 + 0.2 * ease) + face + s.dragYaw;
    const pitchT = lite ? 0 : s.py * (s.hover ? 0.1 : 0.05);
    const liftT = s.hover ? 0.03 : 0;
    // The lid is a scrubbed function of scroll (both directions). The damping only smooths scroll steps;
    // on the first frame, or after the canvas was paused off-screen, it starts exactly at the
    // scroll-derived pose so it can never visibly spring open/closed when it comes into view.
    if (a.first || s.resume) {
      s.resume = false;
      a.lid = lidT;
      a.yaw = yawT;
      a.glow = s.hover ? 1 : 0.35 * ease;
    }
    a.lid = damp(a.lid, lidT, reduced ? 50 : 9, dt);
    a.yaw = damp(a.yaw, yawT, s.dragging ? 14 : 5, dt);
    a.pitch = damp(a.pitch, pitchT, 5, dt);
    a.lift = damp(a.lift, liftT, 6, dt);
    a.glow = damp(a.glow, s.hover ? 1 : 0.35 * ease, 4, dt);
    lap.lid.rotation.x = -a.lid;
    lap.root.rotation.set(a.pitch, a.yaw, 0);
    const bob = reduced || lite ? 0 : Math.sin(a.t * 1.05) * 0.006;
    lap.root.position.set(0, a.lift + bob, LAPTOP.ROOT_Z);
    lap.glow.opacity = 0.05 + 0.12 * a.glow;
    lap.spill.opacity = 0.03 + 0.07 * a.glow * ease;

    // screen: gentle "browsing" — zoom in and read down the page while hovered
    a.zoom = damp(a.zoom, s.hover && !reduced ? 1 : 0, 2.2, dt);
    if (s.hover && !reduced) a.scroll += dt * 0.07;
    else a.scroll = damp(a.scroll, 0, 2, dt);
    const ry = lap.baseRepeatY / (1 + 0.14 * a.zoom);
    const rx = 1 / (1 + 0.14 * a.zoom);
    const travel = 1 - ry;
    const f = 0.5 - 0.5 * Math.cos(a.scroll * Math.PI); // 0→1→0 ping-pong
    lap.shotTex.repeat.set(rx, ry);
    lap.shotTex.offset.set((1 - rx) * 0.5, travel - (travel - (1 - lap.baseRepeatY) * 0) * f * Math.min(1, a.zoom * 1.4));

    // keyboard backlight: a ripple from the centre when the pointer arrives, then a calm breathing glow
    if (s.hover && !a.hoverWas && !reduced) a.ripple = 0;
    a.hoverWas = s.hover;
    a.legends = damp(a.legends, s.hover ? 1 : ease * 0.35, 3, dt);
    let rippling = false;
    if (a.ripple >= 0) {
      a.ripple += dt;
      rippling = a.ripple < 1.4;
      if (!rippling) a.ripple = -1;
    }
    if (rippling || Math.abs(a.legends - (s.hover ? 1 : ease * 0.35)) > 0.002 || s.hover) {
      const R = (a.ripple >= 0 ? a.ripple : 9) * 1.15;
      const breathe = s.hover && !reduced ? 0.06 * Math.sin(a.t * 2.2) : 0;
      for (let i = 0; i < lap.keyPos.length; i++) {
        const [x, kz] = lap.keyPos[i];
        const d = Math.hypot(x, (kz - 0.36) * 1.4);
        const wave = Math.exp(-((d - R) ** 2) / 0.004);
        const v = 0.1 + (0.32 + breathe) * a.legends + 0.9 * wave;
        lap.legends.setColorAt(i, tmpColor.copy(LIME).multiplyScalar(v));
      }
      lap.legends.instanceColor.needsUpdate = true;
    }

    if (a.first) {
      a.first = false;
      requestAnimationFrame(() => requestAnimationFrame(() => onReady?.()));
    }
    const moving = Math.abs(a.lid - lidT) + Math.abs(a.yaw - yawT) + Math.abs(a.pitch - pitchT) + Math.abs(a.lift - liftT) > 1e-4;
    if (moving || rippling || s.hover || (!reduced && !lite)) invalidate();
  });

  return <primitive object={lap.root} />;
}

function Rig() {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.lookAt(...LAPTOP.LOOK);
  }, [camera]);
  return null;
}

/**
 * The canvas that sits over a ProjectShot box. `hostRef` is the <a> box (pointer + scroll tracking).
 * Drag sideways to spin the laptop (inertia, springs back); a drag never triggers the link.
 */
export default function DeviceCanvas({ src, domain, hostRef, visible, lite, reduced, side = 1, onReady, onGone }) {
  // render the first frame even while off-screen (preloaded ahead), so the model is ready and already
  // posed for the current scroll position before the visitor reaches it
  const [drawnOnce, setDrawnOnce] = useState(false);
  const stateRef = useRef({ side, reveal: 0, px: 0, py: 0, hover: false, dragYaw: 0, dragV: 0, dragging: false });
  // when the canvas was paused off-screen, its next frame starts at the current scroll pose (no catch-up spring)
  useEffect(() => {
    if (!visible) {
      stateRef.current.resume = true;
      return undefined;
    }
    // coming back into view: draw right away at the current scroll pose (don't wait for the next scroll event)
    const id = requestAnimationFrame(() => invalidateRef.current?.());
    return () => cancelAnimationFrame(id);
  }, [visible]);
  const invalidateRef = useRef(null);
  const goneRef = useRef(onGone);
  useEffect(() => {
    goneRef.current = onGone;
  });
  useEffect(() => () => goneRef.current?.(), []);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;
    const st = stateRef.current;
    const kick = () => invalidateRef.current?.();
    const measure = () => {
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      // scrubbed by scroll in both directions: closed while the card's top is at the bottom edge,
      // fully open once it reaches ~15% from the top (a long, calm travel)
      st.reveal = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.85)));
      kick();
    };
    let drag = null;
    let raf = 0;
    const spring = () => {
      if (drag) return;
      st.dragYaw += st.dragV;
      st.dragV *= 0.9;
      st.dragYaw *= 0.94;
      kick();
      if (Math.abs(st.dragYaw) > 0.002 || Math.abs(st.dragV) > 0.0005) raf = requestAnimationFrame(spring);
      else {
        st.dragYaw = 0;
        st.dragV = 0;
      }
    };
    const down = (e) => {
      drag = { x: e.clientX, x0: e.clientX, moved: false };
      el.dataset.dragged = '';
    };
    const move = (e) => {
      if (drag) {
        const dx = e.clientX - drag.x;
        drag.x = e.clientX;
        if (Math.abs(e.clientX - drag.x0) > 6) {
          drag.moved = true;
          st.dragging = true;
          el.dataset.dragged = '1';
        }
        if (drag.moved) {
          st.dragYaw = Math.max(-1.1, Math.min(1.1, st.dragYaw + dx * 0.009));
          st.dragV = dx * 0.009;
        }
        kick();
      }
      if (e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      st.px = ((e.clientX - r.left) / r.width) * 2 - 1;
      st.py = ((e.clientY - r.top) / r.height) * 2 - 1;
      kick();
    };
    const up = () => {
      if (!drag) return;
      drag = null;
      st.dragging = false;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(spring);
    };
    const enter = (e) => {
      if (e.pointerType === 'touch') return;
      st.hover = true;
      kick();
    };
    const leave = () => {
      Object.assign(st, { hover: false, px: 0, py: 0 });
      up();
      kick();
    };
    measure();
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    el.addEventListener('pointerdown', down);
    window.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('focus', enter);
    el.addEventListener('blur', leave);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      el.removeEventListener('pointerdown', down);
      window.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('focus', enter);
      el.removeEventListener('blur', leave);
    };
  }, [hostRef]);

  return (
    <Canvas
      frameloop={visible || !drawnOnce ? 'demand' : 'never'}
      dpr={lite ? [1, 1.5] : [1, 2]}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: LAPTOP.FOV, position: LAPTOP.CAM, near: 0.1, far: 30 }}
      onCreated={({ gl, invalidate }) => {
        gl.toneMapping = ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.0;
        gl.outputColorSpace = SRGBColorSpace;
        gl.setClearColor(0x000000, 0);
        invalidateRef.current = invalidate;
      }}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      aria-hidden="true"
    >
      <Rig />
      <StudioEnv />
      <directionalLight position={[-2.5, 4, 3]} intensity={1.15} color="#f4f1ec" />
      <directionalLight position={[3, 2, -3]} intensity={1.6} color="#c4d4ff" />
      <Suspense fallback={null}>
        <Laptop src={src} domain={domain} stateRef={stateRef} lite={lite} reduced={reduced} onReady={() => { setDrawnOnce(true); onReady?.(); }} />
      </Suspense>
    </Canvas>
  );
}
