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
 * Work pilot (branch work-3d-pilot): the approved 02-work concept as a real
 * scene — frontal high camera, whole desk, robot facing the visitor at
 * presenter scale, five laptops with the real project screens, name card
 * on the right with the active project lit. Content below is untouched;
 * clicking a laptop or a name presents that project, the button opens the
 * existing case study. No description/features inside the scene.
 */

const SHOTS = [spheraShot, freshCartShot, babyZoneShot, nutriPlanShot, lensStudioShot];
const LIME = '#CEFF00';

// Soft radial sprite texture for glows/contact shadows — no hard edges.
let glowTex = null;
function radialTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.42)');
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

function Laptop({ shot, x, baseZ, rotY, active, onSelect }) {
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

  useFrame((_, dt) => {
    const g = group.current;
    if (!g) return;
    const k = 1 - Math.exp(-6 * dt);
    g.position.z += ((baseZ + (active ? 0.85 : 0)) - g.position.z) * k;
    g.position.y += ((active ? 0.05 : 0) - g.position.y) * k;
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
        <group scale={2.68} position={[0, 0, 0.18]}>
          <primitive object={model} />
        </group>
      )}
      {/* lime under-glow on the active laptop only */}
      {active && (
        <mesh position={[0, 0.02, 0.55]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[2.5, 1.9]} />
          <meshBasicMaterial
            map={radialTexture()} color={LIME} transparent opacity={0.16}
            blending={THREE.AdditiveBlending} depthWrite={false}
          />
        </mesh>
      )}
      {/* soft radial contact shadow — no hard rectangle */}
      <mesh position={[0, 0.012, 0.4]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.3, 1.7]} />
        <meshBasicMaterial
          map={radialTexture()} color="#000000" transparent opacity={0.62} depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function Robot({ reduced }) {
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
      const targetH = 3.62;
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
      group.current.position.y = 0.72 + Math.sin(t * 1.05) * 0.045;
      // presenter sway — alive, but always facing the visitor
      group.current.rotation.y = Math.sin(t * 0.32) * 0.055;
      group.current.rotation.z = Math.sin(t * 0.45 + 1) * 0.012;
    }
  });

  if (!root) return null;
  return (
    <group ref={group} position={[0, 0.72, -1.95]}>
      <primitive object={root} />
      {/* dark contact shadow under the hover — no lime pool */}
      <mesh position={[0, -0.7, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.4, 2.4]} />
        <meshBasicMaterial
          map={radialTexture()} color="#000000" transparent opacity={0.55} depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function Desk({ xs }) {
  const cyc = useMemo(() => {
    // Seamless cyclorama: a wide plane bent from floor up into the wall,
    // so there is no hard wall/floor line behind the robot. Vertex colours
    // give the studio gradient: near-black at the top, a soft pool of
    // light low behind the desk, darker again at the floor bend.
    const geo = new THREE.PlaneGeometry(30, 16, 24, 48);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const top = new THREE.Color('#05070a');
    const pool = new THREE.Color('#1a2233');
    const low = new THREE.Color('#07090d');
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i); // -8..8
      const t = (y + 8) / 16; // 0 bottom .. 1 top
      const bend = Math.max(0, 0.42 - t) / 0.42; // curve in lower part
      pos.setZ(i, bend * bend * 7.5);
      pos.setY(i, y + bend * bend * 1.6);
      // radial falloff so the light pool sits behind the robot/desk centre
      const radial = Math.exp(-((x / 7.5) ** 2 + ((t - 0.38) / 0.3) ** 2));
      tmp.copy(low).lerp(pool, radial).lerp(top, Math.max(0, t - 0.55) / 0.45);
      colors.set([tmp.r, tmp.g, tmp.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }, []);
  return (
    <group>
      {/* desk slab — polished satin, strong soft environment reflections */}
      <mesh position={[0, -0.16, 0.6]} receiveShadow>
        <boxGeometry args={[13.5, 0.32, 5.6]} />
        <meshStandardMaterial
          color="#171e2a" metalness={0.82} roughness={0.17} envMapIntensity={1.9}
        />
      </mesh>
      {/* screen-light streaks reflected on the polished desk */}
      {xs.map((x) => (
        <mesh key={x} position={[x, 0.006, 1.55]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.55, 2.1]} />
          <meshBasicMaterial
            map={radialTexture()} color="#9db8e8" transparent opacity={0.09}
            blending={THREE.AdditiveBlending} depthWrite={false}
          />
        </mesh>
      ))}
      {/* soft halo glow behind the robot — studio backlight, no lime pool */}
      <mesh position={[0, 2.2, -4.35]}>
        <planeGeometry args={[11, 8]} />
        <meshBasicMaterial
          map={radialTexture()} color="#33465f" transparent opacity={0.5}
          blending={THREE.AdditiveBlending} depthWrite={false}
        />
      </mesh>
      {/* thin lime inlay along the desk front edge — studio identity line */}
      <mesh position={[0, -0.045, 3.41]}>
        <boxGeometry args={[13.5, 0.018, 0.018]} />
        <meshBasicMaterial color={LIME} toneMapped={false} transparent opacity={0.12} />
      </mesh>
      {/* cyclorama backdrop */}
      <mesh geometry={cyc} position={[0, 3.4, -4.6]} receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.95} metalness={0} />
      </mesh>
      {/* floor fade */}
      <mesh position={[0, -0.33, 5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[34, 18]} />
        <meshStandardMaterial color="#07090c" roughness={0.85} metalness={0.1} />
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

const easeInOut = (t) => t * t * (3 - 2 * t);

/**
 * Cinematic camera (Soly: professional camera movement, scroll or not).
 * Scroll drives the camera along a smooth arc — entering wide and high
 * from one side, settling frontal and closer at the section's middle,
 * then gliding out to the other side as the section leaves; scrolling
 * back up reverses it exactly. On top of that, a slow living drift
 * (breathing dolly + gentle lateral slide) and a whisper of pointer
 * parallax keep the shot alive with no scroll at all. Everything is
 * damped per frame, so there is never shake or lag; reduced-motion
 * pins the camera to the settled frontal framing.
 */
function CameraRig({ scrollRef, reduced }) {
  const { camera, size } = useThree();
  const smooth = useRef({ p: 0.5, px: 0, py: 0, look: new THREE.Vector3(0, 1, -0.4) });

  useEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    // eslint-disable-next-line react-hooks/immutability
    camera.fov = aspect < 1 ? 50 : 38;
    camera.updateProjectionMatrix();
  }, [camera, size]);

  useFrame((state, dt) => {
    const aspect = size.width / Math.max(size.height, 1);
    const mobile = aspect < 1;
    const s = smooth.current;
    const target = reduced ? 0.5 : scrollRef.current;
    // frame-rate independent damping — buttery, never snappy
    s.p += (target - s.p) * (1 - Math.exp(-3.2 * dt));
    const p = easeInOut(THREE.MathUtils.clamp(s.p, 0, 1));
    const arc = Math.sin((p - 0.5) * Math.PI); // -1 enter .. 0 centre .. 1 leave
    const settle = 1 - Math.abs(p - 0.5) * 2; // 1 at centre

    const swing = mobile ? 1.1 : 2.6;
    const t = state.clock.elapsedTime;
    const drift = reduced ? 0 : 1;
    // idle living drift: slow breathing dolly + lateral slide, tiny angles
    const idleX = Math.sin(t * 0.14) * 0.34 * drift;
    const idleY = Math.sin(t * 0.1 + 1.3) * 0.1 * drift;
    const idleZ = Math.sin(t * 0.17 + 0.6) * 0.3 * drift;
    // pointer parallax, heavily damped
    s.px += ((reduced ? 0 : state.pointer.x) - s.px) * (1 - Math.exp(-2.4 * dt));
    s.py += ((reduced ? 0 : state.pointer.y) - s.py) * (1 - Math.exp(-2.4 * dt));

    camera.position.set(
      arc * swing + idleX + s.px * 0.45,
      (mobile ? 5.4 : 3.15) - settle * (mobile ? 0.5 : 0.55) + idleY + s.py * 0.22,
      (mobile ? 15.2 : 10.8) - settle * (mobile ? 0.9 : 1.55) + idleZ,
    );
    const lookTarget = new THREE.Vector3(
      -arc * (mobile ? 0.15 : 0.4) + s.px * 0.18,
      1.02 + s.py * 0.1,
      -0.4,
    );
    s.look.lerp(lookTarget, 1 - Math.exp(-3.2 * dt));
    camera.lookAt(s.look);
  });
  return null;
}

/** The whole set glides gently against the camera arc for parallax depth. */
function SceneRig({ scrollRef, reduced, children }) {
  const group = useRef();
  const smooth = useRef(0.5);
  useFrame((_, dt) => {
    const target = reduced ? 0.5 : scrollRef.current;
    smooth.current += (target - smooth.current) * (1 - Math.exp(-3.2 * dt));
    const p = easeInOut(THREE.MathUtils.clamp(smooth.current, 0, 1));
    if (group.current) {
      group.current.position.x = (0.5 - p) * 0.9; // drifts left as you scroll down
      group.current.rotation.y = (p - 0.5) * 0.045;
    }
  });
  return <group ref={group}>{children}</group>;
}

export default function WorkScene({ projects, active, onSelect, onOpenCaseStudy, caseStudyLabel }) {
  const wrap = useRef(null);
  const [visible, setVisible] = useState(false);
  const reduced = useMemo(
    () => typeof window !== 'undefined'
      && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    [],
  );

  useEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const io = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: '120px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Scroll progress through the section, 0 as it enters the viewport,
  // 1 as it leaves — drives the camera arc. Passive + rAF-throttled,
  // stored in a ref so scrolling never re-renders React.
  const scrollRef = useRef(0.5);
  useEffect(() => {
    const el = wrap.current;
    if (!el || reduced) return undefined;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      const start = vh * 0.92;
      const end = -rect.height * 0.25;
      scrollRef.current = THREE.MathUtils.clamp(
        (start - rect.top) / Math.max(start - end, 1), 0, 1,
      );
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

  const xs = [-3.95, -1.98, 0, 1.98, 3.95];
  const baseZs = [0.88, 0.24, -0.04, 0.24, 0.88]; // arc: ends closer, real depth
  const rots = [0.42, 0.18, 0, -0.18, -0.42];

  return (
    <div
      ref={wrap}
      className="relative mb-14 sm:mb-20 rounded-3xl overflow-hidden border border-line-strong bg-[#0A0C10] h-[470px] sm:h-[min(78vh,640px)] sm:min-h-[420px]"
    >
      <Canvas
        shadows
        dpr={[1, 1.6]}
        frameloop={visible ? 'always' : 'never'}
        gl={{ antialias: true, powerPreference: 'high-performance' }}
        camera={{ position: [0, 3.35, 10.6], fov: 37, near: 0.1, far: 60 }}
      >
        <color attach="background" args={['#0A0C10']} />
        <fog attach="fog" args={['#0A0C10', 17, 34]} />
        <CameraRig scrollRef={scrollRef} reduced={reduced} />
        <EnvLight />
        <ambientLight intensity={0.5} />
        <directionalLight
          position={[4, 8, 6]}
          intensity={2.7}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-radius={10}
          shadow-bias={-0.0002}
        />
        {/* cool fill from the left, warm-neutral key bounce from the front */}
        <pointLight position={[-6, 4, 4]} intensity={22} color="#bcd2ff" />
        <pointLight position={[0, 3.2, 3]} intensity={13} color="#ffffff" />
        {/* faint lime rim behind the robot — identity, not a pool */}
        <pointLight position={[0, 4.2, -3.4]} intensity={4} color="#CEFF00" />
        <Suspense fallback={null}>
          <SceneRig scrollRef={scrollRef} reduced={reduced}>
            <Desk xs={xs} />
            <Robot reduced={reduced} />
            {projects.map((p, i) => (
              <Laptop
                key={p.id}
                shot={SHOTS[i]}
                x={xs[i]}
              baseZ={baseZs[i]}
                rotY={rots[i]}
                active={active === i}
                onSelect={() => onSelect(i)}
              />
            ))}
          </SceneRig>
        </Suspense>
      </Canvas>

      {/* name card — small, right, active lit (Soly's layout rule) */}
      <div className="absolute bottom-4 end-4 sm:bottom-auto sm:top-8 sm:end-8 rounded-2xl border border-white/10 bg-black/55 backdrop-blur-md px-4 py-3 sm:px-5 sm:py-4">
        <ul className="space-y-1.5 sm:space-y-2.5 font-mono-code text-[11px] sm:text-sm">
          {projects.map((p, i) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onSelect(i)}
                className={`flex items-baseline gap-2.5 cursor-pointer transition-colors ${
                  active === i ? 'text-[#CEFF00]' : 'text-white/55 hover:text-white'
                }`}
                aria-pressed={active === i}
              >
                <span className={active === i ? 'text-[#CEFF00]' : 'text-white/35'}>
                  {String(i + 1).padStart(2, '0')}
                </span>
                <span dir="ltr">{p.displayName || p.name}</span>
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          onClick={() => onOpenCaseStudy(projects[active].id)}
          className="mt-3 sm:mt-4 w-full px-3 py-2 rounded-lg bg-[#CEFF00] text-black font-mono-code text-[11px] sm:text-xs font-bold cursor-pointer hover:brightness-110 transition"
        >
          {caseStudyLabel}
        </button>
      </div>
    </div>
  );
}
