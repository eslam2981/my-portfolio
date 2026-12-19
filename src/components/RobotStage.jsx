import { lazy, Suspense, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { isLiteViewport, posterBox, ROBOT_CROSSFADE } from '../robot/posterLayout';

// Start fetching the 3D chunk the moment this module evaluates — in parallel with the
// hero's first paint, not after it — so the real robot is ready as early as possible.
const overlayPromise = import('../robot/RobotOverlay');
const Overlay = lazy(() => overlayPromise);

/**
 * One transparent full-viewport canvas for the whole page. The robot lives in the zones marked with
 * [data-robot-zone] ("hero" first, then "contact" at the bottom), stays away from sections without a
 * zone (Selected Work …), rests in the visible [data-robot-home] slot of its zone and visits the
 * [data-robot-target] text on its own.
 *
 * FAST FIRST ENTRANCE: the 3D chunk import starts at module evaluation and the GLB is
 * preloaded from index.html, so the real robot renders as early as the network allows.
 * From the very first paint the hero slot is never empty and never shows a mismatched
 * poster: a render of the same model (preloaded) sits pixel-matched where the live
 * robot boots — same size, position and lighting, no entrance motion of its own —
 * and crossfades out with the exact same timing/easing as the live canvas fades in,
 * starting only after the first live frame is painted, so the swap is invisible.
 * The robot then wakes (intro_boot) once the fade has finished. Light mode
 * on phones and the static fallback (weak devices / reduced motion) are decided inside the package —
 * there the fallback image IS the final visual, so the placeholder simply hands over to it.
 */
const FALLBACK_URL = '/images/eslam-robot-fallback.svg';

export default function RobotStage() {
  const [live, setLive] = useState(false); // live 3D robot (or static fallback) is on screen
  const [phGone, setPhGone] = useState(false); // placeholder fully faded out

  // crossfade the placeholder out once the live robot (or fallback) is on screen
  useEffect(() => {
    if (!live) return;
    const id = window.setTimeout(() => setPhGone(true), 700);
    return () => window.clearTimeout(id);
  }, [live]);

  return (
    <>
      {!phGone && <RobotPlaceholder src={FALLBACK_URL} fading={live} />}
      {createPortal(
        <Suspense fallback={null}>
          {/* zIndex 45: above the header/navbar (z-40) so the robot covers it when it
              rises onto it, below the mobile menu / modals / intro (z-50). The canvas
              stays pointer-events-none except on the robot's own hit box, so nav links
              remain clickable whenever the robot is not over them. */}
          <Overlay accent="#CEFF00" finish="titanium" zIndex={45} fallbackUrl={FALLBACK_URL} onReady={() => setLive(true)} />
        </Suspense>,
        document.body,
      )}
    </>
  );
}

/** Static image in the hero's home slot, shown from the first paint until the live robot is
    ready — same slot-finding as the package's StaticRobot, but rendered from the main bundle
    so it does not wait for the lazy 3D chunk. */
function RobotPlaceholder({ src, fading }) {
  const [slot, setSlot] = useState(null);
  const [box, setBox] = useState(null);
  useEffect(() => {
    const find = () => {
      const zone = document.querySelector('[data-robot-zone]');
      const slots = Array.from((zone ?? document).querySelectorAll('[data-robot-home]'));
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
    <img src={src} alt="" draggable={false} fetchPriority="high" style={{ display: 'block', position: 'absolute', left: box.left, top: box.top, width: box.width, height: box.height, pointerEvents: 'none', opacity: fading ? 0 : 1, transition: ROBOT_CROSSFADE, willChange: 'opacity' }} />,
    slot,
  );
}
