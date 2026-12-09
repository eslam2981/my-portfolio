import { createPortal } from 'react-dom';
/**
 * <RobotOverlay /> — ONE full-viewport, transparent, click-through canvas. The robot lives on the whole page:
 * it roams, visits [data-robot-target] elements, animates their text ([data-robot-effect]), can be dragged,
 * thrown and rotated, and moves between [data-robot-zone] sections (hero → away → contact).
 *
 *   <RobotOverlay />                                  // that's it (+ data attributes on your elements)
 *   <RobotOverlay home={{ x: 0.78, y: 0.52 }} roam drag size={320} />
 */
import { Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ACESFilmicToneMapping, Euler, Group, type Object3D, PMREMGenerator, PerspectiveCamera, SRGBColorSpace, Vector3 } from 'three';
import { useRobot, DEFAULT_ROBOT_URL } from './useRobot';
import { RoamBrain, type Anchors } from './roam';
import { Laptop } from './laptop';
import { setFxScale } from './fx';
import { makeStudioEnvScene, setRobotFinish, type FinishName } from './materials';
import { canRender3D, usePrefersReducedMotion } from './env';
import type { RobotController } from './robotController';

export interface RobotOverlayProps {
  /** GLB url (default /models/eslam-robot.glb). */
  modelUrl?: string;
  /** Body finish: 'titanium' (default, satin titanium + graphite joints) or 'graphite'. */
  finish?: FinishName;
  /** Static image when WebGL is unavailable / too weak (default /images/eslam-robot-fallback.png). */
  fallbackUrl?: string;
  /** Home spot inside the hero zone, as fractions of its box (default right side of the hero). */
  home?: { x: number; y: number };
  /** Home spot inside the contact zone. */
  contactHome?: { x: number; y: number };
  /** Free roaming to targets (default true). */
  roam?: boolean;
  /** Drag / throw / rotate with mouse or touch (default true). */
  drag?: boolean;
  /** Robot height in px (default clamp(220, 36vh, 380)). */
  size?: number;
  /** Text effects on [data-robot-effect] elements (default true). */
  textEffects?: boolean;
  /** Soft light FX (trails, scan beam, hover emitter) (default true). */
  effects?: boolean;
  /** Keep the robot on stage (false pauses the render loop and hides it). */
  active?: boolean;
  /** Site accent colour. */
  accent?: string;
  /** z-index of the overlay (default 40). */
  zIndex?: number;
  /** Deterministic capture: advance frames yourself with advance() from @react-three/fiber. */
  manual?: boolean;
  /** Gets the brain + controller (scripting, tests, custom triggers). */
  apiRef?: MutableRefObject<RobotOverlayApi | null>;
  /** Force the light mode (tap-to-move, no bloom, lower DPR). Default: auto on touch / small screens. */
  lite?: boolean;
  /** Fired once the live 3D robot is on screen — or once the static fallback is mounted on weak devices. */
  onReady?: () => void;
}

export interface RobotOverlayApi {
  brain: RoamBrain;
  controller: RobotController;
  /** viewport px → screen box of the robot (for tests) */
  box: () => { x: number; y: number; w: number; h: number; visible: boolean };
}

const MODEL_H = 1.86; // model height in world units (emitter tip → antenna nodes)
const PIVOT_Y = 1.15; // body centre (pivot for flips / tilts)
const FOV = 22;
const CAM_Z = 10;

function useViewport() {
  const [vp, setVp] = useState(() => ({ w: typeof window === 'undefined' ? 1280 : window.innerWidth, h: typeof window === 'undefined' ? 720 : window.innerHeight }));
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return vp;
}

function Studio() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const env = pmrem.fromScene(makeStudioEnvScene(), 0.03).texture;
    scene.environment = env;
    scene.environmentIntensity = 1;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return (
    <>
      <ambientLight intensity={0.12} />
      <directionalLight position={[-4, 5, 6]} intensity={1.5} color="#fff4ea" />
      <directionalLight position={[4, 2.5, -4]} intensity={2.2} color="#d7ff4d" />
      <directionalLight position={[-4.5, 3, -4]} intensity={2.4} color="#b9cdff" />
      <directionalLight position={[4.5, 4, -5]} intensity={1.6} color="#c4d4ff" />{/* soft cool rim from behind so the silhouette reads on #0A0C10 */}
      <directionalLight position={[3, -1, 4]} intensity={0.25} color="#dbe6ff" />
    </>
  );
}

interface InnerProps extends Required<Pick<RobotOverlayProps, 'modelUrl' | 'roam' | 'drag' | 'textEffects' | 'effects' | 'accent'>> {
  reduced: boolean;
  sizePx: number;
  vp: { w: number; h: number };
  home: { x: number; y: number };
  contactHome: { x: number; y: number };
  hitRef: MutableRefObject<HTMLDivElement | null>;
  apiRef?: MutableRefObject<RobotOverlayApi | null>;
  onSleep: (sleep: boolean) => void;
  wakeRef: MutableRefObject<(() => void) | null>;
  onReady: () => void;
  lite: boolean;
}

function OverlayRobot(p: InnerProps) {
  const { camera, invalidate } = useThree();
  p.wakeRef.current = invalidate;
  const sizeRef = useRef(p.sizePx);
  sizeRef.current = p.sizePx;
  const vpRef = useRef(p.vp);
  vpRef.current = p.vp;
  const scene = useThree((s) => s.scene);
  setFxScale(p.lite ? 0.5 : 1); // fewer particles on phones (read when the fx are built)
  const { root, controller } = useRobot(p.modelUrl, {
    fxParent: scene, // world-space fx live in the scene (not inside the moving robot)
    mode: 'hero',
    reducedMotion: p.reduced,
    effects: p.effects,
    accent: p.accent,
    autoVariations: true,
    intro: true,
  });
  const mover = useMemo(() => new Group(), []);
  const pivot = useMemo(() => new Group(), []);
  useMemo(() => {
    pivot.add(root);
    root.position.set(0, -PIVOT_Y, 0);
    mover.add(pivot);
  }, [mover, pivot, root]);

  const laptop = useMemo(() => new Laptop(p.accent), [p.accent]);
  useMemo(() => {
    laptop.group.visible = false;
    scene.add(laptop.group);
  }, [laptop, scene]);
  useEffect(() => () => laptop.dispose(), [laptop]);
  const brain = useMemo(() => {
    const wpp = () => (2 * CAM_Z * Math.tan((FOV * Math.PI) / 360)) / vpRef.current.h;
    const env = {
      toWorld: (x: number, y: number, out: Vector3, lift = 0) => {
        const k = wpp();
        return out.set((x - vpRef.current.w / 2) * k, -(y - vpRef.current.h / 2) * k, lift);
      },
      size: () => sizeRef.current,
      laptopPoint: (kind: 'key' | 'grip', side: 'L' | 'R', phase: number, out: Vector3) => {
        if (!laptop.group.visible) return null;
        return kind === 'key' ? laptop.keyPoints(side, phase, out) : laptop.gripPoint(side, out);
      },
    };
    const b = new RoamBrain(env, { roam: p.roam, drag: p.drag, reducedMotion: p.reduced, accent: p.accent, home: p.home, contactHome: p.contactHome, textEffects: p.textEffects, lite: p.lite }, Vector3);
    b.attach(controller);
    b.partGrab = !p.lite;
    return b;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller]);
  useEffect(() => () => brain.dispose(), [brain]);

  // pointer + drag / rotate / twist on the hit box
  useEffect(() => {
    const hit = p.hitRef.current;
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'touch') brain.setPointer({ x: e.clientX, y: e.clientY });
      brain.moveHeld(e.clientX, e.clientY);
    };
    const leave = () => brain.setPointer(null);
    window.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    if (!hit) return;
    const touches = new Map<number, { x: number; y: number }>();
    let twistA: number | null = null;
    let downAt = 0, downX = 0, downY = 0, moved = false;
    const down = (e: PointerEvent) => {
      if (!p.drag) return;
      e.preventDefault();
      hit.setPointerCapture(e.pointerId);
      if (e.pointerType === 'touch') touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        const [a, b2] = [...touches.values()];
        twistA = Math.atan2(b2.y - a.y, b2.x - a.x);
        brain.release();
        return;
      }
      downAt = performance.now();
      downX = e.clientX;
      downY = e.clientY;
      moved = false;
      const rotate = e.button === 2 || e.shiftKey || e.altKey;
      brain.grab(e.clientX, e.clientY, rotate);
      hit.style.cursor = rotate ? 'ew-resize' : 'grabbing';
    };
    const move = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) moved = true;
      if (e.pointerType === 'touch' && touches.has(e.pointerId)) {
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touches.size === 2 && twistA !== null) {
          const [a, b2] = [...touches.values()];
          const ang = Math.atan2(b2.y - a.y, b2.x - a.x);
          let d = ang - twistA;
          if (d > Math.PI) d -= Math.PI * 2;
          if (d < -Math.PI) d += Math.PI * 2;
          brain.twist(-d);
          twistA = ang;
        }
      }
    };
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      if (touches.size < 2) twistA = null;
      brain.release();
      hit.style.cursor = 'grab';
      if (!moved && performance.now() - downAt < 300) {
        brain.click(e.clientX, e.clientY);
        if (e.pointerType === 'touch' || p.lite) brain.hover(); // tap = wave / react
      }
    };
    const dbl = () => brain.goHome();
    const ctx = (e: Event) => e.preventDefault();
    const over = () => brain.hover();
    hit.addEventListener('pointerdown', down);
    hit.addEventListener('pointermove', move);
    hit.addEventListener('pointerup', up);
    hit.addEventListener('pointercancel', up);
    hit.addEventListener('dblclick', dbl);
    hit.addEventListener('contextmenu', ctx);
    hit.addEventListener('pointerenter', over);
    // touch: the eye follows the LAST touch point (sticky). Only touches that START on the robot are captured,
    // everything else scrolls the page normally (the hit box is the only element with touch-action:none).
    const tap = (e: PointerEvent) => {
      if (e.pointerType === 'touch') brain.setPointer({ x: e.clientX, y: e.clientY });
    };
    window.addEventListener('pointerdown', tap, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('pointerleave', leave);
      window.removeEventListener('pointerdown', tap);
      hit.removeEventListener('pointerdown', down);
      hit.removeEventListener('pointermove', move);
      hit.removeEventListener('pointerup', up);
      hit.removeEventListener('pointercancel', up);
      hit.removeEventListener('dblclick', dbl);
      hit.removeEventListener('contextmenu', ctx);
      hit.removeEventListener('pointerenter', over);
    };
  }, [brain, p.hitRef, p.drag, p.lite]);

  useEffect(() => {
    if (p.apiRef) p.apiRef.current = { brain, controller, box: () => brain.robotBox };
    // QA hook (only with ?robot-debug=1): scripted control for screenshots / frame sequences
    if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('robot-debug')) {
      (window as unknown as { __robot: unknown }).__robot = { brain, controller, box: () => brain.robotBox };
    }
    p.onReady();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brain, controller]);

  const tmp = useMemo(() => new Vector3(), []);
  // part anchors (projected to viewport px each frame, no allocations)
  const anchorNodes = useMemo(() => {
    const g = (n: string) => root.getObjectByName(n) ?? null;
    return { head: g('HeadPivot'), antL: g('AntennaNodeL'), antR: g('AntennaNodeR'), handL: g('PalmL') ?? g('HandL'), handR: g('PalmR') ?? g('HandR'), armL: g('ElbowL') ?? g('ForearmL'), armR: g('ElbowR') ?? g('ForearmR') } as Record<keyof Anchors, Object3D | null>;
  }, [root]);
  const anchors = useMemo(() => {
    const a: Anchors = {};
    for (const k of Object.keys(anchorNodes) as (keyof Anchors)[]) a[k] = { x: 0, y: 0 };
    return a;
  }, [anchorNodes]);
  const eul = useMemo(() => new Euler(0, 0, 0, 'YXZ'), []);
  const sleeping = useRef(false);
  const lastKeys = useRef(0); // keystrokes already handed to the laptop (caret + key dip)
  useFrame((_, dt) => {
    const { w, h } = vpRef.current;
    const cam = camera as PerspectiveCamera;
    if (cam.aspect !== w / h) {
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
    }
    const out = brain.update(dt, w, h);
    const k = (2 * CAM_Z * Math.tan((FOV * Math.PI) / 360)) / h;
    const s = (sizeRef.current * k) / MODEL_H;
    mover.visible = out.visible && out.alpha > 0.01;
    mover.position.copy(brain ? tmp.set((out.x - w / 2) * k, -(out.y - h / 2) * k, 0) : tmp);
    pivot.scale.setScalar(s * (0.85 + 0.15 * out.alpha));
    pivot.rotation.set(out.rotX, out.rotY, out.rotZ, 'YXZ');
    // laptop prop (world space, in front of the robot plane)
    const L = out.laptop;
    laptop.group.visible = L.visible && out.visible;
    if (laptop.group.visible) {
      laptop.group.position.set((L.x - w / 2) * k, -(L.y - h / 2) * k, L.z * s);
      laptop.group.rotation.copy(eul.set(L.pitch, L.yaw, L.roll, 'YXZ'));
      // typing zoom: the laptop leans in ~25% while the robot types, so the real code on its
      // screen is genuinely readable instead of a distant blur (hands follow via keyPoints)
      laptop.group.scale.setScalar(s * 1.4 * (1 + 0.25 * L.typing));
      laptop.lightScale = s * 1.4 * (1 + 0.25 * L.typing);
      laptop.setLid(L.lid);
      laptop.setGlow(L.glow);
      laptop.update(dt, L.typing);
      // keystroke sync: each tap the brain fires advances the caret by one real character
      // and dips the keycap under the striking finger — code appears exactly as typed
      if (L.keys !== lastKeys.current) {
        const n = L.keys - lastKeys.current;
        lastKeys.current = L.keys;
        if (n > 0) {
          laptop.typeChars(n);
          laptop.press(L.keySide ?? 'L');
        }
      }
      laptop.group.updateMatrixWorld(true);
    }
    controller.update(dt, { pointer: out.pointer, scrollProgress: out.scrollProgress, drive: out.drive });
    // project part anchors for per-part grabbing
    for (const kk of Object.keys(anchorNodes) as (keyof Anchors)[]) {
      const n = anchorNodes[kk];
      const a = anchors[kk]!;
      if (!n) continue;
      n.getWorldPosition(tmp).project(cam);
      a.x = (tmp.x * 0.5 + 0.5) * w;
      a.y = (-tmp.y * 0.5 + 0.5) * h;
    }
    // the robot's own left is the viewer's right: report anchors by SCREEN side so the brain's L/R match the IK sides
    brain.setAnchors(anchors);
    const hit = p.hitRef.current;
    if (hit) {
      const b = brain.robotBox;
      hit.style.display = out.visible && p.drag ? 'block' : 'none';
      hit.style.transform = `translate3d(${b.x}px, ${b.y}px, 0)`;
      hit.style.width = `${b.w}px`;
      hit.style.height = `${b.h}px`;
    }
    const sleep = !out.busy;
    if (sleep !== sleeping.current) {
      sleeping.current = sleep;
      p.onSleep(sleep);
    }
  });

  return <primitive object={mover} />;
}

export default function RobotOverlay(props: RobotOverlayProps) {
  setRobotFinish(props.finish ?? 'titanium'); // must run before the model clone / laptop are built
  const reduced = usePrefersReducedMotion();
  const vp = useViewport();
  const [can3D, setCan3D] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [sleep, setSleep] = useState(false);
  const hitRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => setCan3D(canRender3D()), []);
  const lite = props.lite ?? (typeof window !== 'undefined' && (matchMedia('(pointer: coarse)').matches || window.innerWidth < 760));
  // phones: ~65% of the desktop size
  const size = props.size ?? Math.round(Math.min(460, Math.max(300, vp.h * 0.48)) * (lite ? 0.58 : 1)); // phones: the robot (≈1.35×size tall incl. antennas + emitter) fills a ~320px home slot
  // phones: home = bottom-right corner of the hero (clear of the headline at rest)
  const home = props.home ?? { x: lite ? 0.8 : 0.78, y: lite ? 0.8 : 0.52 };

  // wake up on scroll / resize when asleep (the brain decides when the robot is needed again)
  const wakeRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!sleep || props.manual) return;
    const on = () => wakeRef.current?.();
    window.addEventListener('scroll', on, { passive: true });
    const id = window.setInterval(on, 700);
    return () => {
      window.removeEventListener('scroll', on);
      window.clearInterval(id);
    };
  }, [sleep, props.manual]);

  const active = props.active !== false;
  const style: CSSProperties = { position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: props.zIndex ?? 40, opacity: active ? 1 : 0, visibility: active ? 'visible' : 'hidden', transition: 'opacity 600ms ease' };
  if (can3D === null) return null;
  if (!can3D || reduced) {
    // static fallback (weak devices, data saver, prefers-reduced-motion): the still image sits in the hero's
    // visible home slot and scrolls with the page (never floats over other sections)
    return <StaticRobotReady src={props.fallbackUrl ?? '/images/eslam-robot-fallback.png'} onReady={props.onReady} />;
  }
  return (
    <div style={style} aria-hidden data-robot-overlay>
      <Canvas
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: ready ? 1 : 0, transition: 'opacity 500ms ease' }}
        frameloop={props.manual || !active ? 'never' : sleep ? 'demand' : 'always'}
        dpr={lite ? [1, 1.5] : [1, 1.6]}
        gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', premultipliedAlpha: true }}
        camera={{ fov: FOV, position: [0, 0, CAM_Z], near: 0.1, far: 60 }}
        onCreated={({ gl }) => {
          gl.toneMapping = ACESFilmicToneMapping;
          gl.toneMappingExposure = 1.0;
          gl.outputColorSpace = SRGBColorSpace;
          gl.setClearColor(0x000000, 0);
        }}
      >
        <Studio />
        <Suspense fallback={null}>
          <OverlayRobot
            modelUrl={props.modelUrl ?? DEFAULT_ROBOT_URL}
            roam={props.roam ?? true}
            drag={(props.drag ?? true) && !reduced}
            textEffects={props.textEffects ?? true}
            effects={props.effects ?? true}
            accent={props.accent ?? '#CEFF00'}
            reduced={reduced}
            sizePx={size}
            vp={vp}
            home={home}
            contactHome={props.contactHome ?? { x: 0.82, y: 0.55 }}
            hitRef={hitRef}
            apiRef={props.apiRef}
            onSleep={setSleep}
            wakeRef={wakeRef}
            onReady={() => { setReady(true); props.onReady?.(); }}
            lite={lite}
          />
        </Suspense>
      </Canvas>
      <div ref={hitRef} style={{ position: 'absolute', left: 0, top: 0, display: 'none', pointerEvents: 'auto', cursor: 'grab', touchAction: 'none', borderRadius: '40%' }} />
    </div>
  );
}

/** Still image placed inside the first laid-out [data-robot-home] slot of the first robot zone. */
function StaticRobot({ src }: { src: string }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const find = () => {
      const zone = document.querySelector('[data-robot-zone]');
      const slots = Array.from((zone ?? document).querySelectorAll<HTMLElement>('[data-robot-home]'));
      setSlot(slots.find((el) => el.getBoundingClientRect().width > 40 && el.getBoundingClientRect().height > 40) ?? null);
    };
    find();
    window.addEventListener('resize', find);
    return () => window.removeEventListener('resize', find);
  }, []);
  if (!slot) return null;
  return createPortal(
    <img src={src} alt="" draggable={false} style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none' }} />,
    slot,
  );
}

/** Static fallback that also reports "live" — on weak devices it IS the final visual. */
function StaticRobotReady({ src, onReady }: { src: string; onReady?: () => void }) {
  useEffect(() => { onReady?.(); }, [onReady]);
  return <StaticRobot src={src} />;
}
