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
import { ACESFilmicToneMapping, Group, type Object3D, PMREMGenerator, PerspectiveCamera, SRGBColorSpace, Vector3, type AmbientLight, type DirectionalLight } from 'three';
import { useRobot, DEFAULT_ROBOT_URL } from './useRobot';
import { RoamBrain, type Anchors } from './roam';
import { setFxScale, setFxTheme } from './fx';
import { makeStudioEnvScene, setRobotFinish, setThemeWave, type FinishName } from './materials';
import { canRender3D, usePrefersReducedMotion } from './env';
import { DprGovernor, initialQuality, type QualityProfile } from './quality';
import { isLiteViewport, posterBox, ROBOT_CROSSFADE } from './posterLayout';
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
  /** Fired once the live 3D robot is on screen. */
  onReady?: () => void;
  /** Fired when this device will use the static poster instead of 3D. */
  onStaticReady?: () => void;
  /** Render the static fallback image here (default true). Set false when
      an external placeholder already shows the same poster, so two copies
      never stack and crossfade into a visible colour step. */
  staticFallback?: boolean;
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

function Studio({ lights, lite }: { lights: number; lite: boolean }) {
  const { gl, scene } = useThree();
  const ambientRef = useRef<AmbientLight>(null);
  const keyRef = useRef<DirectionalLight>(null);
  // Studio brightness follows the site theme on the same wave clock:
  // light theme lifts ambient/key/env/exposure so the silver robot
  // stays clear against the bright cyclorama; dark restores exactly
  // the tuned values below.
  const applyThemeLight = (mix: number) => {
    const lerp = (dark: number, light: number) => dark + (light - dark) * mix;
    if (ambientRef.current) ambientRef.current.intensity = lerp(lite ? 0.26 : 0.12, lite ? 0.5 : 0.38);
    if (keyRef.current) keyRef.current.intensity = lerp(lite ? 1.95 : 1.5, lite ? 2.3 : 1.9);
    scene.environmentIntensity = lerp(lite ? 1.35 : 1, lite ? 1.5 : 1.15);
    gl.toneMappingExposure = lerp(lite ? 1.22 : 1.0, lite ? 1.28 : 1.06);
  };
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const env = pmrem.fromScene(makeStudioEnvScene(), 0.03).texture;
    scene.environment = env;
    // Lite (phones) drops clearcoat/anisotropy and two fill lights, which
    // made the silver read dark graphite; a stronger env + key + ambient
    // (and exposure below) restores the desktop brightness for free.
    const initialMix = document.documentElement.dataset.theme === 'light' ? 1 : 0;
    applyThemeLight(initialMix);
    setFxTheme(initialMix);
    let robotCentre: number | null = null;
    const onWave = (e: Event) => {
      const { from, to, progress, front, rising } = (e as CustomEvent).detail;
      setThemeWave(from, to, progress, front, rising);
      // Studio light follows the front across the robot's own slot, so
      // the robot never brightens or dims ahead of the curtain.
      if (progress < 0.05 || robotCentre === null) {
        const slot = document.querySelector('[data-robot-home]');
        const r = slot?.getBoundingClientRect();
        robotCentre = r && r.height > 0
          ? Math.max(0, Math.min(1, (r.top + r.height / 2) / (window.innerHeight || 1)))
          : 0.5;
      }
      const span = 0.18;
      const passed = rising
        ? Math.max(0, Math.min(1, (robotCentre + span - front) / (2 * span)))
        : Math.max(0, Math.min(1, (front - (robotCentre - span)) / (2 * span)));
      const fromV = from === 'light' ? 1 : 0;
      const toV = to === 'light' ? 1 : 0;
      const mix = fromV + (toV - fromV) * passed;
      applyThemeLight(mix);
      setFxTheme(mix);
    };
    window.addEventListener('portfolio-theme-wave', onWave);
    return () => {
      window.removeEventListener('portfolio-theme-wave', onWave);
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, lite]);
  // Lite tier keeps key + the two rims (the env map carries the rest);
  // every extra directional light is fragment cost on every robot pixel.
  return (
    <>
      <ambientLight ref={ambientRef} intensity={lite ? 0.26 : 0.12} />
      <directionalLight ref={keyRef} position={[-4, 5, 6]} intensity={lite ? 1.95 : 1.5} color="#fff4ea" />
      <directionalLight position={[4, 2.5, -4]} intensity={2.2} color="#d7ff4d" />
      <directionalLight position={[-4.5, 3, -4]} intensity={2.4} color="#b9cdff" />
      {lights > 3 && <directionalLight position={[4.5, 4, -5]} intensity={1.6} color="#c4d4ff" />}
      {lights > 3 && <directionalLight position={[3, -1, 4]} intensity={0.25} color="#dbe6ff" />}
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
  quality: QualityProfile;
  brainRef: MutableRefObject<RoamBrain | null>;
}

function OverlayRobot(p: InnerProps) {
  const { camera, invalidate, setDpr } = useThree();
  p.wakeRef.current = invalidate;
  const sizeRef = useRef(p.sizePx);
  sizeRef.current = p.sizePx;
  const vpRef = useRef(p.vp);
  vpRef.current = p.vp;
  const scene = useThree((s) => s.scene);
  setFxScale(p.quality.fxScale); // particle budget by tier (read when the fx are built)
  const { root, controller } = useRobot(p.modelUrl, {
    fxParent: scene, // world-space fx live in the scene (not inside the moving robot)
    mode: 'hero',
    reducedMotion: p.reduced,
    effects: p.effects,
    accent: p.accent,
    autoVariations: true,
    intro: false, // wake-up intro plays after the poster crossfade (see ready effect)
    physicalMaterials: p.quality.physicalMaterials,
  });
  const mover = useMemo(() => new Group(), []);
  const pivot = useMemo(() => new Group(), []);
  useMemo(() => {
    pivot.add(root);
    root.position.set(0, -PIVOT_Y, 0);
    mover.add(pivot);
  }, [mover, pivot, root]);

  const brain = useMemo(() => {
    const wpp = () => (2 * CAM_Z * Math.tan((FOV * Math.PI) / 360)) / vpRef.current.h;
    const env = {
      toWorld: (x: number, y: number, out: Vector3, lift = 0) => {
        const k = wpp();
        return out.set((x - vpRef.current.w / 2) * k, -(y - vpRef.current.h / 2) * k, lift);
      },
      size: () => sizeRef.current,
    };
    const b = new RoamBrain(env, { roam: p.roam, drag: p.drag, reducedMotion: p.reduced, accent: p.accent, home: p.home, contactHome: p.contactHome, textEffects: p.textEffects, lite: p.lite, rtl: document.documentElement.dir === 'rtl' }, Vector3);
    b.attach(controller);
    b.partGrab = !p.lite;
    p.brainRef.current = b;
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
      if (!p.drag || brain.currentZone !== 'hero') return;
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brain, controller]);
  // Signal ready only once the first live frame is actually painted (and
  // shaders compiled), so the poster crossfade never reveals a blank or
  // hitching canvas. Then wake the robot once the fade has finished.
  const readyFired = useRef(false);
  const gl = useThree((st) => st.gl);
  const fireReady = () => {
    if (readyFired.current) return;
    readyFired.current = true;
    gl.compile(scene, camera);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      p.onReady();
      window.setTimeout(() => controller.play('intro_boot', { fade: 0.15 }), 700);
    }));
  };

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
  const sleeping = useRef(false);
  const governor = useMemo(() => new DprGovernor(p.quality.dprSteps), [p.quality]);
  const hitSize = useRef({ w: 0, h: 0, display: '' });
  const floorEls = useRef<{ refl: HTMLElement | null; shadow: HTMLElement | null; x: number; k: number; o: number }>({ refl: null, shadow: null, x: -9999, k: -1, o: 0 });
  useFrame((_, dt) => {
    fireReady();
    // adaptive resolution: step DPR down/up by measured FPS (no React render)
    const nextDpr = governor.sample(dt);
    if (nextDpr !== null) setDpr(nextDpr);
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
    controller.update(dt, { pointer: out.pointer, scrollProgress: out.scrollProgress, drive: out.drive });
    // project part anchors for per-part grabbing (desktop only; phones
    // drag the whole robot, so the projection work is skipped there)
    if (!p.lite) {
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
    }
    const hit = p.hitRef.current;
    if (hit) {
      const b = brain.robotBox;
      // Dragging is gated to the hero: below it the hit box never intercepts input.
      const display = out.visible && p.drag && brain.currentZone === 'hero' ? 'block' : 'none';
      if (hitSize.current.display !== display) {
        hitSize.current.display = display;
        hit.style.display = display;
      }
      // transform only per frame; size writes (layout) only when it changes
      hit.style.transform = `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0)`;
      if (Math.abs(b.w - hitSize.current.w) > 0.5 || Math.abs(b.h - hitSize.current.h) > 0.5) {
        hitSize.current.w = b.w;
        hitSize.current.h = b.h;
        hit.style.width = `${b.w}px`;
        hit.style.height = `${b.h}px`;
      }
    }
    // Hero studio floor: reflection + contact shadow follow the robot by
    // compositor-only transform. Position, scale and opacity are damped
    // every frame and fade in/out smoothly — the hover glow never pops.
    {
      const f = floorEls.current;
      if (!f.refl?.isConnected || !f.shadow?.isConnected) {
        f.refl = document.querySelector<HTMLElement>('.hero-floor-reflection');
        f.shadow = document.querySelector<HTMLElement>('.hero-floor-shadow');
        if (f.x < -9000) f.x = out.x;
        if (f.k < 0) f.k = Math.min(1, Math.max(0, out.y / Math.max(1, h)));
      }
      const dampK = 1 - Math.exp(-Math.min(dt, 0.05) * 7);
      const fk = Math.min(1, Math.max(0, out.y / Math.max(1, h)));
      f.x += (out.x - f.x) * dampK;
      f.k += (fk - f.k) * dampK;
      const targetO = out.visible && window.scrollY < h * 1.2 ? 1 : 0;
      f.o += (targetO - f.o) * (1 - Math.exp(-Math.min(dt, 0.05) * 4.5));
      if (f.refl) {
        f.refl.style.transform = `translate3d(${f.x.toFixed(1)}px, 0, 0) translateX(-50%) scaleX(${(0.7 + f.k * 0.5).toFixed(3)})`;
        f.refl.style.opacity = ((0.35 + f.k * 0.65) * f.o).toFixed(3);
      }
      if (f.shadow) {
        f.shadow.style.transform = `translate3d(${f.x.toFixed(1)}px, 0, 0) translateX(-50%) scaleX(${(0.75 + f.k * 0.45).toFixed(3)})`;
        f.shadow.style.opacity = ((0.3 + f.k * 0.7) * f.o).toFixed(3);
      }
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
  setRobotFinish(props.finish ?? 'titanium'); // must run before the model clone is built
  const reduced = usePrefersReducedMotion();
  const vp = useViewport();
  const [can3D, setCan3D] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [sleep, setSleep] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [langFade, setLangFade] = useState<'idle' | 'out' | 'in'>('idle');
  const hitRef = useRef<HTMLDivElement | null>(null);
  const brainRef = useRef<RoamBrain | null>(null);
  useEffect(() => setCan3D(canRender3D()), []);
  // pause rendering entirely while the tab is hidden
  useEffect(() => {
    const on = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  // Language switch: the robot is part of the transition — it fades out
  // with the content, relocates to its side in the new direction while
  // invisible, and fades back in there. No jump, no restart.
  useEffect(() => {
    const onSwitch = (e: Event) => {
      const detail = (e as CustomEvent<{ phase: 'out' | 'in'; rtl: boolean }>).detail;
      if (!detail) return;
      if (detail.phase === 'out') {
        setLangFade('out');
      } else {
        brainRef.current?.relocateForLanguage(detail.rtl);
        setLangFade('in');
        window.setTimeout(() => setLangFade('idle'), 380);
      }
    };
    window.addEventListener('portfolio:language-switch', onSwitch);
    return () => window.removeEventListener('portfolio:language-switch', onSwitch);
  }, []);
  const quality = useMemo<QualityProfile>(() => {
    const q = initialQuality();
    return props.lite ? { ...q, tier: 'lite', dprSteps: [1.3, 1.15, 1], antialias: false, fxScale: 0.4, physicalMaterials: false, lights: 3 } : q;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const lite = quality.tier === 'lite';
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
  const style: CSSProperties = {
    position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: props.zIndex ?? 40,
    opacity: !active || langFade === 'out' ? 0 : 1,
    visibility: active ? 'visible' : 'hidden',
    transform: langFade === 'out' ? 'translateX(var(--lang-shift, -26px))' : 'none',
    transition: langFade === 'out'
      ? 'opacity 190ms ease-in, transform 190ms cubic-bezier(0.4, 0, 0.7, 0.4)'
      : 'opacity 360ms ease-out, transform 360ms cubic-bezier(0.16, 1, 0.3, 1)',
  };
  if (can3D === null) return null;
  if (!can3D || reduced) {
    // static fallback (weak devices, data saver, prefers-reduced-motion): the still image sits in the hero's
    // visible home slot and scrolls with the page (never floats over other sections).
    // When an external placeholder already shows that exact poster, render
    // nothing here — one poster only, never a stacked pair.
    if (props.staticFallback === false) return <StaticReadySignal onReady={props.onStaticReady} />;
    return <StaticRobotReady src={props.fallbackUrl ?? '/images/eslam-robot-fallback.png'} onReady={props.onStaticReady} />;
  }
  return (
    <div style={style} aria-hidden data-robot-overlay>
      <Canvas
        style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: ready ? 1 : 0, transition: ROBOT_CROSSFADE }}
        frameloop={props.manual || !active || hidden ? 'never' : sleep ? 'demand' : 'always'}
        dpr={quality.dprSteps[0]}
        gl={{ alpha: true, antialias: quality.antialias, stencil: false, powerPreference: 'high-performance', premultipliedAlpha: true }}
        camera={{ fov: FOV, position: [0, 0, CAM_Z], near: 0.1, far: 60 }}
        onCreated={({ gl }) => {
          gl.toneMapping = ACESFilmicToneMapping;
          gl.toneMappingExposure = lite ? 1.22 : 1.0;
          gl.outputColorSpace = SRGBColorSpace;
          gl.setClearColor(0x000000, 0);
        }}
      >
        <Studio lights={quality.lights} lite={lite} />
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
            quality={quality}
            brainRef={brainRef}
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
  const [box, setBox] = useState<ReturnType<typeof posterBox> | null>(null);
  useEffect(() => {
    const find = () => {
      const zone = document.querySelector('[data-robot-zone]');
      const slots = Array.from((zone ?? document).querySelectorAll<HTMLElement>('[data-robot-home]'));
      const el = slots.find((n) => n.getBoundingClientRect().width > 40 && n.getBoundingClientRect().height > 40) ?? null;
      setSlot(el);
      if (el) {
        const r = el.getBoundingClientRect();
        setBox(posterBox(r.width, r.height, window.innerHeight, isLiteViewport()));
      }
    };
    find();
    window.addEventListener('resize', find);
    return () => window.removeEventListener('resize', find);
  }, []);
  if (!slot || !box) return null;
  return createPortal(
    <img className="robot-poster" src={src} alt="" draggable={false} style={{ display: 'block', position: 'absolute', left: box.left, top: box.top, width: box.width, height: box.height, pointerEvents: 'none' }} />,
    slot,
  );
}

/** Reports the static decision without rendering a second poster. */
function StaticReadySignal({ onReady }: { onReady?: () => void }) {
  useEffect(() => { onReady?.(); }, [onReady]);
  return null;
}

/** Static fallback that also reports "live" — on weak devices it IS the final visual. */
function StaticRobotReady({ src, onReady }: { src: string; onReady?: () => void }) {
  useEffect(() => { onReady?.(); }, [onReady]);
  return <StaticRobot src={src} />;
}
