import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  CanvasTexture,
  Color,
  CylinderGeometry,
  InstancedMesh,
  Matrix4,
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

/**
 * A procedural laptop (no brand, ≈9k tris) with the project's real screenshot on its display.
 * Same material language as the robot: satin titanium unibody (#8C929B), graphite details (#30343B),
 * black-glass display with a soft reflection sheen, individual keycaps with a faint lime backlight bleed.
 * Units: laptop width 1.6. Origin: hinge line, centre.
 */
const W = 1.6;
const D = 1.08;
const T = 0.045;
const LT = 0.024;
const LH = 1.03;
const SW = 1.44;
const SH = 0.9;
const CHIN = 0.072;

function radialTexture(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([o, col]) => grd.addColorStop(o, col));
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function sheenTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 160;
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 256, 160);
  grd.addColorStop(0, 'rgba(255,255,255,0)');
  grd.addColorStop(0.36, 'rgba(255,255,255,0)');
  grd.addColorStop(0.5, 'rgba(255,255,255,0.9)');
  grd.addColorStop(0.62, 'rgba(255,255,255,0)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 160);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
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

function buildLaptop(screenTex) {
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const body = keep(new MeshPhysicalMaterial({ color: new Color('#8c929b'), metalness: 0.72, roughness: 0.4, envMapIntensity: 0.62, clearcoat: 0.25, clearcoatRoughness: 0.35 }));
  const graphite = keep(new MeshPhysicalMaterial({ color: new Color('#30343b'), metalness: 0.4, roughness: 0.55, envMapIntensity: 0.7 }));
  const well = keep(new MeshStandardMaterial({ color: new Color('#111317'), roughness: 0.8, metalness: 0.1, emissive: new Color(ACCENT), emissiveIntensity: 0.016 }));
  const keyMat = keep(new MeshPhysicalMaterial({ color: new Color('#1d2025'), metalness: 0.1, roughness: 0.5, envMapIntensity: 0.55, clearcoat: 0.15 }));
  const pad = keep(new MeshPhysicalMaterial({ color: new Color('#7a8089'), metalness: 0.6, roughness: 0.32, clearcoat: 0.4, clearcoatRoughness: 0.2, envMapIntensity: 0.7 }));
  const bezel = keep(new MeshPhysicalMaterial({ color: new Color('#040506'), metalness: 0, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.55 }));
  const screen = keep(new MeshBasicMaterial({ map: screenTex, toneMapped: false, color: new Color(0.94, 0.94, 0.94) }));
  const sheenTex = keep(sheenTexture());
  const sheen = keep(new MeshBasicMaterial({ map: sheenTex, transparent: true, opacity: 0.06, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  const shadowTex = keep(radialTexture([[0, 'rgba(0,0,0,0.85)'], [0.45, 'rgba(0,0,0,0.45)'], [1, 'rgba(0,0,0,0)']]));
  const glowTex = keep(radialTexture([[0, 'rgba(206,255,0,0.55)'], [0.5, 'rgba(206,255,0,0.12)'], [1, 'rgba(206,255,0,0)']]));

  const root = new Object3D();
  const geo = (g) => keep(g);
  const mesh = (g, m, pos, rot) => {
    const o = new Mesh(g, m);
    if (pos) o.position.set(...pos);
    if (rot) o.rotation.set(...rot);
    return o;
  };

  // base unibody
  const base = mesh(geo(new RoundedBoxGeometry(W, T, D, 5, 0.022)), body, [0, T / 2, D / 2]);
  root.add(base);
  // keyboard well (recessed, faint lime bleed between keys)
  const wellZ0 = 0.085, wellZ1 = 0.615;
  root.add(mesh(geo(new PlaneGeometry(1.372, wellZ1 - wellZ0)), well, [0, T + 0.0006, (wellZ0 + wellZ1) / 2], [-Math.PI / 2, 0, 0]));
  // keycaps (instanced)
  const capGeo = geo(new RoundedBoxGeometry(1, 0.012, 1, 2, 0.004));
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
      caps.push([x + w / 2, z, w, depth]);
      x += w + gap;
    });
    z += (ri === 0 ? 0.05 : 0.078) + gap + (ri === 0 ? 0.006 : 0);
  });
  const keys = new InstancedMesh(capGeo, keyMat, caps.length);
  const m4 = new Matrix4();
  const tmp = new Object3D();
  caps.forEach(([x, kz, w, d], i) => {
    tmp.position.set(x, T + 0.0065, kz + d / 2 - 0.04);
    tmp.scale.set(w, 1, d);
    tmp.updateMatrix();
    m4.copy(tmp.matrix);
    keys.setMatrixAt(i, m4);
  });
  keys.instanceMatrix.needsUpdate = true;
  root.add(keys);
  // trackpad
  root.add(mesh(geo(new RoundedBoxGeometry(0.54, 0.002, 0.31, 2, 0.001)), pad, [0, T + 0.0004, 0.84]));
  // front lip / thumb scoop shadow line
  root.add(mesh(geo(new PlaneGeometry(0.3, 0.004)), graphite, [0, T * 0.55, D + 0.0002]));
  // hinge barrel
  const hinge = mesh(geo(new CylinderGeometry(0.019, 0.019, W * 0.84, 24)), graphite, [0, T + 0.006, 0.018], [0, 0, Math.PI / 2]);
  root.add(hinge);

  // lid (pivot on the hinge)
  const lid = new Object3D();
  lid.position.set(0, T + 0.006, 0.018);
  root.add(lid);
  lid.add(mesh(geo(new RoundedBoxGeometry(W, LT, LH, 5, 0.012)), body, [0, LT / 2, LH / 2]));
  // display face (underside of the lid when closed → faces the viewer when open)
  lid.add(mesh(geo(new PlaneGeometry(W - 0.024, LH - 0.024)), bezel, [0, -0.0006, LH / 2], [Math.PI / 2, 0, 0]));
  const scr = mesh(geo(new PlaneGeometry(SW, SH)), screen, [0, -0.0011, CHIN + SH / 2], [Math.PI / 2, 0, 0]);
  lid.add(scr);
  const sh = mesh(geo(new PlaneGeometry(SW, SH)), sheen, [0, -0.0016, CHIN + SH / 2], [Math.PI / 2, 0, 0]);
  lid.add(sh);

  // soft contact shadow + faint lime underglow
  const shadow = mesh(geo(new PlaneGeometry(2.5, 1.7)), keep(new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false })), [0, -0.002, D / 2], [-Math.PI / 2, 0, 0]);
  root.add(shadow);
  const glow = mesh(geo(new PlaneGeometry(2.9, 1.9)), keep(new MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0.0, blending: AdditiveBlending, depthWrite: false, toneMapped: false })), [0, -0.003, D / 2], [-Math.PI / 2, 0, 0]);
  root.add(glow);

  return {
    root,
    lid,
    sheen,
    glow: glow.material,
    tris: 0,
    dispose: () => disposables.forEach((d) => d.dispose?.()),
  };
}

function Laptop({ src, stateRef, lite, reduced, onReady }) {
  const tex = useLoader(TextureLoader, src);
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  useMemo(() => {
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
  }, [tex, gl]);
  const lap = useMemo(() => buildLaptop(tex), [tex]);
  useEffect(() => () => lap.dispose(), [lap]);

  const anim = useRef({ lid: reduced ? 1.9 : 0.5, yaw: -0.34, pitch: 0, lift: 0, glow: 0, t: Math.random() * 10, first: true });

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 30);
    const a = anim.current;
    const s = stateRef.current;
    a.t += dt;
    const open = reduced ? 1 : s.reveal;
    const ease = open * open * (3 - 2 * open);
    const lidT = 0.42 + (1.9 - 0.42) * ease;
    const yawT = s.side * (-0.36 + 0.2 * ease) + (lite ? 0 : s.px * 0.2);
    const pitchT = lite ? 0 : s.py * 0.07;
    const liftT = s.hover ? 0.025 : 0;
    a.lid = damp(a.lid, lidT, reduced ? 50 : 7, dt);
    a.yaw = damp(a.yaw, yawT, 5, dt);
    a.pitch = damp(a.pitch, pitchT, 5, dt);
    a.lift = damp(a.lift, liftT, 6, dt);
    a.glow = damp(a.glow, s.hover ? 1 : 0.35 * ease, 4, dt);
    lap.lid.rotation.x = -a.lid;
    lap.root.rotation.set(a.pitch, a.yaw, 0);
    const bob = reduced || lite ? 0 : Math.sin(a.t * 1.05) * 0.006;
    lap.root.position.set(0, a.lift + bob, -D / 2 + 0.06);
    lap.sheen.opacity = 0.035 + 0.05 * (0.5 + 0.5 * Math.sin(a.yaw * 3 + 0.6)) + a.lift * 1.2;
    lap.sheen.map.offset.x = a.yaw * 0.6;
    lap.glow.opacity = 0.05 + 0.1 * a.glow;
    if (a.first) {
      a.first = false;
      requestAnimationFrame(() => onReady?.());
    }
    const moving = Math.abs(a.lid - lidT) + Math.abs(a.yaw - yawT) + Math.abs(a.pitch - pitchT) + Math.abs(a.lift - liftT) > 1e-4;
    if (moving || (!reduced && !lite)) invalidate();
  });

  return <primitive object={lap.root} />;
}

function Rig() {
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    camera.lookAt(0, 0.43, 0.02);
  }, [camera]);
  return null;
}

/**
 * The canvas that sits over a ProjectShot box. `hostRef` is the <a> box (pointer + scroll tracking).
 */
export default function DeviceCanvas({ src, hostRef, visible, lite, reduced, side = 1, onReady, onGone }) {
  const stateRef = useRef({ reveal: 0, px: 0, py: 0, hover: false, side });
  const invalidateRef = useRef(null);
  const goneRef = useRef(onGone);
  useEffect(() => {
    goneRef.current = onGone;
  });
  useEffect(() => () => goneRef.current?.(), []);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const kick = () => invalidateRef.current?.();
    const measure = () => {
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight || 800;
      stateRef.current.reveal = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.75)));
      kick();
    };
    const move = (e) => {
      if (e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      stateRef.current.px = ((e.clientX - r.left) / r.width) * 2 - 1;
      stateRef.current.py = ((e.clientY - r.top) / r.height) * 2 - 1;
      kick();
    };
    const enter = (e) => {
      if (e.pointerType === 'touch') return;
      stateRef.current.hover = true;
      kick();
    };
    const leave = () => {
      Object.assign(stateRef.current, { hover: false, px: 0, py: 0 });
      kick();
    };
    measure();
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerenter', enter);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('focus', enter);
    el.addEventListener('blur', leave);
    return () => {
      window.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerenter', enter);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('focus', enter);
      el.removeEventListener('blur', leave);
    };
  }, [hostRef]);

  return (
    <Canvas
      frameloop={visible ? 'demand' : 'never'}
      dpr={lite ? [1, 1.5] : [1, 1.75]}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 24, position: [0, 1.2, 4.0], near: 0.1, far: 30 }}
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
        <Laptop src={src} stateRef={stateRef} lite={lite} reduced={reduced} onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}
