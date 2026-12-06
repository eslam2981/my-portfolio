import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { can3D, isLite, prefersReducedMotion, useIdle } from './shared';

const WorldCanvas = lazy(() => import('./WorldCanvas'));

/**
 * One continuous 3D world behind every section after the hero: a fixed full-viewport canvas whose
 * camera travels down with the scroll (fog, dust, and a quiet structure per section). While it is
 * active the sections' flat backgrounds turn transparent (html[data-world3d]); everything else —
 * text, cards, links — stays real DOM above it. Off on reduced motion / no WebGL.
 * Also drives the depth entrance of each section's content (perspective tilt → flat, then
 * `transform: none` at rest so fixed/sticky children and the robot's DOM targets are unaffected).
 */
export default function World3D() {
  const [ok] = useState(() => can3D() && !prefersReducedMotion());
  const idle = useIdle(2500);
  const [ready, setReady] = useState(false);
  const lite = useMemo(() => isLite(), []);

  useEffect(() => {
    const root = document.documentElement;
    root.toggleAttribute('data-world3d', ok && ready);
    return () => root.removeAttribute('data-world3d');
  }, [ok, ready]);

  // depth entrance for section content (works with or without WebGL; skipped on reduced motion)
  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const els = [...document.querySelectorAll('main > section ~ section > div:first-of-type')];
    els.forEach((el) => el.classList.add('depth-in'));
    let raf = 0;
    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      for (const el of els) {
        const r = el.getBoundingClientRect();
        // 0 when the block's top is at the bottom of the screen, 1 once it reached ~60% up
        const p = Math.min(1, Math.max(0, (vh - r.top) / (vh * 0.6)));
        if (p >= 1 || r.bottom < 0) {
          if (el.style.transform) {
            el.style.transform = '';
            el.style.opacity = '';
            el.style.willChange = '';
          }
          continue;
        }
        const e = 1 - (1 - p) ** 3;
        el.style.willChange = 'transform, opacity';
        el.style.transform = `perspective(1400px) translate3d(0, ${(1 - e) * 60}px, ${(1 - e) * -140}px) rotateX(${(1 - e) * 7}deg)`;
        el.style.opacity = String(0.25 + 0.75 * e);
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      els.forEach((el) => {
        el.classList.remove('depth-in');
        el.style.transform = '';
        el.style.opacity = '';
      });
    };
  }, []);

  if (!ok || !idle) return null;
  return (
    <div className={`world3d fixed inset-0 pointer-events-none transition-opacity duration-[1200ms] ${ready ? 'opacity-100' : 'opacity-0'}`} aria-hidden="true">
      <Suspense fallback={null}>
        <WorldCanvas lite={lite} onReady={() => setReady(true)} />
      </Suspense>
    </div>
  );
}
