import { useEffect, useMemo, useRef, useState, Suspense } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  CanvasTexture,
  Color,
  Fog,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  QuadraticBezierCurve3,
  SphereGeometry,
  SRGBColorSpace,
  TextureLoader,
  TubeGeometry,
  Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import StudioEnv from './StudioEnv';
import { ACCENT, damp } from './shared';
import { buildLaptop, LAPTOP } from './laptopModel';
import { getSkillGraph } from './skillGraph';
import { onSkill, emitBeat } from './studioBus';
import { portfolioData } from '../data/portfolioData';
import spheraShot from '../assets/2-sphera.png?format=webp&quality=82';
import freshCartShot from '../assets/1-freshcart-new.png?format=webp&quality=82';
import babyZoneShot from '../assets/3-babyzone.png?format=webp&quality=82';
import nutriPlanShot from '../assets/4-nutriplan.png?format=webp&quality=82';
import lensStudioShot from '../assets/5-lensstudio.png?format=webp&quality=82';
import portraitUrl from '../assets/eslam-portrait.jpg?format=webp&w=800&quality=82';

/**
 * THE ROBOT'S STUDIO — one fixed full-page WebGL canvas behind the DOM.
 *
 * One continuous dark cyclorama studio; one camera on one spline; one station per
 * section, scroll-scrubbed (reversible, smooth both directions). The DOM keeps all
 * real content and reveals in sync; the canvas only stages it (desk of laptops,
 * energy tree, engraved plates, museum portrait, contact terminal).
 *
 * PERFORMANCE (the governing constraint):
 *  - ONE canvas / ONE renderer for the whole studio (the robot keeps its own overlay
 *    canvas — its brain is screen-space; merging it would rewrite the roam brain).
 *  - DPR clamped to [1, 1.5]; no postprocessing / no bloom (emissive + additive sprites
 *    instead); no per-frame allocations in useFrame (module temps, instancing, merged
 *    geometries); station groups are hidden when their station is far away, so only
 *    ~one station's props draw at a time; closed laptops hide their keyboard interior;
 *    the loop sleeps to `demand` after 8 s idle and wakes on scroll / pointer.
 *  - Textures are built once in useMemo; strand flow is a scrolling texture offset.
 */
const LIME = new Color(ACCENT);
const SECTIONS = ['hero', 'work', 'capabilities', 'principles', 'about', 'contact'];
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (x, a, b) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Mutable scroll state, shared by every station group. Written only inside useFrame. */
const S = {
  vw: 1440,
  vh: 900,
  mobile: false,
  station: 0, // raw station float 0..5
  smooth: 0, // damped station float (the camera's)
  workP: 0,
  capP: 0,
  prinP: 0,
  aboutP: 0,
  contactP: 0,
  workBeat: 0, // 0..5 across the five laptops
  activePlate: 0,
  summary: 0, // principles summary beat 0..1
  tops: [0, 1, 2, 3, 4, 5, 1e9],
  docH: 0,
  activeSkill: null, // skill id from the DOM list / focus card (studioBus)
  sentState: 'idle', // contact terminal mirror: idle | sent | error
};

// module-scope temps — never allocate in useFrame
const _v1 = new Vector3();
const _v2 = new Vector3();
const _v3 = new Vector3();
const _c1 = new Color();
const _c2 = new Color();

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function radialGlowTexture() {
  return canvasTexture(256, 256, (g, w, h) => {
    const grd = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    grd.addColorStop(0, 'rgba(255,255,255,0.9)');
    grd.addColorStop(0.25, 'rgba(255,255,255,0.28)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
  });
}

/** Camera stations: [pos, look, fov]. The world is one long studio; stations sit further down -z. */
const STATIONS = [
  { pos: [2.4, 1.35, 6.2], look: [0.2, 1.0, 0], fov: 40 }, // hero
  { pos: [0.4, 1.25, 2.6], look: [0, 0.85, -1.2], fov: 42 }, // work — desk
  { pos: [1.4, 1.7, 0.2], look: [-1.2, 1.4, -6.5], fov: 40 }, // capabilities — energy tree
  { pos: [0, 1.5, -4.6], look: [0, 1.05, -11.5], fov: 40 }, // principles — plates
  { pos: [1.2, 1.6, -11.8], look: [-2.0, 1.45, -16.5], fov: 40 }, // about — portrait
  { pos: [2.4, 1.5, -14.8], look: [0.8, 1.2, -21.5], fov: 40 }, // contact — terminal
];
const DESK_X = [-3.8, -1.9, 0, 1.9, 3.8]; // laptop centres on the desk (world x)

/** Reads scroll + section rects into S. Runs inside useFrame (first mounted component). */
function ScrollSync() {
  const els = useRef(null);
  useEffect(() => {
    els.current = SECTIONS.map((id) => document.getElementById(id));
    return () => {
      els.current = null;
    };
  }, []);
  useFrame(() => {
    const vh = window.innerHeight || 900;
    const vw = window.innerWidth || 1440;
    S.vh = vh;
    S.vw = vw;
    S.mobile = vw < 760;
    const docH = document.documentElement.scrollHeight;
    if (docH !== S.docH) {
      S.docH = docH;
      const sy = window.scrollY || 0;
      S.tops = (els.current || []).map((el) => (el ? el.getBoundingClientRect().top + sy : 0));
      S.tops.push(docH);
      // shot-window centres (document coords), in laptop order — the work
      // beat is anchored to these, not to the section (see below)
      S.shotCentres = [...document.querySelectorAll('[data-studio-shot]')]
        .map((el) => {
          const r = el.getBoundingClientRect();
          return { d: el.getAttribute('data-studio-shot'), c: r.top + sy + r.height / 2 };
        })
        .filter((o) => DOMAINS.indexOf(o.d) >= 0)
        .sort((a, b) => DOMAINS.indexOf(a.d) - DOMAINS.indexOf(b.d))
        .map((o) => o.c);
    }
    const sy = window.scrollY || 0;
    const list = els.current || [];
    const ps = [0, 0, 0, 0, 0, 0];
    for (let i = 0; i < 6; i++) {
      const el = list[i];
      if (!el) continue;
      const r = el.getBoundingClientRect();
      ps[i] = clamp01((vh - r.top) / (vh + r.height));
    }
    S.workP = ps[1];
    S.capP = ps[2];
    S.prinP = ps[3];
    S.aboutP = ps[4];
    S.contactP = ps[5];
    // work beat anchored to the project shot windows: laptop i is fully open
    // when its window is centred in the viewport (beat i+0.5). The
    // section-progress mapping is out of phase — the header shifts the cards,
    // so the presentation used to run ~0.5 beat ahead of the card (the next
    // laptop was already opening while its card was still centred).
    const cc = S.shotCentres || [];
    if (cc.length >= 2) {
      const vcB = sy + vh * 0.5;
      let idx;
      if (vcB <= cc[0]) idx = (vcB - cc[0]) / Math.max(1, cc[1] - cc[0]);
      else if (vcB >= cc[cc.length - 1]) idx = cc.length - 1 + (vcB - cc[cc.length - 1]) / Math.max(1, cc[cc.length - 1] - cc[cc.length - 2]);
      else {
        idx = 0;
        for (let i = 0; i < cc.length - 1; i++) {
          if (vcB >= cc[i] && vcB < cc[i + 1]) {
            idx = i + (vcB - cc[i]) / Math.max(1, cc[i + 1] - cc[i]);
            break;
          }
        }
      }
      S.workBeat = Math.max(0, Math.min(5, idx + 0.5));
    } else {
      S.workBeat = clamp01(S.workP) * 5;
    }
    S.activePlate = Math.max(0, Math.min(4, Math.floor(clamp01(S.prinP) * 5)));
    S.summary = sstep(S.prinP, 0.86, 0.97);
    // station float from the viewport centre between section tops
    const vc = sy + vh * 0.5;
    const tops = S.tops;
    let s = 0;
    if (vc >= tops[5]) s = 5;
    else {
      for (let i = 0; i < 5; i++) {
        if (vc >= tops[i] && vc < tops[i + 1]) {
          s = i + (vc - tops[i]) / Math.max(1, tops[i + 1] - tops[i]);
          break;
        }
      }
    }
    S.station = s;
  });
  return null;
}

/** Interpolates the camera along the spline. Must run after ScrollSync. */
function CameraRig() {
  const camera = useThree((s) => s.camera);
  const cur = useRef({ pos: new Vector3(2.4, 1.35, 6.2), look: new Vector3(0.2, 1.0, 0), fov: 40 });
  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 20);
    S.smooth = damp(S.smooth, S.station, 2.6, dt);
    const s = Math.max(0, Math.min(5, S.smooth));
    const i = Math.min(4, Math.floor(s));
    const f = s - i;
    const a = STATIONS[i];
    const b = STATIONS[i + 1];
    // about→contact: HOLD the about framing until the portrait hides (s=4.7)
    // and only then travel to the terminal. The DOM photo is hidden in studio
    // mode, so if the camera drifted toward contact while the frame was still
    // on screen, the user would see an empty frame with the portrait floating
    // off to its left. The portrait group hides at exactly s=4.7.
    // work→cap: the travel is driven by the BEAT, not the section boundary —
    // the Lens window centres at s≈1.93, so a section-driven travel would
    // leave the desk while the last two laptops are still being presented.
    // The camera stays at the desk until beat 4.7 (Lens presented), then
    // travels as the beat goes 4.7→5.0, in sync with the tracking fade below.
    // (At beat 5.0 the i=2 interpolation takes over at the cap station; the
    // small target step at the s=2.0 boundary is absorbed by the damping.)
    let e = f * f * (3 - 2 * f);
    if (i === 4) e = sstep(f, 0.7, 1.0);
    if (i === 1) e = sstep(S.workBeat, 4.7, 5.0);
    // work station: the camera tracks along the desk with the active laptop.
    // The look point follows the PRESENTED laptop (not the continuously
    // interpolated beat position): it glides to the next laptop only late in
    // the beat (beat boundary +0.8→+1.2, when the current laptop is closing
    // and the next is opening), so the presented laptop stays in the
    // right-hand shot window for its whole presentation. A continuous
    // interpolation would drag it across the frame and out of the window
    // mid-beat. The camera damping (lambda 7) smooths the glide.
    const mob = S.mobile ? 1 : 0;
    let ax = 0;
    let lx = 0;
    // gated on the BEAT, not the station: the desk stays tracked until the
    // last laptop is presented (beat 4.7), even though that happens at
    // s≈1.93, past the old s<1.55 gate
    if (s > 0.55 && S.workBeat < 4.7) {
      const beat = Math.max(0, Math.min(4.99, S.workBeat));
      const bi = Math.floor(beat);
      const tw = sstep(beat - bi, 0.8, 1.2); // glide to the next laptop
      const nx = DESK_X[bi] + (DESK_X[Math.min(4, bi + 1)] - DESK_X[bi]) * tw;
      // the tracking stays on until the last laptop is presented (beat 4.7),
      // then fades with the station travel below — the desk must stay framed
      // for the whole work section, not just its first half
      const w = sstep(s, 0.55, 0.9) * (1 - sstep(S.workBeat, 4.7, 5.0));
      // desktop: look ~1.1 world units left of the presented laptop so it
      // lands in the right-hand shot window (3/4 view); mobile: centre it
      ax = (nx * 0.6 * (1 - mob) + nx * mob) * w;
      lx = ((nx - 1.1) * (1 - mob) + nx * mob) * w;
    }
    // mobile: pull the camera in and frame one laptop / one cluster at a time.
    // The mob shrink applies to the station base only — never to the laptop
    // tracking above, or the outer laptops drift off-screen on narrow phones.
    const px = (a.pos[0] + (b.pos[0] - a.pos[0]) * e) * (1 - 0.35 * mob) + ax;
    const py = a.pos[1] + (b.pos[1] - a.pos[1]) * e;
    const pz = a.pos[2] + (b.pos[2] - a.pos[2]) * e - (a.pos[2] - (a.look[2] + (b.look[2] - a.look[2]) * e)) * 0.28 * mob;
    const tx = (a.look[0] + (b.look[0] - a.look[0]) * e) * (1 - 0.3 * mob) + lx;
    const ty = a.look[1] + (b.look[1] - a.look[1]) * e;
    const tz = a.look[2] + (b.look[2] - a.look[2]) * e;
    const c = cur.current;
    c.pos.x = damp(c.pos.x, px, 7, dt);
    c.pos.y = damp(c.pos.y, py, 7, dt);
    c.pos.z = damp(c.pos.z, pz, 7, dt);
    c.look.x = damp(c.look.x, tx, 7, dt);
    c.look.y = damp(c.look.y, ty, 7, dt);
    c.look.z = damp(c.look.z, tz, 7, dt);
    c.fov = damp(c.fov, a.fov + (b.fov - a.fov) * e, 5, dt);
    camera.position.copy(c.pos);
    camera.lookAt(c.look);
    if (Math.abs(camera.fov - c.fov) > 0.01) {
      camera.fov = c.fov;
      camera.updateProjectionMatrix();
    }
    // QA hook (mutation only, no allocation)
    const qa = window.__STUDIO_QA__;
    if (qa) {
      qa.station = +s.toFixed(3);
      qa.rawStation = +S.station.toFixed(3);
      qa.workBeat = +S.workBeat.toFixed(3);
      qa.activePlate = S.activePlate;
      qa.cam[0] = +c.pos.x.toFixed(2);
      qa.cam[1] = +c.pos.y.toFixed(2);
      qa.cam[2] = +c.pos.z.toFixed(2);
    }
  });
  return null;
}

/** The cyclorama stage: floor, back wall, soft wall pool, grid, lights, fog. */
function Stage() {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    scene.fog = new Fog('#0A0C10', 8, 24);
    return () => {
      scene.fog = null;
    };
  }, [scene]);
  const poolTex = useMemo(() => radialGlowTexture(), []);
  return (
    <group>
      <ambientLight intensity={0.28} color="#dfe6f2" />
      <directionalLight position={[-4, 5, 6]} intensity={1.35} color="#fff2e0" />
      <directionalLight position={[4, 3, -4]} intensity={1.9} color="#c4d4ff" />
      <directionalLight position={[-3, 3, -5]} intensity={0.9} color="#b9cdff" />
      <directionalLight position={[0, 6, 2]} intensity={0.55} color="#eef1f6" />
      <spotLight position={[0, 7, -8]} angle={1.1} penumbra={1} intensity={60} distance={30} color="#8fa3c8" />
      {/* floor: near-black satin, soft smeared reflections via env */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -8]}>
        <planeGeometry args={[70, 60]} />
        <meshStandardMaterial color="#0A0C10" roughness={0.3} metalness={0.28} envMapIntensity={0.4} />
      </mesh>
      {/* subtle studio grid, fades into the fog */}
      <gridHelper args={[44, 88, '#1c2432', '#12161f']} position={[0, 0.002, -8]} material-transparent material-opacity={0.32} />
      {/* back wall, far enough to melt into haze */}
      <mesh position={[0, 6, -27]}>
        <planeGeometry args={[70, 16]} />
        <meshStandardMaterial color="#0B0D12" roughness={0.95} metalness={0} />
      </mesh>
      {/* the wall pool: the only background light, a soft halo for separation */}
      <mesh position={[0, 3.2, -26.8]}>
        <planeGeometry args={[26, 12]} />
        <meshBasicMaterial map={poolTex} color="#5d718f" transparent opacity={0.5} depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ Work: the desk */

const SHOTS = [spheraShot, freshCartShot, babyZoneShot, nutriPlanShot, lensStudioShot];
const DOMAINS = [
  'sphera-social-amber.vercel.app',
  'fresh-cart-zone.vercel.app',
  'baby-zone-store.vercel.app',
  'eslam2981.github.io/nutriplan-fitness',
  'lens-studio-alpha.vercel.app',
];

/** One long satin-graphite desk, five laptops. Each scroll beat closes the current laptop
 *  (lid 108°→0°, backlight off) and the robot's next laptop opens. Scrubbed both ways. */
function DeskGroup() {
  const group = useRef(null);
  const texs = useLoader(TextureLoader, SHOTS);
  const laps = useMemo(() => {
    texs.forEach((t) => {
      t.colorSpace = SRGBColorSpace;
      t.anisotropy = 4;
    });
    return texs.map((t, i) => buildLaptop(t, DOMAINS[i]));
  }, [texs]);
  const anim = useRef(laps.map(() => ({ lid: 0, glow: 0, open: 0 })));
  const frameNo = useRef(0);
  const lastBeat = useRef(-1);
  useEffect(() => () => laps.forEach((l) => l.dispose()), [laps]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 20);
    const g = group.current;
    if (!g) return;
    // gated on the BEAT, not the station: the desk must stay for the whole
    // work section — the Lens presentation happens at s≈1.93, past the old
    // s<1.7 gate, so the desk (and the Lens laptop) used to vanish mid-beat.
    // The desk hides once all laptops are presented (beat 5) and the camera
    // travels to the tree.
    g.visible = S.workBeat < 5.0;
    if (!g.visible) return;
    const beat = S.workBeat;
    const bi = Math.floor(beat);
    if (bi !== lastBeat.current) {
      lastBeat.current = bi;
      if (bi >= 0 && bi <= 4) emitBeat('work', Math.min(4, bi));
    }
    const mob = S.mobile;
    for (let i = 0; i < 5; i++) {
      const lap = laps[i];
      const a = anim.current[i];
      // open rises over the first 30% of the beat, falls over the first 35% of the next beat;
      // the last laptop stays open until the section ends
      const rise = sstep(beat - i, 0, 0.3);
      const fall = i < 4 ? 1 - sstep(beat - i - 1, 0.05, 0.35) : 1;
      const openT = rise * fall;
      a.open = damp(a.open, openT, 8, dt);
      a.lid = damp(a.lid, a.open * LAPTOP.LID_OPEN, 9, dt);
      a.glow = damp(a.glow, a.open, 5, dt);
      lap.lid.rotation.x = -a.lid;
      lap.root.position.set(DESK_X[i], 0.78, 0);
      lap.root.rotation.set(0, -0.12, 0);
      lap.glow.opacity = 0.05 + 0.14 * a.glow;
      lap.spill.opacity = 0.03 + 0.08 * a.glow;
      const showInterior = a.open > 0.03;
      for (let k = 0; k < lap.interior.length; k++) lap.interior[k].visible = showInterior;
      // mobile: only the active laptop and its neighbours exist in frame
      lap.root.visible = !mob || Math.abs(i - beat + 0.5) < 1.4;
      // backlight legends breathe gently while open (throttled: ~6 Hz, not every frame)
      frameNo.current += 1;
      if (showInterior && frameNo.current % 10 === 0) {
        const v = 0.28 + 0.06 * Math.sin(performance.now() * 0.002 + i);
        for (let k = 0; k < lap.keyPos.length; k++) lap.legends.setColorAt(k, _c1.copy(LIME).multiplyScalar(v));
        lap.legends.instanceColor.needsUpdate = true;
      }
      if (window.__LAPTOP_QA__) window.__LAPTOP_QA__[DOMAINS[i]] = a.lid;
    }
  });

  return (
    <group ref={group} position={[0, 0, -1.2]}>
      {/* desk: satin graphite, edge bevel catches the rim light */}
      <mesh position={[0, 0.73, 0]}>
        <boxGeometry args={[10.6, 0.1, 1.7]} />
        <meshStandardMaterial color="#23262d" roughness={0.38} metalness={0.6} envMapIntensity={0.5} />
      </mesh>
      <mesh position={[0, 0.36, 0]}>
        <boxGeometry args={[0.5, 0.72, 1.4]} />
        <meshStandardMaterial color="#1a1d22" roughness={0.45} metalness={0.5} />
      </mesh>
      {laps.map((lap, i) => (
        <primitive key={DOMAINS[i]} object={lap.root} />
      ))}
    </group>
  );
}

/* ------------------------------------------------------- Capabilities: the energy tree */

/** Flow texture for the strands: soft bands that scroll along the tube (UV offset). */
function stripeTexture() {
  const t = canvasTexture(256, 16, (g, w, h) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 32) {
      const grd = g.createLinearGradient(x, 0, x + 22, 0);
      grd.addColorStop(0, 'rgba(255,255,255,0)');
      grd.addColorStop(0.5, 'rgba(255,255,255,0.95)');
      grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd;
      g.fillRect(x, 0, 22, h);
    }
  });
  t.wrapS = 1000; // RepeatWrapping
  t.repeat.set(3, 1);
  return t;
}

function labelTexture(text, { lime = false, dot = null } = {}) {
  const w = 512;
  const h = 96;
  return canvasTexture(w, h, (g) => {
    g.clearRect(0, 0, w, h);
    g.font = '600 40px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    g.textBaseline = 'middle';
    let x = 18;
    if (dot) {
      g.fillStyle = dot;
      g.beginPath();
      g.arc(30, h / 2, 11, 0, Math.PI * 2);
      g.fill();
      x = 52;
    }
    g.fillStyle = lime ? '#CEFF00' : '#E8ECF3';
    g.shadowColor = lime ? 'rgba(206,255,0,0.55)' : 'rgba(0,0,0,0.6)';
    g.shadowBlur = lime ? 14 : 6;
    g.fillText(text, x, h / 2 + 1);
  });
}

/**
 * Organic branching layout (client rule, 03:08): NO box, NO grid, NO straight rows.
 * The chest core sits at the centre; four category hubs fan out at staggered angles and
 * radii; each hub's skills branch off at varied angles/radii like a constellation. A
 * deterministic relaxation pass guarantees generous spacing (no overlaps).
 */
function organicTreeLayout(graph) {
  let seed = 1234567;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const HUB_ANGLE = [2.32, 0.82, -2.32, -0.82]; // up-left, up-right, down-left, down-right
  const hubs = graph.hubs.map((h, i) => {
    const a = HUB_ANGLE[i] + (rnd() - 0.5) * 0.26;
    const r = 1.18 + (rnd() - 0.5) * 0.34;
    return { ...h, x: Math.cos(a) * r, y: Math.sin(a) * r * 0.92, z: (rnd() - 0.5) * 0.3, angle: a };
  });
  const skills = [];
  hubs.forEach((hub) => {
    const mine = graph.skills.filter((s) => s.ci === hub.ci);
    mine.forEach((s, k) => {
      const n = mine.length;
      const t = n === 1 ? 0.5 : k / (n - 1);
      const a = hub.angle + (t - 0.5) * 1.85 + (rnd() - 0.5) * 0.24;
      const r = 0.6 + (k % 2) * 0.2 + rnd() * 0.14;
      skills.push({ ...s, order: k, x: hub.x + Math.cos(a) * r, y: hub.y + Math.sin(a) * r * 0.85, z: hub.z + (rnd() - 0.5) * 0.36, out: [Math.cos(a), Math.sin(a)] });
    });
  });
  // relaxation: enforce a minimum 3D separation between every node
  const nodes = [...hubs, ...skills];
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dz = (b.z - a.z) * 0.6;
        const d = Math.hypot(dx, dy, dz) || 0.001;
        const min = 0.48;
        if (d < min) {
          const push = ((min - d) / 2 / d) * 0.9;
          a.x -= dx * push;
          a.y -= dy * push;
          b.x += dx * push;
          b.y += dy * push;
        }
      }
    }
  }
  return { hubs, skills };
}

function tubeBetween(a, b, radius, lift = 0.12) {
  const A = _v1.set(a[0], a[1], a[2]);
  const B = _v2.set(b[0], b[1], b[2]);
  const mid = _v3.copy(A).add(B).multiplyScalar(0.5);
  mid.z += lift;
  mid.x += (B.y - A.y) * 0.08;
  mid.y -= (B.x - A.x) * 0.08;
  const curve = new QuadraticBezierCurve3(A.clone(), mid.clone(), B.clone());
  return new TubeGeometry(curve, 10, radius, 4, false);
}

/** The hologram: chest core → 4 ringed category orbs → 19 glass skill bubbles. */
function TreeGroup() {
  const group = useRef(null);
  const graph = useMemo(() => getSkillGraph(), []);
  const layout = useMemo(() => organicTreeLayout(graph), [graph]);
  const flowTex = useMemo(() => stripeTexture(), []);
  const glowTex = useMemo(() => radialGlowTexture(), []);
  const labels = useMemo(() => {
    const m = {};
    layout.skills.forEach((s) => {
      m[s.id] = labelTexture(s.label, { dot: s.strong ? '#CEFF00' : '#8C929B' });
    });
    layout.hubs.forEach((h) => {
      m[h.id] = labelTexture(h.label, { lime: true });
    });
    return m;
  }, [layout]);
  const strandMat = useMemo(() => new MeshBasicMaterial({ map: flowTex, transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false, toneMapped: false, color: new Color('#CEFF00') }), [flowTex]);
  const strandHot = useMemo(() => new MeshBasicMaterial({ map: flowTex, transparent: true, opacity: 1, blending: AdditiveBlending, depthWrite: false, toneMapped: false, color: new Color('#eaff7a') }), [flowTex]);
  const glassDim = useMemo(() => new MeshPhysicalMaterial({ color: new Color('#0b1118'), metalness: 0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.08, transparent: true, opacity: 0.42, envMapIntensity: 1.8 }), []);
  const bubbleGeo = useMemo(() => new SphereGeometry(0.17, 24, 18), []);
  const innerGeo = useMemo(() => new SphereGeometry(0.125, 20, 14), []);
  const dotGeo = useMemo(() => new SphereGeometry(0.035, 12, 10), []);
  const innerMat = useMemo(() => new MeshBasicMaterial({ color: new Color('#0d1622'), transparent: true, opacity: 0.5, depthWrite: false }), []);
  const dotMat = useMemo(() => new MeshBasicMaterial({ color: new Color('#ffffff'), toneMapped: false }), []);
  const tubes = useMemo(() => {
    const trunk = layout.hubs.map((h) => {
      const geos = [];
      for (let k = -1; k <= 1; k++) {
        const a = [k * 0.035, k * 0.02, 0];
        const b = [h.x + k * 0.02, h.y, h.z];
        geos.push(tubeBetween(a, b, 0.013, 0.1 + 0.05 * k));
      }
      return mergeGeometries(geos);
    });
    const leaf = layout.hubs.map((h) => {
      const geos = layout.skills.filter((s) => s.ci === h.ci).map((s) => tubeBetween([h.x, h.y, h.z], [s.x, s.y, s.z], 0.007, 0.06));
      return mergeGeometries(geos);
    });
    return { trunk, leaf };
  }, [layout]);
  const scales = useRef(new Float32Array(layout.skills.length));
  const hubScales = useRef(new Float32Array(4));
  const tmpObj = useMemo(() => new Object3D(), []);
  const outerRef = useRef(null);
  const innerRef = useRef(null);
  const dotRef = useRef(null);
  const labelRefs = useRef([]);
  const hubRefs = useRef([]);
  const activeRef = useRef(null);
  const [active, setActive] = useState(null);

  useEffect(() => onSkill((id) => {
    activeRef.current = id;
    setActive(id);
  }), []);
  useEffect(() => () => {
    Object.values(labels).forEach((t) => t.dispose());
    tubes.trunk.forEach((g) => g.dispose());
    tubes.leaf.forEach((g) => g.dispose());
    flowTex.dispose();
  }, [labels, tubes, flowTex]);

  useEffect(() => {
    // per-instance dot colours (lime = Strong)
    const dots = dotRef.current;
    if (!dots) return;
    layout.skills.forEach((s, i) => dots.setColorAt(i, s.strong ? LIME : new Color('#8C929B')));
    dots.instanceColor.needsUpdate = true;
  }, [layout]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 20);
    const g = group.current;
    if (!g) return;
    const s = S.smooth;
    g.visible = s > 1.6 && s < 2.7;
    if (!g.visible) {
      const qa0 = window.__STUDIO_QA__;
      if (qa0) qa0.treeVisible = 0;
      return;
    }
    const capP = clamp01(S.capP);
    // energy flows along every strand (one scrolling texture offset, no allocation)
    flowTex.offset.x -= dt * 0.45;
    const mob = S.mobile;
    const activeCluster = Math.max(0, Math.min(3, Math.floor(capP * 4)));
    // per-branch reveal: cluster i grows during capP [i*0.22, i*0.22+0.35]
    layout.hubs.forEach((h, hi) => {
      const target = mob ? (hi === activeCluster ? 1 : 0) : sstep(capP, hi * 0.2, hi * 0.2 + 0.3);
      const cur = damp(hubScales.current[hi], target, 7, dt);
      hubScales.current[hi] = cur;
      const hr = hubRefs.current[hi];
      if (hr) {
        hr.visible = cur > 0.02;
        hr.scale.setScalar(Math.max(0.001, cur));
      }
    });
    layout.skills.forEach((sk, i) => {
      const hi = sk.ci;
      const order = sk.order;
      const target = mob
        ? (hi === activeCluster ? sstep(capP, hi * 0.22 + 0.03 + order * 0.035, hi * 0.22 + 0.1 + order * 0.035) : 0)
        : sstep(capP, hi * 0.2 + 0.04 + order * 0.035, hi * 0.2 + 0.12 + order * 0.035);
      const cur = damp(scales.current[i], target, 8, dt);
      scales.current[i] = cur;
      const sc = Math.max(0.001, cur);
      tmpObj.position.set(sk.x, sk.y, sk.z);
      tmpObj.scale.setScalar(sc);
      tmpObj.rotation.set(0, 0, 0);
      tmpObj.updateMatrix();
      outerRef.current?.setMatrixAt(i, tmpObj.matrix);
      innerRef.current?.setMatrixAt(i, tmpObj.matrix);
      dotRef.current?.setMatrixAt(i, tmpObj.matrix);
      const lbl = labelRefs.current[i];
      if (lbl) {
        lbl.visible = cur > 0.05;
        lbl.position.set(sk.x + sk.out[0] * 0.46, sk.y + sk.out[1] * 0.3, sk.z + 0.05);
        lbl.scale.set(0.62 * sc, 0.116 * sc, 1);
        lbl.material.opacity = 0.25 + 0.75 * cur;
      }
    });
    if (outerRef.current) outerRef.current.instanceMatrix.needsUpdate = true;
    if (innerRef.current) innerRef.current.instanceMatrix.needsUpdate = true;
    if (dotRef.current) dotRef.current.instanceMatrix.needsUpdate = true;
    strandMat.opacity = 0.25 + 0.65 * sstep(capP, 0, 0.25);
    strandHot.opacity = strandMat.opacity;
    const qa = window.__STUDIO_QA__;
    if (qa) {
      let vis = 0;
      for (let i = 0; i < layout.skills.length; i++) if (scales.current[i] > 0.5) vis++;
      qa.treeVisible = vis;
    }
  });

  // focused bubble brightens: lime-tinted glass (instanceColor) + lime label. Runs on change only.
  useEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;
    layout.skills.forEach((sk, i) => {
      const isA = sk.id === active;
      if (outer.instanceColor || isA) outer.setColorAt(i, isA ? _c1.setRGB(1.5, 2.0, 0.55) : _c2.setRGB(1, 1, 1));
      const lbl = labelRefs.current[i];
      if (lbl) lbl.material.color.set(isA ? '#CEFF00' : '#ffffff');
    });
    if (outer.instanceColor) outer.instanceColor.needsUpdate = true;
  }, [active, layout]);

  const activeSkill = active ? graph.byId[active] : null;
  const hotStrand = useMemo(() => {
    if (!activeSkill || activeSkill.kind !== 'skill') return null;
    const hub = layout.hubs[activeSkill.ci];
    return tubeBetween([hub.x, hub.y, hub.z], [activeSkill.x, activeSkill.y, activeSkill.z], 0.014, 0.06);
  }, [activeSkill, layout]);
  useEffect(() => () => hotStrand?.dispose(), [hotStrand]);

  return (
    <group ref={group} position={[-1.2, 1.45, -6.5]} scale={0.95}>
      {/* chest core: the one near-white point of light the whole tree grows from */}
      <mesh position={[0, 0, 0]}>
        <sphereGeometry args={[0.055, 20, 14]} />
        <meshBasicMaterial color="#ffffff" toneMapped={false} />
      </mesh>
      <sprite position={[0, 0, 0]} scale={[0.85, 0.85, 1]}>
        <spriteMaterial map={glowTex} color="#CEFF00" transparent opacity={0.85} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
      {/* trunk + leaf filaments, merged per cluster (2 draw calls per cluster) */}
      {layout.hubs.map((h, hi) => (
        <group key={h.id}>
          <mesh geometry={tubes.trunk[hi]} material={strandMat} />
          <mesh geometry={tubes.leaf[hi]} material={strandMat} />
        </group>
      ))}
      {hotStrand && <mesh geometry={hotStrand} material={strandHot} />}
      {/* category orbs: ringed hubs with the real category label near the hub */}
      {layout.hubs.map((h, hi) => (
        <group key={h.id} ref={(el) => { hubRefs.current[hi] = el; }} position={[h.x, h.y, h.z]}>
          <mesh>
            <sphereGeometry args={[0.085, 24, 16]} />
            <meshBasicMaterial color="#CEFF00" toneMapped={false} />
          </mesh>
          <mesh rotation={[Math.PI / 2.4, 0.4, 0]}>
            <torusGeometry args={[0.16, 0.009, 12, 64]} />
            <meshBasicMaterial color="#CEFF00" toneMapped={false} transparent opacity={0.9} />
          </mesh>
          <sprite position={[0, 0.32, 0]} scale={[0.72, 0.135, 1]}>
            <spriteMaterial map={labels[h.id]} transparent depthWrite={false} toneMapped={false} />
          </sprite>
        </group>
      ))}
      {/* 19 glass skill bubbles: instanced shells + depth cores + level dots (3 draw calls) */}
      <instancedMesh ref={outerRef} args={[bubbleGeo, glassDim, layout.skills.length]} frustumCulled={false} />
      <instancedMesh ref={innerRef} args={[innerGeo, innerMat, layout.skills.length]} frustumCulled={false} />
      <instancedMesh ref={dotRef} args={[dotGeo, dotMat, layout.skills.length]} frustumCulled={false} />
      {layout.skills.map((sk, i) => (
        <sprite key={sk.id} ref={(el) => { labelRefs.current[i] = el; }} scale={[0.62, 0.116, 1]}>
          <spriteMaterial map={labels[sk.id]} transparent depthWrite={false} toneMapped={false} />
        </sprite>
      ))}
      {/* faint pedestal disc: the robot's post for this section — graphite, not
          bright titanium, so it reads as a shadow pool on the floor, not a blob */}
      <mesh position={[0, -1.42, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.55, 0.58, 0.05, 48]} />
        <meshStandardMaterial color="#171c24" metalness={0.35} roughness={0.7} envMapIntensity={0.35} />
      </mesh>
    </group>
  );
}

/* -------------------------------------------------------- Principles: engraved plates */

function wrapText(g, text, x, y, maxW, lh, font) {
  g.font = font;
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, yy);
      line = w;
      yy += lh;
    } else line = test;
  }
  g.fillText(line, x, yy);
  return yy;
}

function plateTextures(p) {
  const base = canvasTexture(512, 640, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#a7adb6');
    grd.addColorStop(0.5, '#878d96');
    grd.addColorStop(1, '#6d727b');
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 3;
    g.strokeRect(14, 14, w - 28, h - 28);
    // engraved: dark cut + light lower edge
    g.textAlign = 'center';
    g.fillStyle = 'rgba(255,255,255,0.4)';
    g.font = '800 150px system-ui, sans-serif';
    g.fillText(p.number, w / 2, 218);
    g.fillStyle = '#26292e';
    g.fillText(p.number, w / 2, 214);
    wrapText(g, p.title, w / 2, 300, w - 90, 52, '700 44px system-ui, sans-serif');
    g.fillStyle = '#3a3e44';
    g.font = '400 27px system-ui, sans-serif';
    wrapText(g, p.tagline, w / 2, 520, w - 90, 36, '400 27px system-ui, sans-serif');
  });
  const glow = canvasTexture(512, 640, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.textAlign = 'center';
    g.fillStyle = '#CEFF00';
    g.shadowColor = '#CEFF00';
    g.shadowBlur = 26;
    g.font = '800 150px system-ui, sans-serif';
    g.fillText(p.number, w / 2, 214);
    g.shadowBlur = 16;
    wrapText(g, p.title, w / 2, 300, w - 90, 52, '700 44px system-ui, sans-serif');
  });
  return { base, glow };
}

/** Five chamfered satin-titanium plates. The robot's engraving beam traces the active
 *  plate's engraving (lime glow); finished plates cool to bare metal, step back ~4 cm
 *  and dim. Scroll up reverses it. After plate 05 all numerals relight for one beat. */
function PlatesGroup() {
  const group = useRef(null);
  const principles = portfolioData.principles;
  const texs = useMemo(() => principles.map(plateTextures), [principles]);
  const plateGeo = useMemo(() => new RoundedBoxGeometry(0.85, 1.15, 0.06, 4, 0.02), []);
  const plinthGeo = useMemo(() => new RoundedBoxGeometry(0.95, 0.5, 0.34, 2, 0.02), []);
  const titanium = useMemo(() => new MeshStandardMaterial({ color: new Color('#8C929B'), metalness: 0.72, roughness: 0.5, envMapIntensity: 0.8 }), []);
  const graphiteM = useMemo(() => new MeshStandardMaterial({ color: new Color('#30343B'), metalness: 0.6, roughness: 0.4, envMapIntensity: 0.6 }), []);
  const glowMats = useRef([]);
  const plateRefs = useRef([]);
  const beamRef = useRef(null);
  const beamTipRef = useRef(null);
  const lastPlate = useRef(-1);
  const glowTex = useMemo(() => radialGlowTexture(), []);
  useEffect(() => () => texs.forEach((t) => {
    t.base.dispose();
    t.glow.dispose();
  }), [texs]);

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 20);
    const g = group.current;
    if (!g) return;
    const s = S.smooth;
    g.visible = s > 2.3 && s < 3.7;
    if (!g.visible) return;
    const active = S.activePlate;
    if (active !== lastPlate.current) {
      lastPlate.current = active;
      emitBeat('principles', active);
    }
    const prinP = clamp01(S.prinP);
    const within = prinP * 5 - active; // 0..1 progress inside the active plate's beat
    for (let i = 0; i < 5; i++) {
      const plate = plateRefs.current[i];
      const gm = glowMats.current[i];
      if (!plate || !gm) continue;
      const isActive = i === active;
      const done = i < active;
      // engraving glow: rises while the beam traces, cools after; summary relights all
      const glowT = isActive ? sstep(within, 0.05, 0.45) * (1 - sstep(within, 0.8, 1)) : 0;
      const target = Math.max(glowT, S.summary * 0.85);
      gm.opacity = damp(gm.opacity ?? 0, target, 8, dt);
      // finished plates step back ~4 cm and dim (no glow, stepped back)
      const backT = done ? -0.04 : 0;
      plate.position.z = damp(plate.position.z, backT, 5, dt);
    }
    // engraving beam: a short lime segment that sweeps left→right across the
    // active plate's face as the engraving is traced. It lives ON the plate —
    // the robot is a screen-space overlay, so a beam from a fixed "hand" point
    // in world space would read as an orphan line whenever the robot is not
    // exactly there. The glow + the sweep still tell the engraving story.
    const beam = beamRef.current;
    const tip = beamTipRef.current;
    const beamOn = within > 0.05 && within < 0.85 && S.summary < 0.05;
    if (beam && tip) {
      beam.visible = beamOn;
      tip.visible = beamOn;
      if (beamOn) {
        const px = -2.1 + active * 1.05;
        const trace = (within - 0.05) / 0.8; // 0→1 across the tracing beat
        const cx = px - 0.39 + trace * 0.78; // sweep across the 0.78-wide face
        _v1.set(cx - 0.175, 1.15, 0.05);
        _v2.set(cx + 0.175, 1.15, 0.05);
        _v3.copy(_v1).add(_v2).multiplyScalar(0.5);
        beam.position.copy(_v3); // local midpoint
        const dist = _v1.distanceTo(_v2);
        _v2.z -= 11.5; // lookAt needs the target in world space (group sits at z=-11.5)
        beam.lookAt(_v2);
        beam.rotateX(Math.PI / 2);
        beam.scale.set(1, dist, 1);
        tip.position.set(cx + 0.175, 1.15, 0.05);
        tip.material.opacity = 0.6 + 0.4 * Math.sin(performance.now() * 0.02);
      }
    }
  });

  return (
    <group ref={group} position={[0, 0, -11.5]}>
      {principles.map((p, i) => (
        <group key={p.number} position={[-2.1 + i * 1.05, 0, 0]}>
          <mesh geometry={plinthGeo} material={graphiteM} position={[0, 0.25, 0]} />
          <group ref={(el) => { plateRefs.current[i] = el; }} position={[0, 1.075, 0]}>
            <mesh geometry={plateGeo} material={titanium} />
            <mesh position={[0, 0, 0.032]}>
              <planeGeometry args={[0.78, 1.08]} />
              <meshBasicMaterial map={texs[i].base} toneMapped={false} />
            </mesh>
            <mesh position={[0, 0, 0.036]}>
              <planeGeometry args={[0.78, 1.08]} />
              <meshBasicMaterial
                map={texs[i].glow}
                transparent
                opacity={0}
                blending={AdditiveBlending}
                depthWrite={false}
                toneMapped={false}
                ref={(m) => { if (m) glowMats.current[i] = m; }}
              />
            </mesh>
          </group>
        </group>
      ))}
      {/* engraving beam (thin lime cylinder) + contact glow */}
      <mesh ref={beamRef} visible={false}>
        <cylinderGeometry args={[0.008, 0.008, 1, 8, 1, true]} />
        <meshBasicMaterial color="#CEFF00" transparent opacity={0.9} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </mesh>
      <sprite ref={beamTipRef} visible={false} scale={[0.3, 0.3, 1]}>
        <spriteMaterial map={glowTex} color="#CEFF00" transparent opacity={0.8} blending={AdditiveBlending} depthWrite={false} toneMapped={false} />
      </sprite>
    </group>
  );
}

/* ------------------------------------------------------------ About: museum display */

function captionTexture() {
  // two lines: the full one-liner overflows a 1024px canvas at 44px and clips
  // on both sides. Canvas aspect 1024x160 matches the 1.26x0.2 plate (6.4:1).
  return canvasTexture(1024, 160, (g, w, h) => {
    g.fillStyle = '#10131A';
    g.fillRect(0, 0, w, h);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#CEFF00';
    g.font = '700 52px ui-monospace, monospace';
    g.fillText('ESLAM GAMIL EBRAHIM', w / 2, 52);
    g.fillStyle = '#9BA3B4';
    g.font = '500 38px ui-monospace, monospace';
    g.fillText('Frontend Engineer · Alexandria, EG', w / 2, 118);
  });
}

function PortraitGroup() {
  const group = useRef(null);
  const tex = useLoader(TextureLoader, portraitUrl);
  const capTex = useMemo(() => captionTexture(), []);
  const titanium = useMemo(() => new MeshStandardMaterial({ color: new Color('#8C929B'), metalness: 0.72, roughness: 0.42, envMapIntensity: 0.85 }), []);
  const graphiteM = useMemo(() => new MeshStandardMaterial({ color: new Color('#30343B'), metalness: 0.6, roughness: 0.4 }), []);
  const glass = useMemo(() => new MeshPhysicalMaterial({ color: new Color('#000000'), metalness: 0, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, opacity: 0.14, envMapIntensity: 1.4, depthWrite: false }), []);
  useEffect(() => {
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 4;
  }, [tex]);
  useEffect(() => () => capTex.dispose(), [capTex]);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    g.visible = S.smooth > 3.3 && S.smooth < 4.7;
  });

  return (
    <group ref={group} position={[-1.0, 0, -16.5]}>
      {/* machined base disc + tapered column + precision hinge */}
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.42, 0.46, 0.06, 48]} />
        <meshStandardMaterial color="#23262d" roughness={0.4} metalness={0.6} />
      </mesh>
      <mesh position={[0, 0.34, 0]}>
        <cylinderGeometry args={[0.09, 0.14, 0.56, 24]} />
        <meshStandardMaterial color="#30343B" roughness={0.35} metalness={0.7} />
      </mesh>
      <mesh position={[0, 0.66, 0]}>
        <sphereGeometry args={[0.09, 20, 14]} />
        <meshStandardMaterial color="#8C929B" roughness={0.3} metalness={0.8} />
      </mesh>
      {/* chamfered satin-titanium frame, hairline lime edge light, real photo, glass */}
      <group position={[0, 1.66, 0]}>
        <mesh material={titanium}>
          <boxGeometry args={[1.6, 2.0, 0.08]} />
        </mesh>
        <mesh position={[0, 0, 0.045]}>
          <planeGeometry args={[1.44, 1.84]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
        <mesh material={glass} position={[0, 0, 0.055]}>
          <planeGeometry args={[1.44, 1.84]} />
        </mesh>
        {/* lime edge light along the lower inner edge */}
        <mesh position={[0, -0.94, 0.05]}>
          <planeGeometry args={[1.44, 0.018]} />
          <meshBasicMaterial color="#CEFF00" toneMapped={false} />
        </mesh>
        {/* engraved caption plate on two standoffs */}
        <mesh material={graphiteM} position={[0, -1.16, 0.06]}>
          <boxGeometry args={[1.3, 0.24, 0.03]} />
        </mesh>
        <mesh position={[0, -1.16, 0.08]}>
          <planeGeometry args={[1.26, 0.2]} />
          <meshBasicMaterial map={capTex} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/* --------------------------------------------------------- Contact: the terminal */

function terminalTexture(state) {
  return canvasTexture(1024, 640, (g, w, h) => {
    g.fillStyle = '#0B0D11';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#15181e';
    g.fillRect(0, 0, w, 64);
    g.fillStyle = '#CEFF00';
    g.font = '700 26px ui-monospace, monospace';
    g.textBaseline = 'middle';
    g.fillText('CONTACT — INQUIRIES & OPPORTUNITIES', 28, 34);
    g.fillStyle = '#28c840';
    g.beginPath();
    g.arc(w - 40, 32, 7, 0, Math.PI * 2);
    g.fill();
    // form fields (real labels from the site's Contact section)
    const fields = ['Your Name / Organization', 'Your Email Address', 'Subject / Topic', 'Message Details'];
    g.textAlign = 'left';
    fields.forEach((f, i) => {
      const y = 118 + i * 82;
      g.fillStyle = '#9BA3B4';
      g.font = '500 24px ui-monospace, monospace';
      g.fillText(f, 28, y);
      g.strokeStyle = 'rgba(255,255,255,0.18)';
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(28, y + 22);
      g.lineTo(600, y + 22);
      g.stroke();
    });
    // SEND MESSAGE button
    g.fillStyle = '#CEFF00';
    g.beginPath();
    g.roundRect(28, 452, 572, 62, 12);
    g.fill();
    g.fillStyle = '#0A0C10';
    g.font = '700 26px ui-monospace, monospace';
    g.textAlign = 'center';
    g.fillText('SEND MESSAGE', 314, 484);
    // Direct Channel card (real strings)
    g.textAlign = 'left';
    g.strokeStyle = 'rgba(206,255,0,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(648, 96, 348, 240, 14);
    g.stroke();
    g.fillStyle = '#CEFF00';
    g.font = '700 24px ui-monospace, monospace';
    g.fillText('Direct Channel', 672, 132);
    g.fillStyle = '#E8ECF3';
    g.font = '500 23px ui-monospace, monospace';
    g.fillText('eslamgamil214@gmail.com', 672, 176);
    g.fillStyle = '#9BA3B4';
    g.fillText('Alexandria, Egypt', 672, 214);
    g.fillText('Available for Front-End', 672, 258);
    g.fillText('Roles & Internships', 672, 290);
    if (state === 'sent') {
      g.fillStyle = 'rgba(10,12,16,0.82)';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#CEFF00';
      g.font = '700 44px ui-monospace, monospace';
      g.textAlign = 'center';
      g.fillText('✓ Message sent!', w / 2, h / 2 - 20);
      g.fillStyle = '#E8ECF3';
      g.font = '500 26px ui-monospace, monospace';
      g.fillText("Thanks for reaching out. I'll get back to you soon.", w / 2, h / 2 + 30);
    } else if (state === 'error') {
      g.fillStyle = 'rgba(10,12,16,0.82)';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#ff6b6b';
      g.font = '700 40px ui-monospace, monospace';
      g.textAlign = 'center';
      g.fillText("The message couldn't be sent right now.", w / 2, h / 2);
    }
  });
}

function TerminalGroup() {
  const group = useRef(null);
  const [sent, setSent] = useState('idle');
  const texRef = useRef(null);
  const tex = useMemo(() => {
    const t = terminalTexture('idle');
    texRef.current = t;
    return t;
  }, []);
  // the terminal mirrors the real DOM form state (FormSubmit send / error)
  useEffect(() => {
    const onSent = () => setSent('sent');
    const onErr = () => setSent('error');
    window.addEventListener('studio:message-sent', onSent);
    window.addEventListener('studio:message-error', onErr);
    return () => {
      window.removeEventListener('studio:message-sent', onSent);
      window.removeEventListener('studio:message-error', onErr);
    };
  }, []);
  useEffect(() => {
    // redraw the same canvas texture in place (no new texture, no re-upload of geometry)
    const t = texRef.current;
    if (!t) return;
    const next = terminalTexture(sent);
    t.image = next.image;
    t.needsUpdate = true;
    next.dispose();
  }, [sent]);
  useEffect(() => () => tex.dispose(), [tex]);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    g.visible = S.smooth > 4.3;
  });

  return (
    <group ref={group} position={[0.8, 0, -21.5]}>
      {/* chamfered console with a titanium edge band */}
      <mesh position={[0, 0.425, 0]}>
        <boxGeometry args={[3.6, 0.85, 1.1]} />
        <meshStandardMaterial color="#23262d" roughness={0.38} metalness={0.6} envMapIntensity={0.5} />
      </mesh>
      <mesh position={[0, 0.86, 0]}>
        <boxGeometry args={[3.62, 0.03, 1.12]} />
        <meshStandardMaterial color="#8C929B" metalness={0.8} roughness={0.3} envMapIntensity={0.9} />
      </mesh>
      {/* terminal: machined titanium housing, graphite back, black-glass screen */}
      <group position={[0, 1.62, -0.1]} rotation={[-0.1, 0, 0]}>
        <mesh>
          <boxGeometry args={[2.42, 1.56, 0.09]} />
          <meshStandardMaterial color="#8C929B" metalness={0.75} roughness={0.35} envMapIntensity={0.8} />
        </mesh>
        <mesh position={[0, 0, 0.048]}>
          <planeGeometry args={[2.3, 1.44]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
        {/* screen light spilling onto the robot's post */}
        <pointLight position={[0, 0, 0.9]} intensity={1.4} distance={3.2} color="#cfe0ff" />
      </group>
      {/* tapered column + weighted base */}
      <mesh position={[0, 1.1, -0.1]}>
        <cylinderGeometry args={[0.09, 0.13, 0.5, 24]} />
        <meshStandardMaterial color="#30343B" roughness={0.35} metalness={0.7} />
      </mesh>
      <mesh position={[0, 0.89, -0.1]}>
        <cylinderGeometry args={[0.3, 0.34, 0.05, 32]} />
        <meshStandardMaterial color="#23262d" roughness={0.4} metalness={0.6} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------- sleep / wake */

/** After 8 s without scroll or pointer input the loop drops to `demand` (GPU idles);
 *  any scroll / pointer wakes it. Hidden tabs suspend entirely. */
function Sleeper() {
  const setFrameloop = useThree((s) => s.setFrameloop);
  const invalidate = useThree((s) => s.invalidate);
  const lastActive = useRef(0);
  const sleeping = useRef(false);
  useEffect(() => {
    lastActive.current = performance.now();
    const poke = () => {
      lastActive.current = performance.now();
      if (sleeping.current) {
        sleeping.current = false;
        setFrameloop('always');
      }
      invalidate();
    };
    const onVis = () => {
      if (document.hidden) setFrameloop('never');
      else {
        sleeping.current = false;
        setFrameloop('always');
        invalidate();
      }
    };
    const id = window.setInterval(() => {
      if (!sleeping.current && performance.now() - lastActive.current > 8000) {
        sleeping.current = true;
        setFrameloop('demand');
      }
    }, 1000);
    window.addEventListener('scroll', poke, { passive: true });
    window.addEventListener('pointermove', poke, { passive: true });
    window.addEventListener('pointerdown', poke, { passive: true });
    window.addEventListener('wheel', poke, { passive: true });
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('scroll', poke);
      window.removeEventListener('pointermove', poke);
      window.removeEventListener('pointerdown', poke);
      window.removeEventListener('wheel', poke);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [setFrameloop, invalidate]);
  return null;
}

/* PerfProbe — exposes the renderer's draw-call / triangle counts for QA
   (the §6 budget is ≤120 draw calls / ≤150k tris). Reads gl.info.render
   each frame and writes it into the QA object; no per-frame allocation. */
function PerfProbe() {
  const gl = useThree((s) => s.gl);
  useFrame(() => {
    const qa = window.__STUDIO_QA__;
    if (qa) {
      qa.drawCalls = gl.info.render.calls;
      qa.triangles = gl.info.render.triangles;
    }
  });
  return null;
}

/* ------------------------------------------------------------------ export */

export default function StudioCanvas() {
  useEffect(() => {
    window.__STUDIO_QA__ = { station: 0, rawStation: 0, workBeat: 0, activePlate: 0, treeVisible: 0, cam: [0, 0, 0], drawCalls: 0, triangles: 0 };
    window.__LAPTOP_QA__ = {};
    return () => {
      delete window.__STUDIO_QA__;
      delete window.__LAPTOP_QA__;
    };
  }, []);
  return (
    <div aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 0, pointerEvents: 'none' }}>
      <Canvas
        frameloop="always"
        dpr={[1, 1.5]}
        gl={{ alpha: false, antialias: true, powerPreference: 'high-performance' }}
        camera={{ fov: 40, position: [2.4, 1.35, 6.2], near: 0.1, far: 60 }}
        onCreated={({ gl }) => {
          gl.toneMapping = ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.0;
          gl.setClearColor(0x0a0c10, 1);
        }}
        style={{ position: 'absolute', inset: 0 }}
      >
        <StudioEnv />
        <ScrollSync />
        <CameraRig />
        <Sleeper />
        <PerfProbe />
        <Stage />
        <Suspense fallback={null}>
          <DeskGroup />
        </Suspense>
        <Suspense fallback={null}>
          <TreeGroup />
        </Suspense>
        <PlatesGroup />
        <Suspense fallback={null}>
          <PortraitGroup />
        </Suspense>
        <TerminalGroup />
      </Canvas>
    </div>
  );
}
