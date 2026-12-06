import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Fog,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  Points,
  PointsMaterial,
  QuadraticBezierCurve3,
  Raycaster,
  RingGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Sprite,
  SpriteMaterial,
  TorusGeometry,
  Vector2,
  Vector3,
} from 'three';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import StudioEnv from './StudioEnv';
import { ACCENT, damp } from './shared';
import { layoutGraph } from './skillGraph';

/**
 * Skill graph v2 — clusters on a fixed, well-spaced grid, curved glowing links, depth fog, nodes sized
 * by level, and a screen-space label solver: every frame each label tries a few positions (outward
 * first) and is only shown where it touches no other label, no node and no HUD text. Hidden labels
 * fade back in when space frees up. Rotation is a gentle sway clamped to ±YAW_MAX so clusters never
 * swing across each other.
 */
const LIME = new Color(ACCENT);
const EDGE_IDLE = new Color('#5b6577');
const EDGE_DIM = new Color('#2a303b');
const YAW_MAX = 0.32;
const PITCH_MAX = 0.14;
const PAD = 5; // px kept free around every label
const SEG = 18; // curve segments per link

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.22, 'rgba(255,255,255,0.42)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function curveFor(a, b, kind) {
  const A = new Vector3(...a);
  const B = new Vector3(...b);
  const mid = A.clone().add(B).multiplyScalar(0.5);
  if (kind === 'hub') {
    const d = B.clone().sub(A);
    mid.add(new Vector3(-d.y, d.x, 0).multiplyScalar(0.12));
  } else {
    // cross-cluster links arc toward the camera and the centre, so they never cut through a cluster
    mid.multiplyScalar(0.55);
    mid.z += 0.75;
  }
  return new QuadraticBezierCurve3(A, mid, B);
}

function buildScene(graph, resolution) {
  const keep = [];
  const k = (x) => (keep.push(x), x);
  const root = new Group();
  const glowTex = k(glowTexture());
  const glass = k(new MeshPhysicalMaterial({ color: new Color('#06070a'), metalness: 0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.2 }));
  const titanium = k(new MeshPhysicalMaterial({ color: new Color('#8c929b'), metalness: 0.75, roughness: 0.34, envMapIntensity: 0.85, clearcoat: 0.3 }));
  const hubGeo = k(new SphereGeometry(0.12, 48, 28));
  const ringGeo = k(new TorusGeometry(0.165, 0.009, 12, 96));
  const haloGeo = k(new RingGeometry(0.2, 0.206, 96));
  const strongGeo = k(new SphereGeometry(0.058, 32, 20));
  const softGeo = k(new SphereGeometry(0.044, 28, 18));
  const hitGeo = k(new SphereGeometry(0.15, 10, 8));
  const hitMat = k(new MeshBasicMaterial({ visible: false }));

  const items = graph.nodes.map((n) => {
    const g = new Group();
    root.add(g);
    let ring = null;
    let halo = null;
    let coreMat = null;
    let r;
    if (n.kind === 'hub') {
      g.add(new Mesh(hubGeo, glass));
      coreMat = k(new MeshBasicMaterial({ color: LIME.clone(), toneMapped: false }));
      ring = new Mesh(ringGeo, coreMat);
      g.add(ring);
      halo = new Mesh(haloGeo, k(new MeshBasicMaterial({ color: LIME.clone(), transparent: true, opacity: 0.25, depthWrite: false, toneMapped: false })));
      g.add(halo);
      r = 0.21;
    } else if (n.strong) {
      coreMat = k(new MeshBasicMaterial({ color: LIME.clone().multiplyScalar(0.9), toneMapped: false }));
      g.add(new Mesh(strongGeo, coreMat));
      r = 0.07;
    } else {
      g.add(new Mesh(softGeo, titanium));
      r = 0.055;
    }
    const spr = new Sprite(k(new SpriteMaterial({ map: glowTex, color: n.kind === 'skill' && !n.strong ? new Color('#c9d6ff') : LIME.clone(), transparent: true, opacity: 0.25, depthWrite: false, blending: AdditiveBlending })));
    spr.scale.setScalar(n.kind === 'hub' ? 0.7 : n.strong ? 0.36 : 0.26);
    g.add(spr);
    const hit = new Mesh(hitGeo, hitMat);
    hit.userData.id = n.id;
    g.add(hit);
    return { n, g, ring, halo, spr, coreMat, hit, r, s: 1, glow: 0.25, dim: 1, sx: 0, sy: 0, sr: 0, depth: 0 };
  });
  const itemById = Object.fromEntries(items.map((it) => [it.n.id, it]));

  const edges = graph.edges.map((e) => {
    const geo = k(new LineSegmentsGeometry());
    const mat = k(new LineMaterial({ color: EDGE_IDLE.clone(), linewidth: e.kind === 'hub' ? 1.3 : 1.1, transparent: true, opacity: 0.5, depthWrite: false, blending: AdditiveBlending, worldUnits: false }));
    mat.resolution.copy(resolution);
    const line = new LineSegments2(geo, mat);
    root.add(line);
    return { e, geo, mat, line, curve: null, ia: itemById[e.a], ib: itemById[e.b] };
  });

  const MAXP = 32;
  const pg = k(new BufferGeometry());
  const pp = new Float32Array(MAXP * 3);
  pg.setAttribute('position', new BufferAttribute(pp, 3));
  pg.setDrawRange(0, 0);
  root.add(new Points(pg, k(new PointsMaterial({ map: glowTex, color: LIME, size: 0.1, transparent: true, depthWrite: false, blending: AdditiveBlending, sizeAttenuation: true }))));

  const DUST = 140;
  const dg = k(new BufferGeometry());
  const dp = new Float32Array(DUST * 3);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < DUST; i++) {
    dp[i * 3] = rnd() * 3.4;
    dp[i * 3 + 1] = rnd() * 2;
    dp[i * 3 + 2] = rnd() * 1.6 - 0.4;
  }
  dg.setAttribute('position', new BufferAttribute(dp, 3));
  root.add(new Points(dg, k(new PointsMaterial({ map: glowTex, color: new Color('#9aa6bb'), size: 0.03, transparent: true, opacity: 0.35, depthWrite: false, blending: AdditiveBlending }))));

  const relayout = () => {
    items.forEach((it) => it.g.position.set(...it.n.pos));
    edges.forEach((ed) => {
      ed.curve = curveFor(graph.byId[ed.e.a].pos, graph.byId[ed.e.b].pos, ed.e.kind);
      const pts = ed.curve.getPoints(SEG);
      const arr = [];
      for (let i = 0; i < pts.length - 1; i++) arr.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
      ed.geo.setPositions(arr);
    });
  };

  return { root, items, edges, pp, pg, MAXP, hits: items.map((i) => i.hit), relayout, dispose: () => keep.forEach((x) => x.dispose?.()) };
}

const rectsHit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

function Graph({ graph, active, onHover, onSelect, lite, reduced, labelsRef, hudRef, hostRef }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const scene = useThree((s) => s.scene);
  const resolution = useMemo(() => new Vector2(1, 1), []);
  const sc = useMemo(() => buildScene(graph, resolution), [graph, resolution]);
  useEffect(() => () => sc.dispose(), [sc]);
  const sceneFog = useRef(null);

  useEffect(() => {
    scene.fog = new Fog('#0A0C10', 4.6, 9);
    sceneFog.current = scene.fog;
    return () => {
      scene.fog = null;
    };
  }, [scene]);

  // layout + camera distance follow the box shape
  useEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    layoutGraph(graph, aspect);
    sc.relayout();
    const narrow = aspect < 1.3;
    const halfW = narrow ? 1.92 : 2.9;
    const halfH = narrow ? 2.6 : 1.45;
    const t = Math.tan((camera.fov * Math.PI) / 360);
    camera.position.z = Math.max(halfH / t, halfW / (t * aspect));
    camera.updateProjectionMatrix();
    if (scene.fog) {
      scene.fog.near = camera.position.z - 1.0;
      scene.fog.far = camera.position.z + 3.6;
    }
    resolution.set(size.width, size.height);
    sc.edges.forEach((ed) => ed.mat.resolution.copy(resolution));
    labelsRef.current.__measured = false;
  }, [camera, scene, size.width, size.height, graph, sc, resolution, labelsRef]);

  const st = useRef({ yaw: 0, pitch: -0.05, dragYaw: 0, dragPitch: 0, vYaw: 0, px: 0, py: 0, drag: null, hover: null, t: 0, qa: null });
  const ray = useMemo(() => new Raycaster(), []);
  const v2 = useMemo(() => new Vector2(), []);
  const v3 = useMemo(() => new Vector3(), []);
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  // QA hook (only with ?qa in the URL): force a rotation and read back the visible label boxes
  useEffect(() => {
    if (!/[?&]qa\b/.test(window.location.search)) return undefined;
    window.__skillGraphQA = {
      setRotation: (yaw, pitch) => {
        st.current.qa = { yaw, pitch };
      },
      clear: () => {
        st.current.qa = null;
      },
      limits: { yaw: YAW_MAX, pitch: PITCH_MAX },
      labels: () =>
        Object.entries(labelsRef.current)
          .filter(([key, el]) => !key.startsWith('__') && el && el.__rect && parseFloat(el.style.opacity || '0') > 0.02)
          .map(([id, el]) => ({ id, text: el.textContent, ...el.__rect })),
      nodes: () => graph.nodes.length,
    };
    return () => {
      delete window.__skillGraphQA;
    };
  }, [graph, labelsRef]);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return undefined;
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
        const dy = e.clientY - s.drag.y;
        s.drag.x = e.clientX;
        s.drag.y = e.clientY;
        s.vYaw = dx * 0.004;
        s.dragYaw = Math.max(-YAW_MAX, Math.min(YAW_MAX, s.dragYaw + dx * 0.004));
        if (e.pointerType !== 'touch') s.dragPitch = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, s.dragPitch + dy * 0.003));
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
      s.drag = { x: e.clientX, y: e.clientY, x0: e.clientX, moved: false };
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

    // rotation: slow sway + drag (springs back) + pointer parallax, always clamped
    if (!s.drag) {
      s.dragYaw = Math.max(-YAW_MAX, Math.min(YAW_MAX, s.dragYaw + s.vYaw));
      s.vYaw *= Math.exp(-4 * dt);
      s.dragYaw = damp(s.dragYaw, 0, 0.6, dt);
      s.dragPitch = damp(s.dragPitch, 0, 0.8, dt);
    }
    const sway = reduced || act ? 0 : Math.sin(s.t * 0.22) * 0.2;
    const yawT = Math.max(-YAW_MAX, Math.min(YAW_MAX, sway + s.dragYaw + (lite ? 0 : s.px * 0.1)));
    const pitchT = Math.max(-PITCH_MAX, Math.min(PITCH_MAX, -0.05 + s.dragPitch + (lite ? 0 : s.py * 0.06)));
    s.yaw = damp(s.yaw, yawT, 5, dt);
    s.pitch = damp(s.pitch, pitchT, 5, dt);
    if (s.qa) {
      s.yaw = s.qa.yaw;
      s.pitch = s.qa.pitch;
    }
    sc.root.rotation.set(s.pitch, s.yaw, 0);
    sc.root.position.y = reduced ? 0 : Math.sin(s.t * 0.5) * 0.015;
    sc.root.updateMatrixWorld();

    const pxAt1 = size.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    for (const it of sc.items) {
      const id = it.n.id;
      const isA = id === act;
      const isN = !!nb?.has(id);
      it.s = damp(it.s, isA ? 1.45 : isN ? 1.15 : 1, 9, dt);
      it.glow = damp(it.glow, isA ? 1 : isN ? 0.6 : act ? 0.06 : it.n.kind === 'hub' ? 0.38 : 0.24, 7, dt);
      it.dim = damp(it.dim, !act || isA || isN ? 1 : 0.25, 7, dt);
      it.g.scale.setScalar(it.s);
      it.spr.material.opacity = it.glow;
      if (it.coreMat) it.coreMat.color.copy(LIME).multiplyScalar(0.2 + 0.8 * it.dim);
      if (it.halo) {
        it.halo.material.opacity = (0.12 + 0.18 * (0.5 + 0.5 * Math.sin(s.t * 1.6 + it.n.ci))) * it.dim;
        it.halo.lookAt(camera.position);
      }
      if (it.ring) it.ring.lookAt(camera.position);
      it.g.getWorldPosition(v3);
      const dist = camera.position.distanceTo(v3);
      it.depth = v3.z;
      v3.project(camera);
      it.sx = (v3.x * 0.5 + 0.5) * size.width;
      it.sy = (-v3.y * 0.5 + 0.5) * size.height;
      it.sr = Math.max(5, ((it.r * it.s) / dist) * pxAt1);
    }

    let np = 0;
    sc.edges.forEach((ed, i) => {
      const e = ed.e;
      const on = act && (e.a === act || e.b === act);
      const depthF = Math.min(1, Math.max(0.35, ((ed.ia.depth + ed.ib.depth) / 2 + 1) / 1.4));
      const c = on ? LIME : act ? EDGE_DIM : EDGE_IDLE;
      const o = on ? 0.95 : act ? 0.2 : (e.kind === 'hub' ? 0.55 : 0.4) * depthF;
      ed.mat.color.lerp(c, 1 - Math.exp(-8 * dt));
      ed.mat.opacity = damp(ed.mat.opacity, o, 8, dt);
      ed.mat.linewidth = on ? 2.2 : e.kind === 'hub' ? 1.3 : 1.1;
      if (on && np < sc.MAXP && !reduced) {
        const f = (s.t * 0.7 + i * 0.37) % 1;
        const p = ed.curve.getPoint(e.a === act ? f : 1 - f);
        sc.pp.set([p.x, p.y, p.z], np * 3);
        np++;
      }
    });
    sc.pg.attributes.position.needsUpdate = true;
    sc.pg.setDrawRange(0, np);

    // ---------- label solver (DOM labels, screen space) ----------
    const labels = labelsRef.current;
    if (!labels) return;
    if (!labels.__measured) {
      for (const it of sc.items) {
        const el = labels[it.n.id];
        if (el) el.__size = { w: el.offsetWidth, h: el.offsetHeight };
      }
      labels.__measured = true;
    }
    const W = size.width;
    const H = size.height;
    const host = hostRef.current?.getBoundingClientRect();
    const blocked = [];
    (hudRef?.current || []).forEach((h) => {
      if (!h || !host) return;
      const r = h.getBoundingClientRect();
      blocked.push({ x: r.left - host.left - PAD, y: r.top - host.top - PAD, w: r.width + PAD * 2, h: r.height + PAD * 2 });
    });
    const discs = sc.items.map((it) => ({ id: it.n.id, x: it.sx - it.sr - 2, y: it.sy - it.sr - 2, w: it.sr * 2 + 4, h: it.sr * 2 + 4 }));

    const prio = (it) => (it.n.id === act ? 0 : it.n.kind === 'hub' ? 1 : nb?.has(it.n.id) ? 2 : it.n.strong ? 3 : 4);
    const order = [...sc.items].sort((a, b) => prio(a) - prio(b) || b.depth - a.depth);
    const placed = [];
    for (const it of order) {
      const el = labels[it.n.id];
      if (!el || !el.__size) continue;
      const { w, h } = el.__size;
      const gap = it.sr + 5;
      const ox = it.n.out?.[0] ?? 0;
      const oy = -(it.n.out?.[1] ?? 0);
      let cands;
      if (it.n.kind === 'hub') cands = graph.layout === 'column' ? [{ x: it.sx - w / 2, y: it.sy - gap - h }, { x: it.sx - w / 2, y: it.sy + gap }, { x: it.sx - w / 2, y: it.sy - gap - h - 12 }, { x: it.sx - w / 2, y: it.sy + gap + 12 }] : [{ x: it.sx - w / 2, y: it.sy + gap }, { x: it.sx - w / 2, y: it.sy - gap - h }];
      else {
        const outward = ox > 0.35 ? { x: it.sx + gap, y: it.sy - h / 2 } : ox < -0.35 ? { x: it.sx - gap - w, y: it.sy - h / 2 } : oy < 0 ? { x: it.sx - w / 2, y: it.sy - gap - h } : { x: it.sx - w / 2, y: it.sy + gap };
        cands = [
          outward,
          { x: it.sx - w / 2, y: it.sy + gap },
          { x: it.sx - w / 2, y: it.sy - gap - h },
          { x: it.sx + gap, y: it.sy - h / 2 },
          { x: it.sx - gap - w, y: it.sy - h / 2 },
          { x: it.sx + gap * 0.7, y: it.sy + gap * 0.4 },
          { x: it.sx - gap * 0.7 - w, y: it.sy + gap * 0.4 },
          { x: it.sx + gap * 0.7, y: it.sy - gap * 0.4 - h },
          { x: it.sx - gap * 0.7 - w, y: it.sy - gap * 0.4 - h },
        ];
      }
      const tryOrder = el.__cand != null && el.__cand < cands.length ? [el.__cand, ...cands.keys()] : [...cands.keys()];
      let chosen = null;
      let chosenIdx = null;
      for (const ci of tryOrder) {
        const c = cands[ci];
        if (c.x < 2 || c.y < 2 || c.x + w > W - 2 || c.y + h > H - 2) continue;
        const box = { x: c.x - PAD / 2, y: c.y - PAD / 2, w: w + PAD, h: h + PAD };
        if (placed.some((p) => rectsHit(box, p))) continue;
        if (blocked.some((p) => rectsHit(box, p))) continue;
        if (discs.some((d) => d.id !== it.n.id && rectsHit(box, d))) continue;
        chosen = c;
        chosenIdx = ci;
        break;
      }
      if (!chosen) {
        el.style.opacity = '0';
        el.__o = 0;
        el.__rect = null;
        el.__cand = null;
        continue;
      }
      placed.push({ x: chosen.x - PAD / 2, y: chosen.y - PAD / 2, w: w + PAD, h: h + PAD });
      el.__cand = chosenIdx;
      const isA = it.n.id === act;
      const isN = !!nb?.has(it.n.id);
      const front = Math.min(1, Math.max(0, (it.depth + 0.6) / 1.0));
      const target = act ? (isA ? 1 : isN ? 0.95 : 0.22) : it.n.kind === 'hub' ? 1 : 0.62 + 0.38 * front;
      el.__o = damp(el.__o ?? 0, target, 10, dt);
      el.style.opacity = el.__o.toFixed(3);
      el.style.transform = `translate3d(${chosen.x.toFixed(1)}px, ${chosen.y.toFixed(1)}px, 0)`;
      el.__rect = { x: chosen.x, y: chosen.y, w, h };
      el.dataset.state = isA ? 'active' : isN ? 'near' : '';
    }
  });

  return <primitive object={sc.root} />;
}

export default function TechGraphCanvas({ graph, active, onHover, onSelect, visible, lite, reduced, hostRef, hudRef }) {
  const labelsRef = useRef({});
  useEffect(() => {
    document.fonts?.ready?.then(() => {
      labelsRef.current.__measured = false;
    });
  }, []);
  return (
    <>
      <Canvas
        frameloop={visible ? 'always' : 'never'}
        dpr={lite ? [1, 1.5] : [1, 2]}
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
        camera={{ fov: 30, position: [0, 0, 6], near: 0.1, far: 30 }}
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
        <pointLight position={[0, 0, 2.2]} intensity={2.2} distance={6} color={ACCENT} />
        <Graph graph={graph} active={active} onHover={onHover} onSelect={onSelect} lite={lite} reduced={reduced} labelsRef={labelsRef} hudRef={hudRef} hostRef={hostRef} />
      </Canvas>
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {graph.nodes.map((n) => (
          <span
            key={n.id}
            ref={(el) => {
              labelsRef.current[n.id] = el;
            }}
            className={`skill-graph-label absolute left-0 top-0 whitespace-nowrap font-mono-code leading-none transition-colors duration-300 ${
              n.kind === 'hub'
                ? 'px-2 py-1 rounded-full text-[10px] font-bold uppercase tracking-[0.14em] text-[#CEFF00] bg-[#0A0C10]/80 border border-[#CEFF00]/25'
                : 'px-1 py-0.5 text-[11px] text-[#C9CFDA] data-[state=active]:text-[#CEFF00] data-[state=active]:font-bold data-[state=near]:text-white'
            }`}
            style={{ opacity: 0, willChange: 'transform, opacity' }}
          >
            {n.label}
          </span>
        ))}
      </div>
    </>
  );
}
