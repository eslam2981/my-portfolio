import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { can3D, isLite, prefersReducedMotion, useIdle, useStage } from './shared';

const HeroFloorCanvas = lazy(() => import('./HeroFloorCanvas'));

/**
 * 3D floor + dust behind the hero content (pointer-events: none, below the text).
 * While it is showing, the flat CSS grid of the hero is faded out so the two never double up.
 */
export default function HeroFloor() {
  const [ref, near, visible] = useStage('0px', '50% 0px');
  const idle = useIdle(3000);
  const [ok] = useState(() => can3D());
  const [ready, setReady] = useState(false);
  const lite = useMemo(() => isLite(), []);
  const reduced = useMemo(() => prefersReducedMotion(), []);
  const on = ok && idle && near;

  useEffect(() => {
    const section = ref.current?.closest('section');
    if (!section) return;
    section.toggleAttribute('data-floor3d', on && ready);
  }, [ref, on, ready]);

  return (
    <div
      ref={ref}
      className={`absolute inset-0 pointer-events-none transition-opacity duration-[1400ms] ease-out ${on && ready ? 'opacity-100' : 'opacity-0'}`}
      aria-hidden="true"
    >
      {on && (
        <Suspense fallback={null}>
          <HeroFloorCanvas hostRef={ref} visible={visible} lite={lite} reduced={reduced} onReady={() => setReady(true)} />
        </Suspense>
      )}
      {/* keeps the text column readable over the floor */}
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(10,12,16,0.55)_0%,rgba(10,12,16,0.2)_45%,transparent_70%)]" />
    </div>
  );
}
