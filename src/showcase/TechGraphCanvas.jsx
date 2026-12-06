import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Points,
  PointsMaterial,
  Raycaster,
  SphereGeometry,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import StudioEnv from './StudioEnv';
import { ACCENT, damp } from './shared';

const LIME = new Color(ACCENT);
const DIM = new Color('#3a4150');
const MID = new Color('#6b7280');

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function buildScene(graph) {
  const keep = [];
  const k = (x) => (keep.push(x), x);
  const root = new Group();
  const glowTex = k(glowTexture());
  const glass = k(new MeshPhysicalMaterial({ color: new Color('#07080a'), metalness: 0, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.1 }));
  const titanium = k(new MeshPhysicalMaterial({ color: new Color('#8c929b'), metalness: 0.72, roughness: 0.38, envMapIntensity: 0.7, clearcoat: 0.2 }));
  const hubGeo = k(new SphereGeometry(0.11, 40, 24));
  const ringGeo = k(new TorusGeometry(0.15, 0.011, 12, 72));
  const coreGeo = k(new SphereGeometry(0.052, 28, 18));
  const hitGeo = k(new SphereGeometry(0.15, 10, 8));
  const hitMat = k(new MeshBasicMaterial({ visible: false }));

  const items = graph.nodes.map((n) => {
    const g = new Group();
    g.position.set(...n.pos);
    root.add(g);
    let ring = null;
    let coreMat;
    if (n.kind === 'hub') {
      g.add(new Mesh(hubGeo, glass));
      coreMat = k(new MeshBasicMaterial({ color: LIME.clone(), toneMapped: false }));
      ring = new Mesh(ringGeo, coreMat);
      g.add(ring);
    } else if (n.strong) {
      coreMat = k(new MeshBasicMaterial({ color: LIME.clone().multiplyScalar(0.85), toneMapped: false }));
      g.add(new Mesh(coreGeo, coreMat));
    } else {
      g.add(new Mesh(coreGeo, titanium));
    }
    const spr = new Sprite(k(new SpriteMaterial({ map: glowTex, color: n.kind === 'skill' && !n.strong ? new Color('#c9d6ff') : LIME.clone(), transparent: true, opacity: 0.25, depthWrite: false, blending: AdditiveBlending })));
    spr.scale.setScalar(n.kind === 'hub' ? 0.6 : 0.34);
    g.add(spr);
    const hit = new Mesh(hitGeo, hitMat);
    hit.userData.id = n.id;
    g.add(hit);
    return { n, g, ring, spr, coreMat, hit, s: 1, glow: 0.25, dim: 1 };
  });
  const itemById = Object.fromEntries(items.map((it) => [it.n.id, it]));

  // edges
  const pos = new Float32Array(graph.edges.length * 6);
  const col = new Float32Array(graph.edges.length * 6);
  graph.edges.forEach((e, i) => {
    const a = graph.byId[e.a].pos;
    const b = graph.byId[e.b].pos;
    pos.set([...a, ...b], i * 6);
  });
  const eg = k(new BufferGeometry());
  eg.setAttribute('position', new BufferAttribute(pos, 3));
  eg.setAttribute('color', new BufferAttribute(col, 3));
  const lines = new LineSegments(eg, k(new LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false })));
  root.add(lines);

  // pulses travelling along the active edges
  const MAXP = 24;
  const pg = k(new BufferGeometry());
  const pp = new Float32Array(MAXP * 3);
  pg.setAttribute('position', new BufferAttribute(pp, 3));
  pg.setDrawRange(0, 0);
  const pulses = new Points(pg, k(new PointsMaterial({ map: glowTex, color: LIME, size: 0.09, transparent: true, depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true })));
  root.add(pulses);

  return { root, items, itemById, lines, col, pulses, pp, pg, MAXP, hits: items.map((i) => i.hit), dispose: () => keep.forEach((x) => x.dispose?.()) };
}

function Graph({ graph, active, onHover, onSelect, lite, reduced, labelsRef, hostRef }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  // pull the camera back on narrow boxes (phones) so the whole graph fits the width
  useEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    camera.position.z = Math.max(5.3, 2.05 / (Math.tan((camera.fov * Math.PI) / 360) * aspect));
    camera.updateProjectionMatrix();
  }, [camera, size.width, size.height]);
  const sc = useMemo(() => buildScene(graph), [graph]);
  useEffect(() => () => sc.dispose(), [sc]);
  const st = useRef({ yaw: 0.6, pitch: -0.12, vYaw: 0, tYaw: 0.6, tPitch: -0.12, px: 0, py: 0, drag: null, hover: null, t: 0, focus: null });
  const ray = useMemo(() => new Raycaster(), []);
  const v2 = useMemo(() => new Vector2(), []);
  const v3 = useMemo(() => new Vector3(), []);
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  // bring a node picked from the list to the front
  useEffect(() => {
    const s = st.current;
    if (!active?.id || active.source !== 'list') return;
    const p = graph.byId[active.id]?.pos;
    if (!p) return;
    const target = -Math.atan2(p[0], p[2]);
    let d = target - s.yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    s.focus = s.yaw + d;
  }, [active, graph]);

  // pointer: hover pick, drag to rotate (horizontal drags only on touch so the page keeps scrolling)
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    const s = st.current;
    const pick = (cx, cy) => {
      const r = el.getBoundingClientRect();
      v2.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(v2, camera);
      const hit = ray.intersectObjects(sc.hits, false)[0];
      return hit ? hit.object.userData.id : null;
    };
    const move = (e) => {
      const r = el.getBoundingClientRect();
      s.px = ((e.clientX - r.left) / r.width) * 2 - 1;
      s.py = ((e.clientY - r.top) / r.height) * 2 - 1;
      if (s.drag) {
        const dx = e.clientX - s.drag.x;
        s.drag.x = e.clientX;
        s.vYaw = dx * 0.0065;
        s.tYaw += dx * 0.0065;
        s.focus = null;
        if (Math.abs(e.clientX - s.drag.x0) > 6) s.drag.moved = true;
        return;
      }
      if (e.pointerType === 'touch') return;
      const id = pick(e.clientX, e.clientY);
      if (id !== s.hover) {
        s.hover = id;
        el.style.cursor = id ? 'pointer' : 'grab';
        onHover(id);
      }
    };
    const down = (e) => {
      s.drag = { x: e.clientX, x0: e.clientX, moved: false, id: e.pointerId };
    };
    const up = (e) => {
      const d = s.drag;
      s.drag = null;
      if (d && !d.moved) onSelect(pick(e.clientX, e.clientY));
    };
    const leave = () => {
      s.px = 0;
      s.py = 0;
      s.drag = null;
      if (s.hover) {
        s.hover = null;
        onHover(null);
      }
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', leave);
    el.addEventListener('pointerleave', leave);
    return () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', leave);
      el.removeEventListener('pointerleave', leave);
    };
  }, [hostRef, camera, sc, ray, v2, onHover, onSelect]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 30);
    const s = st.current;
    s.t += dt;
    const act = activeRef.current?.id ?? null;
    const nb = act ? graph.neighbours[act] : null;

    // rotation: slow auto spin (paused while something is active), drag inertia, pointer parallax
    if (!s.drag) {
      if (s.focus !== null) {
        s.tYaw = damp(s.tYaw, s.focus, 4, dt);
        if (Math.abs(s.tYaw - s.focus) < 0.002) s.focus = null;
      } else {
        s.tYaw += s.vYaw;
        s.vYaw *= Math.exp(-3.2 * dt);
        if (!act && !reduced) s.tYaw += dt * 0.12;
      }
    }
    s.yaw = damp(s.yaw, s.tYaw + (lite ? 0 : s.px * 0.22), 6, dt);
    s.pitch = damp(s.pitch, -0.12 + (lite ? 0 : s.py * 0.16), 5, dt);
    sc.root.rotation.set(s.pitch, s.yaw, 0);
    sc.root.position.y = reduced ? 0 : Math.sin(s.t * 0.6) * 0.02;
    sc.root.updateMatrixWorld();

    // node states
    for (const it of sc.items) {
      const id = it.n.id;
      const isA = id === act;
      const isN = !!nb?.has(id);
      const tS = isA ? 1.6 : isN ? 1.18 : 1;
      const tG = isA ? 1 : isN ? 0.55 : act ? 0.08 : it.n.kind === 'hub' ? 0.35 : 0.22;
      const tD = !act || isA || isN ? 1 : 0.28;
      it.s = damp(it.s, tS, 9, dt);
      it.glow = damp(it.glow, tG, 7, dt);
      it.dim = damp(it.dim, tD, 7, dt);
      it.g.scale.setScalar(it.s);
      it.spr.material.opacity = it.glow;
      if (it.coreMat) it.coreMat.color.copy(LIME).multiplyScalar(0.25 + 0.75 * it.dim * (it.n.kind === 'hub' || isA ? 1 : 0.85));
      if (it.ring) it.ring.lookAt(camera.position);
    }

    // edges
    let np = 0;
    graph.edges.forEach((e, i) => {
      const on = act && (e.a === act || e.b === act);
      const c = on ? LIME : act ? DIM : e.kind === 'hub' ? MID : DIM;
      const m = on ? 0.95 : act ? 0.18 : e.kind === 'hub' ? 0.34 : 0.22;
      for (let j = 0; j < 2; j++) sc.col.set([c.r * m, c.g * m, c.b * m], i * 6 + j * 3);
      if (on && np < sc.MAXP && !reduced) {
        const from = graph.byId[e.a === act ? e.a : e.b].pos;
        const to = graph.byId[e.a === act ? e.b : e.a].pos;
        const f = (s.t * 0.9 + i * 0.37) % 1;
        sc.pp.set([from[0] + (to[0] - from[0]) * f, from[1] + (to[1] - from[1]) * f, from[2] + (to[2] - from[2]) * f], np * 3);
        np++;
      }
    });
    sc.lines.geometry.attributes.color.needsUpdate = true;
    sc.pg.attributes.position.needsUpdate = true;
    sc.pg.setDrawRange(0, np);

    // DOM labels (projected, depth-faded; no React re-render)
    const labels = labelsRef.current;
    if (labels) {
      for (const it of sc.items) {
        const el = labels[it.n.id];
        if (!el) continue;
        it.g.getWorldPosition(v3);
        const depth = v3.z; // toward the camera = positive
        v3.project(camera);
        const x = (v3.x * 0.5 + 0.5) * size.width;
        const y = (-v3.y * 0.5 + 0.5) * size.height;
        const isA = it.n.id === act;
        const isN = !!nb?.has(it.n.id);
        const front = Math.min(1, Math.max(0, (depth + 1.2) / 1.6));
        const o = act ? (isA ? 1 : isN ? 0.9 : 0.14) : it.n.kind === 'hub' ? 0.55 + 0.45 * front : 0.18 + 0.72 * front;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${(y + (it.n.kind === 'hub' ? 30 : 13) * it.s).toFixed(1)}px, 0) translate(-50%, 0)`;
        el.style.opacity = o.toFixed(3);
        el.style.zIndex = String(isA ? 999 : Math.round(front * 100));
        el.dataset.state = isA ? 'active' : isN ? 'near' : '';
      }
    }
  });

  return <primitive object={sc.root} />;
}

export default function TechGraphCanvas({ graph, active, onHover, onSelect, visible, lite, reduced, hostRef }) {
  const labelsRef = useRef({});
  return (
    <>
      <Canvas
        frameloop={visible ? 'always' : 'never'}
        dpr={lite ? [1, 1.5] : [1, 1.75]}
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        camera={{ fov: 32, position: [0, 0.05, 5.3], near: 0.1, far: 30 }}
        onCreated={({ gl }) => {
          gl.toneMapping = ACESFilmicToneMapping;
          gl.outputColorSpace = SRGBColorSpace;
          gl.setClearColor(0x000000, 0);
        }}
        style={{ position: 'absolute', inset: 0 }}
        aria-hidden="true"
      >
        <StudioEnv />
        <directionalLight position={[-2, 3, 3]} intensity={1.1} />
        <Graph graph={graph} active={active} onHover={onHover} onSelect={onSelect} lite={lite} reduced={reduced} labelsRef={labelsRef} hostRef={hostRef} />
      </Canvas>
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {graph.nodes.map((n) => (
          <span
            key={n.id}
            ref={(el) => {
              labelsRef.current[n.id] = el;
            }}
            className={`skill-graph-label absolute left-0 top-0 whitespace-nowrap font-mono-code ${n.kind === 'hub' ? 'text-[10px] uppercase tracking-widest text-[#CEFF00]' : 'text-[10.5px] text-[#C9CFDA] data-[state=active]:text-[#CEFF00] data-[state=active]:font-bold data-[state=near]:text-white'}`}
            style={{ opacity: 0, willChange: 'transform, opacity' }}
          >
            {n.label}
          </span>
        ))}
      </div>
    </>
  );
}
