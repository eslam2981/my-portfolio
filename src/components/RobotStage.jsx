import { lazy, Suspense, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { robotApi } from '../showcase/robotBus';

const Overlay = lazy(() => import('../robot/RobotOverlay'));

/**
 * One transparent full-viewport canvas for the whole page. The robot lives in the zones marked with
 * [data-robot-zone] ("hero" first, then "contact" at the bottom), stays away from sections without a
 * zone (Selected Work …), rests in the visible [data-robot-home] slot of its zone and visits the
 * [data-robot-target] text on its own.
 *
 * The 3D chunk (~300 KB gzip) is only requested once the page is idle, so it never competes with
 * the first paint. Light mode on phones and the static fallback (weak devices / reduced motion) are
 * decided inside the package.
 */
export default function RobotStage() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const go = () => !cancelled && setReady(true);
    const ric = window.requestIdleCallback;
    const id = ric ? ric(go, { timeout: 2500 }) : window.setTimeout(go, 1200);
    return () => {
      cancelled = true;
      if (ric) window.cancelIdleCallback?.(id);
      else window.clearTimeout(id);
    };
  }, []);

  if (!ready) return null;
  return createPortal(
    <Suspense fallback={null}>
      <Overlay accent="#CEFF00" finish="titanium" zIndex={30} fallbackUrl="/images/eslam-robot-fallback.webp" apiRef={robotApi} />
    </Suspense>,
    document.body,
  );
}
