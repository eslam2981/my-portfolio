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

function Laptop({ shot, x, rotY, active, onSelect }) {
  const group = useRef();
  const [model, setModel] = useState(null);
  const tex = useLoader(THREE.TextureLoader, shot);
  useEffect(() => {
    // three textures are mutable GPU resources, configured once after load
    // eslint-disable-next-line react-hooks/immutability
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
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
          o.material.envMapIntensity = 1.15;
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
    g.position.z += ((active ? 1.0 : 0.38) - g.position.z) * k;
    g.position.y += ((active ? 0.05 : 0) - g.position.y) * k;
  });

  return (
    <group
      ref={group}
      position={[x, 0, 0]}
      rotation={[0, rotY, 0]}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
      onPointerOver={(e) => { e.stopPropagation(); document.body.style.cursor = 'pointer'; }}
      onPointerOut={() => { document.body.style.cursor = ''; }}
    >
      {model && (
        <group scale={2.88} position={[0, 0, 0.18]}>
          <primitive object={model} />
        </group>
      )}
      {/* lime edge light on the active laptop only */}
      {active && (
        <mesh position={[0, 1.24, -0.52]} rotation={[-0.21, 0, 0]}>
          <boxGeometry args={[1.78, 0.025, 0.05]} />
          <meshBasicMaterial color={LIME} toneMapped={false} />
        </mesh>
      )}
      {/* soft contact shadow */}
      <mesh position={[0, 0.012, 0.35]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.1, 1.6]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.42} depthWrite={false} />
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
      const box = new THREE.Box3().setFromObject(clone);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const targetH = 3.35;
      const s = targetH / Math.max(size.y, 0.001);
      clone.scale.setScalar(s);
      clone.position.set(-center.x * s, -box.min.y * s, -center.z * s);
      clone.traverse((o) => { if (o.isMesh) { o.castShadow = true; } });
      const idle = gltf.animations.find((a) => a.name === 'idle_float')
        || gltf.animations.find((a) => a.name === 'rest');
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
      group.current.position.y = 0.55 + Math.sin(state.clock.elapsedTime * 1.1) * 0.05;
    }
  });

  if (!root) return null;
  return (
    <group ref={group} position={[0, 0.55, -1.55]}>
      <primitive object={root} />
      {/* dark contact shadow under the hover — no lime pool */}
      <mesh position={[0, -0.53, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[1.05, 40]} />
        <meshBasicMaterial color="#000000" transparent opacity={0.5} depthWrite={false} />
      </mesh>
    </group>
  );
}

function Desk() {
  const cyc = useMemo(() => {
    // Seamless cyclorama: a wide plane bent from floor up into the wall,
    // so there is no hard wall/floor line behind the robot.
    const geo = new THREE.PlaneGeometry(30, 16, 1, 48);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i); // -8..8
      const t = (y + 8) / 16; // 0 bottom .. 1 top
      const bend = Math.max(0, 0.42 - t) / 0.42; // curve in lower part
      pos.setZ(i, bend * bend * 7.5);
      pos.setY(i, y + bend * bend * 1.6);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);
  return (
    <group>
      {/* desk slab — satin surface with soft environment reflections */}
      <mesh position={[0, -0.16, 0.6]} receiveShadow>
        <boxGeometry args={[13.5, 0.32, 5.6]} />
        <meshStandardMaterial
          color="#141922" metalness={0.72} roughness={0.24} envMapIntensity={1.25}
        />
      </mesh>
      {/* thin lime inlay along the desk front edge — studio identity line */}
      <mesh position={[0, -0.045, 3.41]}>
        <boxGeometry args={[13.5, 0.018, 0.018]} />
        <meshBasicMaterial color={LIME} toneMapped={false} transparent opacity={0.28} />
      </mesh>
      {/* cyclorama backdrop */}
      <mesh geometry={cyc} position={[0, 3.4, -4.6]} receiveShadow>
        <meshStandardMaterial color="#080a0e" roughness={0.92} metalness={0} />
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
     
    scene.environmentIntensity = 0.3;
    return () => { scene.environment = null; env.dispose(); pmrem.dispose(); };
  }, [gl, scene]);
  return null;
}

function CameraRig() {
  const { camera, size } = useThree();
  useEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    // Frontal, pulled back, from above — whole desk + robot + laptops.
     
    camera.position.set(0, aspect < 1 ? 5.4 : 2.7, aspect < 1 ? 14.5 : 8.7);
    // eslint-disable-next-line react-hooks/immutability
    camera.fov = aspect < 1 ? 50 : 38;
    camera.lookAt(0, 1.0, -0.4);
    camera.updateProjectionMatrix();
  }, [camera, size]);
  return null;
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

  const xs = [-4.25, -2.13, 0, 2.13, 4.25];
  const rots = [0.3, 0.15, 0, -0.15, -0.3];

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
        <fog attach="fog" args={['#0A0C10', 14, 30]} />
        <CameraRig />
        <EnvLight />
        <ambientLight intensity={0.85} />
        <directionalLight
          position={[4, 8, 6]}
          intensity={3.0}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-radius={6}
          shadow-bias={-0.0002}
        />
        <pointLight position={[-6, 4, 4]} intensity={26} color="#bcd2ff" />
        <pointLight position={[0, 3.2, 2.5]} intensity={16} color="#ffffff" />
        <Suspense fallback={null}>
          <Desk />
          <Robot reduced={reduced} />
          {projects.map((p, i) => (
            <Laptop
              key={p.id}
              shot={SHOTS[i]}
              x={xs[i]}
              rotY={rots[i]}
              active={active === i}
              onSelect={() => onSelect(i)}
            />
          ))}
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
