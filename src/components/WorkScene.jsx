import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { loadRobot } from '../robot/useRobot';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { tuneMaterials } from '../robot/materials';
import {
  ENTER_END, LAPTOP_END, clamp01, seg, presentAmount, activeIndexAt, progressForLaptop,
} from './workSequence';
import spheraShot from '../assets/2-sphera.png';
import freshCartShot from '../assets/1-freshcart-new.png';
import babyZoneShot from '../assets/3-babyzone.png';
import nutriPlanShot from '../assets/4-nutriplan.png';
import lensStudioShot from '../assets/5-lensstudio.png';

/**
 * Work pilot (branch work-3d-pilot).
 *
 * A real place, not an endless floor: a walnut desk as a piece of
 * furniture — thick top with a front edge, apron rails, metal legs
 * standing on a studio floor — with the robot presenting behind it
 * and the five project laptops sitting on its surface. The scene is
 * full-bleed (no box/frame confining it) and the camera sees the
 * whole desk; its side ends sit inside the frame, never cropped
 * badly, at every scroll phase.
 *
 * Scroll sequence (pinned, two stages, exactly reversible):
 *   stage 1 — entering, a cinematic camera move into the studio;
 *   stage 2 — the laptops themselves slide forward on the desk and
 *             present one by one, in order, each exactly once;
 *   exit    — after the last laptop returns, the camera angle
 *             settles back/up and the scene releases to the cards.
 *
 * One smoothed progress value drives camera, laptops, robot and the
 * name card together (see workSequence.js). Earlier builds damped
 * each of those separately, so they drifted out of sync — laptops
 * skipped, repeated, confused. Now every pose is a pure function of
 * the same value: deterministic down and back up, no lag, no crash.
 * Content below is untouched; no description/features in the scene.
 */

const SHOTS = [spheraShot, freshCartShot, babyZoneShot, nutriPlanShot, lensStudioShot];
const LIME = '#CEFF00';
const DESK_TOP = 0; // laptops and robot contact live on this surface
const FLOOR_Y = -2.56;

// Soft radial sprite texture for glows/contact shadows — no hard edges.
let glowTex = null;
function radialTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.32, 'rgba(255,255,255,0.38)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.1)');
  g.addColorStop(0.85, 'rgba(255,255,255,0)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

// Procedural walnut veneer for the desktop — grain streaks and a few
// soft knots, deterministic so it looks the same on every load.
let woodTex = null;
function walnutTexture() {
  if (woodTex) return woodTex;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext('2d');
  const base = ctx.createLinearGradient(0, 0, 0, 512);
  base.addColorStop(0, '#4a3320');
  base.addColorStop(0.5, '#3e2b1b');
  base.addColorStop(1, '#45301e');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 1024, 512);
  let seed = 7;
  const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 340; i += 1) {
    const y = rand() * 512;
    const dark = rand() > 0.42;
    ctx.strokeStyle = dark
      ? `rgba(24,14,7,${0.03 + rand() * 0.09})`
      : `rgba(146,104,64,${0.04 + rand() * 0.1})`;
    ctx.lineWidth = 0.6 + rand() * 2.4;
    ctx.beginPath();
    for (let x = 0; x <= 1024; x += 32) {
      const yy = y + Math.sin(x * 0.008 + i) * 3 + Math.sin(x * 0.03 + i * 2.7) * 1.2;
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  for (let i = 0; i < 7; i += 1) {
    const x = 90 + rand() * 844;
    const y = 50 + rand() * 412;
    for (let r = 16; r > 2; r -= 3.5) {
      ctx.strokeStyle = `rgba(26,15,8,${0.05 + (16 - r) * 0.012})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 2.1, r, 0.12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  woodTex = new THREE.CanvasTexture(c);
  woodTex.colorSpace = THREE.SRGBColorSpace;
  woodTex.anisotropy = 8;
  return woodTex;
}

// Blender-modeled laptop (rounded body, hinge, full keyboard, trackpad,
// thin bezel), merged by material and decimated for the web (~288KB,
// 6 meshes, ~3.5k tris). Shipped base64 like the robot because the repo
// upload path accepts UTF-8 text only. Loaded once, cloned per project.
let laptopPromise = null;
function loadLaptop() {
  if (!laptopPromise) {
    laptopPromise = fetch('/models/work-laptop.glb.b64')
      .then((r) => { if (!r.ok) throw new Error(`laptop ${r.status}`); return r.text(); })
      .then((b64) => {
        const bin = atob(b64.trim());
        const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
        return new GLTFLoader().parseAsync(bytes.buffer, '');
      });
    laptopPromise.catch(() => { laptopPromise = null; });
  }
  return laptopPromise;
}

/**
 * The single clock of the sequence. Raw scroll progress is damped
 * once, here, and every consumer reads the same smoothed value in
 * the same frame (this component mounts first inside the Canvas).
 * The name card lights from the same value, so card, camera and
 * laptops can never disagree about which laptop is presenting.
 */
function SequenceDriver({ progressRef, smoothRef, reduced, onActive }) {
  const state = useRef({ started: false, lastActive: -1 });
  useFrame((_, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const target = clamp01(progressRef.current);
    if (!state.current.started || reduced) {
      // First frame (e.g. refresh mid-section): start exactly where
      // the scroll is — never sweep through laptops to catch up.
      smoothRef.current = target;
      state.current.started = true;
    } else {
      const diff = target - smoothRef.current;
      smoothRef.current = Math.abs(diff) < 0.0004
        ? target
        : smoothRef.current + diff * (1 - Math.exp(-12 * dt));
    }
    const idx = activeIndexAt(smoothRef.current);
    if (idx !== state.current.lastActive) {
      state.current.lastActive = idx;
      onActive(idx);
    }
  });
  return null;
}

function Laptop({ shot, index, x, baseZ, rotY, onSelect, smoothRef }) {
  const group = useRef();
  const glow = useRef();
  const [model, setModel] = useState(null);
  const tex = useLoader(THREE.TextureLoader, shot);
  useEffect(() => {
    // three textures are mutable GPU resources, configured once after load
    // eslint-disable-next-line react-hooks/immutability
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 16;
    // Blender screen plane UVs face away from the camera; un-mirror them
    tex.flipY = false;
    tex.needsUpdate = true;
  }, [tex]);

  useEffect(() => {
    let alive = true;
    loadLaptop().then((gltf) => {
      if (!alive) return;
      const clone = gltf.scene.clone(true);
      clone.traverse((o) => {
        if (!o.isMesh) return;
        o.castShadow = true;
        o.receiveShadow = true;
        if (o.material?.name === 'ScreenTexture') {
          o.material = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
          o.castShadow = false;
        } else if (o.material) {
          o.material = o.material.clone();
          o.material.envMapIntensity = 1.4;
        }
      });
      setModel(clone);
    }).catch(() => {});
    return () => { alive = false; };
  }, [tex]);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    // Pose is a pure function of the shared progress: the laptop
    // slides forward on the desk toward the visitor and centre
    // while presented, then slides back into the arc. It never
    // leaves the desktop surface, and scrolling back up retraces
    // the exact same path.
    const a = presentAmount(smoothRef.current, index);
    g.position.set(x * (1 - a * 0.45), DESK_TOP, baseZ + a * 1.25);
    g.rotation.y = rotY * (1 - a * 0.75);
    if (glow.current) glow.current.material.opacity = a * 0.16;
  });

  return (
    <group
      ref={group}
      position={[x, DESK_TOP, baseZ]}
      rotation={[0, rotY, 0]}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}
    >
      {model && (
        <group scale={3.15} position={[0, 0, 0.18]}>
          <primitive object={model} />
        </group>
      )}
      {/* lime under-glow fades in as the laptop is presented */}
      <mesh ref={glow} position={[0, 0.02, 0.55]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.5, 1.9]} />
        <meshBasicMaterial
          map={radialTexture()} color={LIME} transparent opacity={0}
          blending={THREE.AdditiveBlending} depthWrite={false}
        />
      </mesh>
      {/* soft radial contact shadow on the desktop — no hard rectangle */}
      <mesh position={[0, 0.012, 0.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.7, 2.0]} />
        <meshBasicMaterial
          map={radialTexture()} color="#000000" transparent opacity={0.72} depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function Robot({ reduced, smoothRef, xs }) {
  const [root, setRoot] = useState(null);
  const mixer = useRef(null);
  const group = useRef();
  const shadow = useRef();

  useEffect(() => {
    let alive = true;
    loadRobot().then((gltf) => {
      if (!alive) return;
      const clone = gltf.scene.clone(true);
      tuneMaterials(clone, true);
      // The Work scene is always a dark studio: pin the robot to its dark
      // titanium recipe instead of following the page light/dark theme,
      // which washed it white against the dark backdrop.
      clone.traverse((o) => {
        if (!o.isMesh || !o.material) return;
        o.material = o.material.clone();
        o.material.onBeforeCompile = () => {};
        o.material.envMapIntensity = 1.25;
      });
      const box = new THREE.Box3().setFromObject(clone);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const targetH = 4.0;
      const s = targetH / Math.max(size.y, 0.001);
      clone.scale.setScalar(s);
      clone.position.set(-center.x * s, -box.min.y * s, -center.z * s);
      clone.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
      // 'rest' keeps the head facing the visitor with both eyes visible;
      // idle_float turns the head away mid-loop.
      const idle = gltf.animations.find((a) => a.name === 'rest')
        || gltf.animations.find((a) => a.name === 'idle');
      if (idle && !reduced) {
        mixer.current = new THREE.AnimationMixer(clone);
        mixer.current.clipAction(idle).play();
      }
      setRoot(clone);
    }).catch(() => {});
    return () => { alive = false; };
  }, [reduced]);

  useFrame((state, dt) => {
    mixer.current?.update(dt);
    if (!group.current) return;
    const t = state.clock.elapsedTime;
    const p = smoothRef.current;
    const idx = activeIndexAt(p);
    const focusX = xs[idx] * presentAmount(p, idx);
    // Presenter step: drifts opposite the laptop being presented,
    // from the same shared progress as everything else.
    group.current.position.x = -focusX * 0.14;
    group.current.position.y = reduced ? 0.55 : 0.55 + Math.sin(t * 1.05) * 0.045;
    group.current.rotation.y = reduced ? 0 : Math.sin(t * 0.32) * 0.055;
    group.current.rotation.z = reduced ? 0 : Math.sin(t * 0.45 + 1) * 0.012;
    if (shadow.current) shadow.current.position.x = group.current.position.x;
  });

  if (!root) return null;
  return (
    <>
      <group ref={group} position={[0, 0.55, -1.95]}>
        <primitive object={root} />
      </group>
      {/* dark contact shadow on the desktop under the hover — no lime pool */}
      <mesh ref={shadow} position={[0, DESK_TOP + 0.015, -1.95]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.0, 3.0]} />
        <meshBasicMaterial
          map={radialTexture()} color="#000000" transparent opacity={0.55} depthWrite={false}
        />
      </mesh>
    </>
  );
}

/**
 * The desk as a real piece of furniture in a real place: walnut top
 * with thickness and a front edge, apron rails, black metal legs
 * with feet and stretchers, standing on a studio floor that fogs
 * into the backdrop. Laptops and robot sit ON the desktop surface.
 */
function Desk({ xs }) {
  const topGeo = useMemo(() => new RoundedBoxGeometry(12.4, 0.3, 5.8, 3, 0.055), []);
  const legGeo = useMemo(() => new RoundedBoxGeometry(0.22, 2.26, 0.22, 2, 0.03), []);
  const wood = useMemo(() => walnutTexture(), []);
  const legXs = [-5.75, 5.75];
  const legZs = [2.45, -2.25];
  return (
    <group>
      {/* studio floor — the desk stands on it, horizon fogged away */}
      <mesh position={[0, FLOOR_Y, 4]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[90, 60]} />
        <meshStandardMaterial color="#0b0e15" metalness={0.1} roughness={0.92} envMapIntensity={0.35} />
      </mesh>
      {/* soft light pool on the floor under the desk */}
      <mesh position={[0, FLOOR_Y + 0.01, 0.6]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[19, 10]} />
        <meshBasicMaterial
          map={radialTexture()} color="#2e3c58" transparent opacity={0.22}
          blending={THREE.AdditiveBlending} depthWrite={false}
        />
      </mesh>

      {/* desktop slab: real thickness, front edge, side ends */}
      <mesh geometry={topGeo} position={[0, -0.15, 0.1]} castShadow receiveShadow>
        <meshStandardMaterial color="#17120d" metalness={0.05} roughness={0.5} envMapIntensity={0.6} />
      </mesh>
      {/* walnut veneer surface the laptops actually sit on */}
      <mesh position={[0, 0.002, 0.1]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[12.28, 5.68]} />
        <meshStandardMaterial
          map={wood} metalness={0.02} roughness={0.46} envMapIntensity={0.75}
        />
      </mesh>
      {/* warm sheen across the desktop so the surface reads clearly */}
      <mesh position={[0, 0.006, 0.7]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[13, 6]} />
        <meshBasicMaterial
          map={radialTexture()} color="#8a6a44" transparent opacity={0.13}
          blending={THREE.AdditiveBlending} depthWrite={false}
        />
      </mesh>
      {/* screen-light streaks reflected on the desktop */}
      {xs.map((x) => (
        <mesh key={x} position={[x, 0.008, 1.95]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.5, 2.0]} />
          <meshBasicMaterial
            map={radialTexture()} color="#aebfe0" transparent opacity={0.1}
            blending={THREE.AdditiveBlending} depthWrite={false}
          />
        </mesh>
      ))}

      {/* apron rails under the top */}
      <mesh position={[0, -0.5, 2.55]} castShadow>
        <boxGeometry args={[11.5, 0.4, 0.18]} />
        <meshStandardMaterial color="#1b1916" metalness={0.45} roughness={0.55} envMapIntensity={0.7} />
      </mesh>
      <mesh position={[0, -0.5, -2.35]} castShadow>
        <boxGeometry args={[11.5, 0.4, 0.18]} />
        <meshStandardMaterial color="#1b1916" metalness={0.45} roughness={0.55} envMapIntensity={0.7} />
      </mesh>
      {legXs.map((x) => (
        <mesh key={`apron-${x}`} position={[x, -0.5, 0.1]} castShadow>
          <boxGeometry args={[0.18, 0.4, 4.72]} />
          <meshStandardMaterial color="#1b1916" metalness={0.45} roughness={0.55} envMapIntensity={0.7} />
        </mesh>
      ))}

      {/* legs, feet, stretchers, back crossbar */}
      {legXs.map((x) => legZs.map((z) => (
        <group key={`leg-${x}-${z}`}>
          <mesh geometry={legGeo} position={[x, -1.43, z]} castShadow>
            <meshStandardMaterial color="#14161a" metalness={0.72} roughness={0.42} envMapIntensity={0.9} />
          </mesh>
          <mesh position={[x, FLOOR_Y + 0.035, z]} castShadow>
            <boxGeometry args={[0.36, 0.07, 0.36]} />
            <meshStandardMaterial color="#101216" metalness={0.6} roughness={0.5} envMapIntensity={0.7} />
          </mesh>
        </group>
      )))}
      {legXs.map((x) => (
        <mesh key={`stretcher-${x}`} position={[x, -2.08, 0.1]} castShadow>
          <boxGeometry args={[0.12, 0.14, 4.7]} />
          <meshStandardMaterial color="#14161a" metalness={0.72} roughness={0.42} envMapIntensity={0.9} />
        </mesh>
      ))}
      <mesh position={[0, -1.92, -2.25]} castShadow>
        <boxGeometry args={[11.5, 0.16, 0.12]} />
        <meshStandardMaterial color="#14161a" metalness={0.72} roughness={0.42} envMapIntensity={0.9} />
      </mesh>

      {/* soft halo behind the robot — pure radial gradient, alpha reaches
          zero well inside the plane, so no rectangular edge can show */}
      <mesh position={[0, 2.6, -5.4]}>
        <planeGeometry args={[16, 16]} />
        <meshBasicMaterial
          map={radialTexture()} color="#2c3d55" transparent opacity={0.28}
          blending={THREE.AdditiveBlending} depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function EnvLight() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    // eslint-disable-next-line react-hooks/immutability
    scene.environment = env;

    scene.environmentIntensity = 0.42;
    return () => { scene.environment = null; env.dispose(); pmrem.dispose(); };
  }, [gl, scene]);
  return null;
}

/**
 * Professional camera that fits the moment, driven by the same
 * shared progress as the laptops: a cinematic sweep in from
 * wide/high/side, a slow tracking dolly that follows the presented
 * laptop with a gentle push-in while it holds, then a settle
 * back/up as the scene releases. A whisper of living drift and
 * pointer parallax keeps it alive with no scroll; the whole desk
 * stays in frame at the settled framing.
 */
function CameraRig({ smoothRef, reduced, xs }) {
  const { camera, size } = useThree();
  const pointer = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    // eslint-disable-next-line react-hooks/immutability
    camera.fov = aspect < 1 ? 54 : 38;
    camera.updateProjectionMatrix();
  }, [camera, size]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const aspect = size.width / Math.max(size.height, 1);
    const mobile = aspect < 1;
    const p = clamp01(smoothRef.current);

    const enter = seg(p, 0, ENTER_END);
    const exit = seg(p, LAPTOP_END, 1);
    const idx = activeIndexAt(p);
    const present = presentAmount(p, idx);
    const focusX = xs[idx] * present;

    const t = state.clock.elapsedTime;
    const drift = reduced ? 0 : 1;
    const idleX = Math.sin(t * 0.13) * 0.14 * drift;
    const idleY = Math.sin(t * 0.1 + 1.3) * 0.05 * drift;
    const idleZ = Math.sin(t * 0.16 + 0.6) * 0.13 * drift;
    const pk = 1 - Math.exp(-2.6 * dt);
    pointer.current.x += ((reduced ? 0 : state.pointer.x) - pointer.current.x) * pk;
    pointer.current.y += ((reduced ? 0 : state.pointer.y) - pointer.current.y) * pk;

    const baseZ = mobile ? 16.8 : 13.4;
    const baseY = mobile ? 6.4 : 4.6;
    camera.position.set(
      (1 - enter) * (mobile ? -3.0 : -5.2)
        + focusX * 0.12 * enter * (1 - exit)
        + exit * (mobile ? 2.0 : 3.2)
        + idleX + pointer.current.x * 0.35,
      baseY + (1 - enter) * (mobile ? 2.4 : 1.9) + exit * (mobile ? 1.6 : 1.3)
        + idleY + pointer.current.y * 0.16,
      baseZ + (1 - enter) * (mobile ? 4.0 : 3.6) - present * 0.3 * enter * (1 - exit)
        + exit * (mobile ? 3.0 : 2.6) + idleZ,
    );
    camera.lookAt(
      focusX * 0.18 * enter * (1 - exit) + pointer.current.x * 0.14,
      (mobile ? 1.0 : 0.95) - exit * 0.2 + pointer.current.y * 0.07,
      -0.2 + present * 0.35,
    );
  });
  return null;
}

export default function WorkScene({ projects, active, onSelect, onOpenCaseStudy, caseStudyLabel }) {
  const track = useRef(null);
  const stage = useRef(null);
  const [visible, setVisible] = useState(false);
  const [activeIdx, setActiveIdx] = useState(active);
  const reduced = useMemo(
    () => typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  useEffect(() => {
    const el = stage.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: '400px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Raw scroll progress (ref only — scrolling never re-renders) and
  // the one smoothed value every consumer shares.
  const initialProgress = reduced ? progressForLaptop(2) : 0;
  const progressRef = useRef(initialProgress);
  const smoothRef = useRef(initialProgress);
  useEffect(() => {
    const el = track.current;
    if (!el || reduced) return undefined;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const travel = Math.max(rect.height - vh, 1);
      progressRef.current = clamp01(-rect.top / travel);
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reduced]);

  const handleActive = useCallback((i) => {
    setActiveIdx(i);
    onSelect(i);
  }, [onSelect]);

  const xs = [-4.3, -2.15, 0, 2.15, 4.3];
  const baseZs = [0.72, 0.16, -0.1, 0.16, 0.72]; // arc: ends closer, real depth
  const rots = [0.42, 0.18, 0, -0.18, -0.42];

  // Picking a name/laptop scrolls the sequence to that laptop's
  // presentation hold — the card and the scene always agree.
  const pick = (i) => {
    handleActive(i);
    if (reduced) {
      progressRef.current = progressForLaptop(i);
      return;
    }
    const el = track.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vh = window.innerHeight || 1;
    const travel = Math.max(rect.height - vh, 1);
    const top = window.scrollY + rect.top + progressForLaptop(i) * travel;
    window.scrollTo({ top, behavior: 'smooth' });
  };

  return (
    <div
      ref={track}
      className="relative w-full"
      style={{ height: reduced ? '100svh' : undefined }}
    >
      <div className={reduced ? 'relative h-full w-full' : 'relative h-[360svh] sm:h-[400svh] w-full'}>
        <div
          ref={stage}
          data-active-index={activeIdx}
          className="sticky top-0 h-[100svh] w-full overflow-hidden bg-[#0A0C10]"
        >
          <Canvas
            shadows
            dpr={[1, typeof window !== 'undefined' && window.innerWidth < 640 ? 1.25 : 1.5]}
            frameloop={visible ? 'always' : 'never'}
            gl={{ antialias: true, powerPreference: 'high-performance' }}
            camera={{ position: [-5.2, 6.25, 16.5], fov: 38, near: 0.1, far: 90 }}
          >
            <color attach="background" args={['#0A0C10']} />
            <fog attach="fog" args={['#0A0C10', 16, 38]} />
            <SequenceDriver
              progressRef={progressRef}
              smoothRef={smoothRef}
              reduced={reduced}
              onActive={handleActive}
            />
            <CameraRig smoothRef={smoothRef} reduced={reduced} xs={xs} />
            <EnvLight />
            <ambientLight intensity={0.5} />
            <directionalLight
              position={[5, 9, 7]}
              intensity={2.6}
              castShadow
              shadow-mapSize={[1024, 1024]}
              shadow-radius={10}
              shadow-bias={-0.0002}
              shadow-camera-left={-8.5}
              shadow-camera-right={8.5}
              shadow-camera-top={8}
              shadow-camera-bottom={-5}
              shadow-camera-near={1}
              shadow-camera-far={28}
            />
            <pointLight position={[-6, 4, 4]} intensity={22} color="#bcd2ff" />
            <pointLight position={[0, 3.2, 3]} intensity={13} color="#ffffff" />
            <pointLight position={[0, 4.2, -3.4]} intensity={4} color="#CEFF00" />
            <Suspense fallback={null}>
              <Desk xs={xs} />
              <Robot reduced={reduced} smoothRef={smoothRef} xs={xs} />
              {projects.map((p, i) => (
                <Laptop
                  key={p.id}
                  index={i}
                  shot={SHOTS[i]}
                  x={xs[i]}
                  baseZ={baseZs[i]}
                  rotY={rots[i]}
                  onSelect={() => pick(i)}
                  smoothRef={smoothRef}
                />
              ))}
            </Suspense>
          </Canvas>

          {/* name card — small, right, active lit (Soly's layout rule) */}
          <div className="absolute bottom-5 end-4 sm:bottom-auto sm:top-24 sm:end-8 rounded-2xl border border-white/10 bg-black/55 backdrop-blur-md px-4 py-3 sm:px-5 sm:py-4">
            <ul className="space-y-1.5 sm:space-y-2.5 font-mono-code text-[11px] sm:text-sm">
              {projects.map((p, i) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => pick(i)}
                    className={`flex items-baseline gap-2.5 cursor-pointer transition-colors ${
                      activeIdx === i ? 'text-[#CEFF00]' : 'text-white/55 hover:text-white'
                    }`}
                    aria-pressed={activeIdx === i}
                  >
                    <span className={activeIdx === i ? 'text-[#CEFF00]' : 'text-white/35'}>
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    <span dir="ltr">{p.displayName || p.name}</span>
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => onOpenCaseStudy(projects[activeIdx].id)}
              className="mt-3 sm:mt-4 w-full px-3 py-2 rounded-lg bg-[#CEFF00] text-black font-mono-code text-[11px] sm:text-xs font-bold cursor-pointer hover:brightness-110 transition"
            >
              {caseStudyLabel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
