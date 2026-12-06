import { lazy, Suspense, useCallback, useRef, useState, type CSSProperties, type MutableRefObject, type RefObject } from 'react';
import { useCan3D, useInView, usePrefersReducedMotion, useWindowPointer } from './env';
import type { RobotController, RobotFrameInput, RobotMode } from './robotController';
import { DEFAULT_ROBOT_URL } from './useRobot';

const RobotStage = lazy(() => import('./RobotStage'));

export const DEFAULT_FALLBACK_URL = '/images/eslam-robot-fallback.png';

export interface RobotShellProps {
  mode: RobotMode;
  className?: string;
  style?: CSSProperties;
  /** GLB location (put the file in /public/models). */
  modelUrl?: string;
  /** Static image used on devices without (fast) WebGL, and while loading. */
  fallbackUrl?: string;
  /** Hero: the section whose scroll drives the exit. Defaults to the closest <section>. */
  sectionRef?: RefObject<HTMLElement | null>;
  /** Mirror the robot horizontally (contact: point right instead of left). */
  mirror?: boolean;
  controllerRef?: MutableRefObject<RobotController | null>;
  /** Random idle variations + showcase moves on/off (default on). */
  autoVariations?: boolean;
  /** Hero: boot-up entrance on first load (default true). */
  intro?: boolean;
  /** Light trails / shockwaves / scan fan (default true). */
  effects?: boolean;
  /** Drive frames manually with `advance()` (testing / video capture only). */
  manualFrameloop?: boolean;
  /** Accessible description; the canvas itself is decorative. */
  label?: string;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, t: number) => {
  const x = clamp01((t - a) / (b - a));
  return x * x * (3 - 2 * x);
};

const floatKeyframes = `@keyframes eslamRobotFloat{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}`;

export default function RobotShell({
  mode,
  className,
  style,
  modelUrl = DEFAULT_ROBOT_URL,
  fallbackUrl = DEFAULT_FALLBACK_URL,
  sectionRef,
  mirror,
  controllerRef,
  autoVariations,
  intro,
  effects,
  manualFrameloop,
  label = 'Animated robot assistant',
}: RobotShellProps) {
  const can3D = useCan3D();
  const reduced = usePrefersReducedMotion();
  const pointer = useWindowPointer();
  const [wrapRef, near] = useInView<HTMLDivElement>(0, '200px');
  const [started, setStarted] = useState(false);
  const [ready, setReady] = useState(false);
  const sectionCache = useRef<HTMLElement | null>(null);

  // Contact: start the entrance when ~35% of the robot box is visible.
  const contactRef = useRef<IntersectionObserver | null>(null);
  const setWrap = useCallback(
    (el: HTMLDivElement | null) => {
      wrapRef.current = el;
      contactRef.current?.disconnect();
      if (el && mode === 'contact') {
        contactRef.current = new IntersectionObserver(
          ([e]) => {
            if (e.intersectionRatio >= 0.35) {
              setStarted(true);
              contactRef.current?.disconnect();
            }
          },
          { threshold: [0, 0.35, 0.6] },
        );
        contactRef.current.observe(el);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode],
  );

  const getInput = useCallback((): RobotFrameInput => {
    const el = wrapRef.current;
    let pt: RobotFrameInput['pointer'] = null;
    let scrollProgress = 0;
    if (el) {
      const r = el.getBoundingClientRect();
      if (pointer.current) {
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height * 0.3; // roughly the head
        pt = {
          x: (pointer.current.x - cx) / (window.innerWidth * 0.45),
          y: -(pointer.current.y - cy) / (window.innerHeight * 0.45),
        };
      }
      if (mode === 'hero') {
        const sec = sectionRef?.current ?? sectionCache.current ?? (sectionCache.current = el.closest('section'));
        const s = (sec ?? el).getBoundingClientRect();
        scrollProgress = clamp01(-s.top / Math.max(1, s.height * 0.7));
        el.style.opacity = String(1 - smooth(0.78, 1, scrollProgress));
      }
    }
    return { pointer: pt, scrollProgress };
  }, [mode, pointer, sectionRef, wrapRef]);

  const showImage = can3D === false || mode === 'hero';
  return (
    <div
      ref={setWrap}
      className={className}
      style={{ position: 'relative', ...style }}
      role="img"
      aria-label={label}
    >
      <style>{floatKeyframes}</style>
      {showImage && (
        <img
          src={fallbackUrl}
          alt=""
          aria-hidden
          draggable={false}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            pointerEvents: 'none',
            opacity: can3D === false || !ready ? 1 : 0,
            transition: 'opacity 600ms ease',
            animation: reduced ? undefined : 'eslamRobotFloat 5s ease-in-out infinite',
          }}
        />
      )}
      {can3D && (
        <Suspense fallback={null}>
          <div style={{ position: 'absolute', inset: 0, opacity: ready ? 1 : 0, transition: 'opacity 600ms ease' }}>
            <RobotStage
              mode={mode}
              url={modelUrl}
              reducedMotion={reduced}
              active={near}
              getInput={getInput}
              start={started}
              mirror={mirror}
              controllerRef={controllerRef}
              autoVariations={autoVariations}
              intro={intro}
              effects={effects}
              manual={manualFrameloop}
              onReady={() => setReady(true)}
            />
          </div>
        </Suspense>
      )}
    </div>
  );
}
