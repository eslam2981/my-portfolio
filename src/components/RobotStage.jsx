import { lazy, Suspense, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

const Overlay = lazy(() => import('../robot/RobotOverlay'));

/**
 * One transparent full-viewport canvas for the whole page. The robot lives in the zones marked with
 * [data-robot-zone] ("hero" first, then "contact" at the bottom), stays away from sections without a
 * zone (Selected Work …), rests in the visible [data-robot-home] slot of its zone and visits the
 * [data-robot-target] text on its own.
 *
 * FAST FIRST ENTRANCE (fix 8): the 3D chunk (~300 KB gzip) is a lazy import, but it is requested
 * right after the first paint — never gated on requestIdleCallback (which could wait 2.5 s). Until
 * the live robot is ready, the static fallback image (48 KB) sits in the hero's home slot, so the
 * hero is never empty; it crossfades out (400 ms) as the 3D canvas fades in (500 ms) and the robot
 * drops into its slot on its body spring (~0.5 s settle, see roam.ts boot). The chunk loads in
 * parallel and never blocks the text content's first paint (async import, separate file). Light mode
 * on phones and the static fallback (weak devices / reduced motion) are decided inside the package —
 * there the fallback image IS the final visual, so the placeholder simply hands over to it.
 */
const FALLBACK_URL = '/images/eslam-robot-fallback.webp';

export default function RobotStage() {
  const [ready, setReady] = useState(false); // mount the overlay → starts the chunk load
  const [live, setLive] = useState(false); // live 3D robot (or static fallback) is on screen
  const [phGone, setPhGone] = useState(false); // placeholder fully faded out

  // eager: mount right after the first paint — never wait for idle
  useEffect(() => {
    const raf = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  // crossfade the placeholder out once the live robot (or fallback) is on screen
  useEffect(() => {
    if (!live) return;
    const id = window.setTimeout(() => setPhGone(true), 450);
    return () => window.clearTimeout(id);
  }, [live]);

  return (
    <>
      {!phGone && <RobotPlaceholder src={FALLBACK_URL} fading={live} />}
      {ready && createPortal(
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
  useEffect(() => {
    const find = () => {
      const zone = document.querySelector('[data-robot-zone]');
      const slots = Array.from((zone ?? document).querySelectorAll('[data-robot-home]'));
      setSlot(slots.find((el) => el.getBoundingClientRect().width > 40 && el.getBoundingClientRect().height > 40) ?? null);
    };
    find();
    window.addEventListener('resize', find);
    return () => window.removeEventListener('resize', find);
  }, []);
  if (!slot) return null;
  return createPortal(
    <img src={src} alt="" draggable={false} style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain', pointerEvents: 'none', opacity: fading ? 0 : 1, transition: 'opacity 400ms ease' }} />,
    slot,
  );
}
