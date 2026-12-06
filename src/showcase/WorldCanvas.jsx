import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  EdgesGeometry,
  Fog,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PlaneGeometry,
  Points,
  PointsMaterial,
  SRGBColorSpace,
  TorusGeometry,
  IcosahedronGeometry,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import StudioEnv from './StudioEnv';
import { ACCENT, BG, damp } from './shared';

/**
 * The page's continuous 3D world. 1 viewport of scroll = U world units of camera travel; every
 * section owns a quiet structure placed at its own scroll position, pushed back in depth and to the
 * sides so it moves with real parallax and never sits behind body text at full strength.
 *   work         → floating glass panes (a nod to the laptops)
 *   capabilities → wire constellation (icosahedron shells)
 *   principles   → five titanium pillars with lime edges ("5 Core Pillars")
 *   about        → orbit rings around a graphite core
 *   contact      → a lime horizon grid the camera glides over
 */
const U = 4.2;

function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.3, 'rgba(255,255,255,0.5)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function gridTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(206,255,0,0.55)';
  g.lineWidth = 2;
  g.strokeRect(0, 0, 256, 256);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.wrapS = t.wrapT = 1000; // RepeatWrapping
  t.repeat.set(26, 26);
  t.anisotropy = 4;
  return t;
}

function buildWorld(lite) {
  const disp = [];
  const keep = (x) => (disp.push(x), x);
  const titanium = keep(new MeshPhysicalMaterial({ color: new Color('#8c929b'), metalness: 0.8, roughness: 0.34, envMapIntensity: 0.55, clearcoat: 0.3, transparent: true, opacity: 1 }));
  const graphite = keep(new MeshPhysicalMaterial({ color: new Color('#30343b'), metalness: 0.6, roughness: 0.45, envMapIntensity: 0.6 }));
  const glass = keep(new MeshPhysicalMaterial({ color: new Color('#1a1f27'), metalness: 0.2, roughness: 0.08, clearcoat: 1, envMapIntensity: 1.2, transparent: true, opacity: 0.35, depthWrite: false }));
  const limeLine = keep(new LineBasicMaterial({ color: new Color(ACCENT), transparent: true, opacity: 0.38, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  const softLine = keep(new LineBasicMaterial({ color: new Color('#8c929b'), transparent: true, opacity: 0.22, depthWrite: false }));
  const groups = {};

  // dust through the whole column
  const N = lite ? 380 : 1100;
  const pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 16;
    pos[i * 3 + 1] = -Math.random() * U * 14 + U;
    pos[i * 3 + 2] = -1.5 - Math.random() * 9;
  }
  const dg = keep(new BufferGeometry());
  dg.setAttribute('position', new BufferAttribute(pos, 3));
  const dust = new Points(dg, keep(new PointsMaterial({ map: keep(dotTexture()), size: lite ? 0.07 : 0.055, color: new Color('#cfd6e0'), transparent: true, opacity: 0.5, depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true })));

  // work: glass panes
  {
    const g = new Group();
    const pane = keep(new RoundedBoxGeometry(1.6, 1.0, 0.02, 3, 0.03));
    const edge = keep(new EdgesGeometry(pane, 30));
    [[-7.2, 0.6, -9, 0.5], [5.2, -0.4, -7.2, -0.45], [-6.6, -1.8, -10, 0.3], [4.8, 1.6, -9, -0.3]].forEach(([x, y, z, ry], i) => {
      const m = new Mesh(pane, glass);
      m.position.set(x, y, z);
      m.rotation.set(0.1, ry, 0);
      m.add(new LineSegments(edge, i % 2 ? softLine : limeLine));
      m.userData.spin = 0.05 * (i % 2 ? -1 : 1);
      g.add(m);
    });
    groups.work = g;
  }
  // capabilities: wire constellation
  {
    const g = new Group();
    [[-7.2, 0.4, -9.5, 1.1], [5.0, -0.6, -7.5, 1.4], [1.5, 2.6, -12, 1.8]].forEach(([x, y, z, r], i) => {
      const geo = keep(new EdgesGeometry(keep(new IcosahedronGeometry(r, i === 2 ? 1 : 0))));
      const l = new LineSegments(geo, i === 1 ? limeLine : softLine);
      l.position.set(x, y, z);
      l.userData.spin = 0.06 + i * 0.02;
      g.add(l);
    });
    groups.capabilities = g;
  }
  // principles: 5 pillars
  {
    const g = new Group();
    const pil = keep(new RoundedBoxGeometry(0.42, 3.2, 0.42, 3, 0.05));
    const pe = keep(new EdgesGeometry(pil, 25));
    for (let i = 0; i < 5; i++) {
      const sideX = i % 2 ? 1 : -1;
      const m = new Mesh(pil, titanium);
      m.position.set(sideX > 0 ? 4.6 + (i % 3) * 1.1 : -7.4 - (i % 3) * 0.8, (2 - i) * 0.55, -8.2 - i * 0.7);
      m.rotation.y = i * 0.5;
      m.add(new LineSegments(pe, limeLine));
      m.userData.spin = 0.04 * sideX;
      m.userData.float = i;
      g.add(m);
    }
    groups.principles = g;
  }
  // about: orbit rings
  {
    const g = new Group();
    const core = new Mesh(keep(new IcosahedronGeometry(0.6, 3)), graphite);
    core.position.set(5.6, 0.2, -8);
    g.add(core);
    [1.2, 1.7, 2.3].forEach((r, i) => {
      const t = new Mesh(keep(new TorusGeometry(r, 0.008, 6, 120)), keep(new MeshBasicMaterial({ color: new Color(i === 1 ? ACCENT : '#8c929b'), transparent: true, opacity: i === 1 ? 0.6 : 0.3, toneMapped: false })));
      t.position.copy(core.position);
      t.rotation.set(1.2 + i * 0.25, i * 0.6, 0);
      t.userData.spin = 0.08 * (i % 2 ? -1 : 1);
      g.add(t);
    });
    groups.about = g;
  }
  // contact: horizon grid
  {
    const g = new Group();
    const gt = keep(gridTexture());
    const plane = new Mesh(keep(new PlaneGeometry(60, 60)), keep(new MeshBasicMaterial({ map: gt, transparent: true, opacity: 0.32, depthWrite: false, blending: AdditiveBlending, toneMapped: false })));
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(0, -1.5, -14);
    plane.userData.grid = gt;
    g.add(plane);
    groups.contact = g;
  }
  return { dust, groups, dispose: () => disp.forEach((d) => d.dispose?.()) };
}

function World({ lite, onReady }) {
  const { scene, camera, invalidate } = useThree();
  const w = useMemo(() => buildWorld(lite), [lite]);
  useEffect(() => () => w.dispose(), [w]);
  const st = useRef({ y: 0, mx: 0, my: 0, cx: 0, cy: 0, t: 0, first: true, anchors: {} });

  useEffect(() => {
    scene.fog = new Fog(BG, 6, 16);
    const s = st.current;
    const measure = () => {
      const vh = window.innerHeight;
      for (const id of Object.keys(w.groups)) {
        const el = document.getElementById(id);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        const mid = r.top + window.scrollY + Math.min(r.height, vh) / 2;
        s.anchors[id] = (-mid / vh) * U;
        w.groups[id].position.y = s.anchors[id];
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(document.body);
    const move = (e) => {
      s.mx = (e.clientX / window.innerWidth) * 2 - 1;
      s.my = (e.clientY / window.innerHeight) * 2 - 1;
    };
    if (!lite) window.addEventListener('pointermove', move, { passive: true });
    return () => {
      scene.fog = null;
      ro.disconnect();
      window.removeEventListener('pointermove', move);
    };
  }, [scene, w, lite]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 30);
    const s = st.current;
    s.t += dt;
    const vh = window.innerHeight;
    const target = (-(window.scrollY + vh / 2) / vh) * U;
    s.y = damp(s.y, target, 9, dt);
    s.cx = damp(s.cx, s.mx * 0.35, 3, dt);
    s.cy = damp(s.cy, -s.my * 0.2, 3, dt);
    camera.position.set(s.cx, s.y + s.cy, 0);
    camera.lookAt(s.cx * 0.4, s.y + s.cy * 0.5, -8);
    // fade in once past the hero (the hero keeps its own floor)
    const heroFade = Math.min(1, Math.max(0, (window.scrollY - vh * 0.35) / (vh * 0.6)));
    w.dust.material.opacity = 0.5 * heroFade;
    for (const g of Object.values(w.groups)) {
      g.visible = heroFade > 0.01 && Math.abs(g.position.y - s.y) < U * 1.8;
      if (!g.visible) continue;
      g.children.forEach((m) => {
        if (m.userData.spin) m.rotation.y += m.userData.spin * dt;
        if (m.userData.float !== undefined) m.position.y = (2 - m.userData.float) * 0.55 + Math.sin(s.t * 0.5 + m.userData.float) * 0.12;
        if (m.userData.grid) m.userData.grid.offset.y -= dt * 0.04;
      });
    }
    if (s.first) {
      s.first = false;
      requestAnimationFrame(() => onReady?.());
    }
  });

  return (
    <>
      <primitive object={w.dust} />
      {Object.entries(w.groups).map(([k, g]) => (
        <primitive key={k} object={g} />
      ))}
      <directionalLight position={[-3, 4, 2]} intensity={1.0} color="#f4f1ec" />
      <directionalLight position={[3, -1, -2]} intensity={0.35} color="#CEFF00" />
    </>
  );
}

export default function WorldCanvas({ lite, onReady }) {
  // pause rendering when the tab is hidden
  const vis = useRef(true);
  useEffect(() => {
    const f = () => (vis.current = !document.hidden);
    document.addEventListener('visibilitychange', f);
    return () => document.removeEventListener('visibilitychange', f);
  }, []);
  return (
    <Canvas
      dpr={lite ? [1, 1.25] : [1, 1.5]}
      gl={{ alpha: true, antialias: !lite, powerPreference: 'high-performance' }}
      camera={{ fov: 50, position: [0, 0, 0], near: 0.1, far: 40 }}
      onCreated={({ gl }) => {
        gl.toneMapping = ACESFilmicToneMapping;
        gl.outputColorSpace = SRGBColorSpace;
        gl.setClearColor(0x000000, 0);
      }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <StudioEnv />
      <World lite={lite} onReady={onReady} />
    </Canvas>
  );
}
