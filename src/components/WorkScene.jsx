import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { loadRobot } from '../robot/useRobot';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { tuneMaterials } from '../robot/materials';
import spheraShot from '../assets/2-sphera.png';
import freshCartShot from '../assets/1-freshcart-new.png';
import babyZoneShot from '../assets/3-babyzone.png';
import nutriPlanShot from '../assets/4-nutriplan.png';
import lensStudioShot from '../assets/5-lensstudio.png';

/**
 * Work pilot (branch work-3d-pilot), rebuilt per Soly's scroll direction:
 * the scene is FULL-BLEED — no box, no frame, the desk extends past every
 * edge of the viewport so its end is never visible at any scroll phase or
 * camera angle. The section pins for a two-stage scroll sequence:
 *   stage 1 (enter)  — a cinematic camera move into the studio;
 *   stage 2 (laptops)— the laptops themselves slide forward on the desk
 *                      and present one by one as you scroll;
 *   exit             — after the last laptop the camera angle settles
 *                      back and up, and the scene releases to the cards.
 * Scrolling back up reverses the whole sequence exactly. Content below
 * is untouched; the name card (right, active lit) opens the existing
 * case study. No description/features inside the scene.
 */

const SHOTS = [spheraShot, freshCartShot, babyZoneShot, nutriPlanShot, lensStudioShot];
const LIME = '#CEFF00';

// Scroll-sequence phases over the pinned track (0..1).
const ENTER_END = 0.16; // camera flies in
const LAPTOP_END = 0.84; // five laptops present one by one
// 0.84..1 = exit: camera angle settles back/up, scene releases.
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const smooth = (t) => { const c = clamp01(t); return c * c * c * (c * (c * 6 - 15) + 10); };
const seg = (p, a, b) => smooth((p - a) / (b - a));
/** How presented laptop i is (0 resting in the arc, 1 slid forward). */
function presentAmount(p, i) {
  const seq = clamp01((p - ENTER_END) / (LAPTOP_END - ENTER_END)) * 5; // 0..5
  const local = seq - i; // this laptop's slot
  if (local <= 0) return 0;
  if (i === 4) return smooth(local / 0.4) * (1 - seg(p, LAPTOP_END + 0.04, 0.98));
  // rise, hold while it is the focus, slide back as the next one comes
  return smooth(local / 0.34) * (1 - smooth((local - 0.92) / 0.34));
}
function activeIndexAt(p) {
  const seq = clamp01((p - ENTER_END) / (LAPTOP_END - ENTER_END)) * 5;
  return Math.min(4, Math.max(0, Math.floor(seq + 0.1)));
}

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

function Laptop({ shot, index, x, baseZ, rotY, onSelect, progressRef }) {
  const group = useRef();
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

  const glow = useRef();
  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    // The laptop itself moves with the scroll: slides forward on the desk
    // toward the visitor and toward centre while it is being presented,
    // then slides back into the arc. It never leaves the desk surface.
    const a = presentAmount(progressRef.current, index);
    const k = 1 - Math.exp(-9 * dt);
    g.position.x += ((x * (1 - a * 0.42)) - g.position.x) * k;
    g.position.z += ((baseZ + a * 1.5) - g.position.z) * k;
    g.position.y += (0 - g.position.y) * k;
    g.rotation.y += ((rotY * (1 - a * 0.72)) - g.rotation.y) * k;
    if (glow.current) glow.current.material.opacity = a * 0.17;
  });

  return (
    <group
      ref={group}
      position={[x, 0, baseZ]}
      rotation={[0, rotY, 0]}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}
    >
      {model && (
        <group scale={3.08} position={[0, 0, 0.18]}>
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
      {/* soft radial contact shadow — no hard rectangle */}
      <mesh position={[0, 0.012, 0.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.7, 2.0]} />
        <meshBasicMaterial
          map={radialTexture()} color="#000000" transparent opacity={0.78} depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function Robot({ reduced, progressRef, xs }) {
  const [root, setRoot] = useState(null);
  const mixer = useRef(null);
  const group = useRef();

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
    if (group.current && !reduced) {
      const t = state.clock.elapsedTime;
      group.current.position.y = 0.5 + Math.sin(t * 1.05) * 0.045;
      // presenter sway — alive, but always facing the visitor
      group.current.rotation.y = Math.sin(t * 0.32) * 0.055;
      // presenter step: drifts opposite the laptop being presented
      const p = progressRef.current;
      const focusX = xs[activeIndexAt(p)] * presentAmount(p, activeIndexAt(p));
      group.current.position.x += ((-focusX * 0.16) - group.current.position.x) * (1 - Math.exp(-3 * dt));
      group.current.rotation.z = Math.sin(t * 0.45 + 1) * 0.012;
    }
  });

  if (!root) return null;
  return (
    <group ref={group} position={[0, 0.5, -2.1]}>
      <primitive object={root} />
      {/* dark contact shadow under the hover — no lime pool */}
      <mesh position={[0, -0.48, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.0, 3.0]} />
        <meshBasicMaterial
          map={radialTexture()} color="#000000" transparent opacity={0.55} depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function Desk({ xs }) {
  return (
    <group>
      {/* Endless desk: extends far past every viewport edge and fogs into
          the background, so no desk end, horizon line or scene edge is
          EVER visible at any scroll phase or camera angle (Soly's bug
          reports). Satin finish — soft reflections, no specular blob. */}
      <mesh position={[0, -0.16, 6]} receiveShadow>
        <boxGeometry args={[80, 0.32, 44]} />
        <meshStandardMaterial
          color="#1a2338" metalness={0.5} roughness={0.34} envMapIntensity={1.1}
        />
      </mesh>
      {/* broad soft light pool on the desk top — the table surface must
          read clearly so laptops/robot sit ON it, never float in air;
          it fades out long before any desk edge (none is ever visible) */}
      <mesh position={[0, 0.004, 1.1]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[16, 8]} />
        <meshBasicMaterial
          map={radialTexture()} color="#4a669c" transparent opacity={0.2}
          blending={THREE.AdditiveBlending} depthWrite={false}
        />
      </mesh>
      {/* screen-light streaks reflected on the desk */}
      {xs.map((x) => (
        <mesh key={x} position={[x, 0.006, 1.55]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.55, 2.1]} />
          <meshBasicMaterial
            map={radialTexture()} color="#9db8e8" transparent opacity={0.14}
            blending={THREE.AdditiveBlending} depthWrite={false}
          />
        </mesh>
      ))}
      {/* soft halo behind the robot — pure radial gradient, alpha reaches
          zero well inside the plane, so no rectangular edge can show */}
      <mesh position={[0, 2.4, -5.4]}>
        <planeGeometry args={[16, 16]} />
        <meshBasicMaterial
          map={radialTexture()} color="#2c3d55" transparent opacity={0.3}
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
 * Two-stage cinematic camera (Soly: professional movement that fits the
 * moment). Stage 1 — entering the pinned section, the camera sweeps in
 * from wide/high/side and settles frontal. Stage 2 — while the laptops
 * present one by one, the camera makes a slow tracking dolly that
 * follows the presented laptop with a gentle push-in. Exit — after the
 * last laptop, the angle settles back and up as the scene releases.
 * A whisper of living drift + pointer parallax keeps it alive with no
 * scroll; everything is damped per frame (no shake, no lag), and
 * reduced-motion pins the settled frontal framing.
 */
function CameraRig({ progressRef, reduced, xs }) {
  const { camera, size } = useThree();
  const smooth = useRef({ p: 0, px: 0, py: 0, look: new THREE.Vector3(0, 1, -0.4) });

  useEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    // eslint-disable-next-line react-hooks/immutability
    camera.fov = aspect < 1 ? 52 : 38;
    camera.updateProjectionMatrix();
  }, [camera, size]);

  useFrame((state, dt) => {
    const aspect = size.width / Math.max(size.height, 1);
    const mobile = aspect < 1;
    const s = smooth.current;
    const target = reduced ? 0.3 : progressRef.current;
    s.p += (target - s.p) * (1 - Math.exp(-8 * dt));
    const p = clamp01(s.p);

    const enter = seg(p, 0, ENTER_END); // 0 wide/side -> 1 settled
    const exit = seg(p, LAPTOP_END, 1); // 0 -> 1 pulled back/up
    const idx = activeIndexAt(p);
    const focusX = xs[idx] * presentAmount(p, idx);

    const t = state.clock.elapsedTime;
    const drift = reduced ? 0 : 1;
    const idleX = Math.sin(t * 0.13) * 0.22 * drift;
    const idleY = Math.sin(t * 0.1 + 1.3) * 0.07 * drift;
    const idleZ = Math.sin(t * 0.16 + 0.6) * 0.2 * drift;
    s.px += ((reduced ? 0 : state.pointer.x) - s.px) * (1 - Math.exp(-2.4 * dt));
    s.py += ((reduced ? 0 : state.pointer.y) - s.py) * (1 - Math.exp(-2.4 * dt));

    const baseZ = mobile ? 15.5 : 11.7;
    const baseY = mobile ? 5.6 : 3.95;
    camera.position.set(
      // enter from the side, track the presented laptop, exit to the
      // other side — one continuous professional move
      (1 - enter) * (mobile ? -2.2 : -4.4)
        + focusX * 0.22 * enter * (1 - exit)
        + exit * (mobile ? 1.6 : 3.2)
        + idleX + s.px * 0.4,
      baseY + (1 - enter) * 1.7 - enter * 0.35 + exit * 1.5 + idleY + s.py * 0.18,
      baseZ + (1 - enter) * 2.6 - enter * 0.9 + exit * 2.4 + idleZ,
    );
    const lookTarget = new THREE.Vector3(
      focusX * 0.3 * enter * (1 - exit) + s.px * 0.15,
      1.35 - exit * 0.25 + s.py * 0.08,
      -0.3 + presentAmount(p, idx) * 0.5,
    );
    s.look.lerp(lookTarget, 1 - Math.exp(-8 * dt));
    camera.lookAt(s.look);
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
      { rootMargin: '160px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Pinned-track progress: 0 when the stage pins, 1 when it releases.
  // Stored in a ref (scroll never re-renders); only the active name
  // changes state, once per laptop.
  const progressRef = useRef(reduced ? 0.3 : 0);
  const lastIdxRef = useRef(active);
  useEffect(() => {
    const el = track.current;
    if (!el || reduced) return undefined;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const travel = Math.max(rect.height - vh, 1);
      const p = clamp01(-rect.top / travel);
      progressRef.current = p;
      const idx = activeIndexAt(p);
      if (idx !== lastIdxRef.current) {
        lastIdxRef.current = idx;
        setActiveIdx(idx);
        onSelect(idx);
      }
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
  }, [reduced, onSelect]);

  const xs = [-4.3, -2.15, 0, 2.15, 4.3];
  const baseZs = [0.88, 0.24, -0.04, 0.24, 0.88]; // arc: ends closer, real depth
  const rots = [0.42, 0.18, 0, -0.18, -0.42];
  const pick = (i) => { lastIdxRef.current = i; setActiveIdx(i); onSelect(i); };

  return (
    <div
      ref={track}
      className="relative w-full"
      style={{ height: reduced ? '100svh' : undefined }}
    >
      <div className={reduced ? 'relative h-full w-full' : 'relative h-[340svh] sm:h-[380svh] w-full'}>
        <div
          ref={stage}
          className="sticky top-0 h-[100svh] w-full overflow-hidden bg-[#0A0C10]"
        >
          <Canvas
            shadows
            dpr={[1, 1.5]}
            frameloop={visible ? 'always' : 'never'}
            gl={{ antialias: true, powerPreference: 'high-performance' }}
            camera={{ position: [-3.6, 4.6, 12.4], fov: 38, near: 0.1, far: 80 }}
          >
            <color attach="background" args={['#0A0C10']} />
            <fog attach="fog" args={['#0A0C10', 13, 30]} />
            <CameraRig progressRef={progressRef} reduced={reduced} xs={xs} />
            <EnvLight />
            <ambientLight intensity={0.5} />
            <directionalLight
              position={[4, 8, 6]}
              intensity={2.7}
              castShadow
              shadow-mapSize={[1024, 1024]}
              shadow-radius={10}
              shadow-bias={-0.0002}
            />
            <pointLight position={[-6, 4, 4]} intensity={22} color="#bcd2ff" />
            <pointLight position={[0, 3.2, 3]} intensity={13} color="#ffffff" />
            <pointLight position={[0, 4.2, -3.4]} intensity={4} color="#CEFF00" />
            <Suspense fallback={null}>
              <Desk xs={xs} />
              <Robot reduced={reduced} progressRef={progressRef} xs={xs} />
              {projects.map((p, i) => (
                <Laptop
                  key={p.id}
                  index={i}
                  shot={SHOTS[i]}
                  x={xs[i]}
                  baseZ={baseZs[i]}
                  rotY={rots[i]}
                  onSelect={() => pick(i)}
                  progressRef={progressRef}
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
