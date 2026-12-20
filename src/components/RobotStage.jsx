import { lazy, Suspense, useEffect, useState } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { isLiteViewport, posterBox, ROBOT_CROSSFADE } from '../robot/posterLayout';
import { currentTheme, posterForTheme } from '../theme/theme.js';

// The 3D chunk (three.js + controller) and the model asset are the two
// heaviest downloads on the page, so neither competes with the hero's first
// paint: the pixel-matched poster covers the slot from frame one, and the
// overlay import only starts once the browser is idle after first paint.
const Overlay = lazy(() => import('../robot/RobotOverlay'));

/**
 * One transparent full-viewport canvas for the whole page. The robot lives in the zones marked with
 * [data-robot-zone] ("hero" first, then "contact" at the bottom), stays away from sections without a
 * zone (Selected Work …), rests in the visible [data-robot-home] slot of its zone and visits the
 * [data-robot-target] text on its own.
 *
 * FAST FIRST ENTRANCE: the poster paints immediately; the 3D chunk and model
 * load lazily in idle time after first paint, off the critical path.
 * From the very first paint the hero slot is never empty and never shows a mismatched
 * poster: a render of the same model (preloaded) sits pixel-matched where the live
 * robot boots — same size, position and lighting, no entrance motion of its own —
 * and crossfades out with the exact same timing/easing as the live canvas fades in,
 * starting only after the first live frame is painted, so the swap is invisible.
 * It is the ONLY poster ever shown: on weak devices it simply stays as the
 * final visual (the overlay renders no second copy to stack over it).
 * The robot then wakes (intro_boot) once the fade has finished. Light mode
 * on phones and the static fallback (weak devices / reduced motion) are decided inside the package —
 * there the fallback image IS the final visual, so the placeholder simply hands over to it.
 */
// Two geometrically identical posters, one per theme (dark graphite /
// light silver), so the entrance still already wears the theme's robot
// and the handover to the live model stays invisible either way.

export default function RobotStage() {
  const [live, setLive] = useState(false); // live 3D robot (or static fallback) is on screen
  const [phGone, setPhGone] = useState(false); // placeholder fully faded out
  const [started, setStarted] = useState(false); // idle gate for the 3D chunk + model
  const [posterUrl, setPosterUrl] = useState(() => posterForTheme(currentTheme()));
  useEffect(() => {
    // Swap the poster only when the curtain front reaches the robot's
    // slot, never ahead of it (progress 1 covers reduced motion).
    const onWave = (e) => {
      const { to, progress, front, rising, snapshot, clone } = e.detail;
      if (clone && !snapshot) return; // clone poster recolours at the front
      if (snapshot) {
        // Inside the View Transition callback: the new snapshot must
        // already wear the destination poster, so the clip split
        // recolours the still robot exactly at the front instead of
        // revealing the old poster on the new background.
        flushSync(() => setPosterUrl(posterForTheme(to)));
        return;
      }
      const slot = document.querySelector('[data-robot-home]');
      const r = slot?.getBoundingClientRect();
      const centre = r && r.height > 0
        ? Math.max(0, Math.min(1, (r.top + r.height / 2) / (window.innerHeight || 1)))
        : 0.5;
      const passed = progress >= 1 || (rising ? front <= centre : front >= centre);
      if (passed) setPosterUrl(posterForTheme(to));
    };
    window.addEventListener('portfolio-theme-wave', onWave);
    return () => window.removeEventListener('portfolio-theme-wave', onWave);
  }, []);

  // Start the heavy downloads only after first paint, in idle time
  // (bounded, so the live robot still arrives promptly on fast devices).
  useEffect(() => {
    let idleId;
    let timerId;
    const raf = requestAnimationFrame(() => {
      if ('requestIdleCallback' in window) {
        idleId = window.requestIdleCallback(() => setStarted(true), { timeout: 1200 });
      } else {
        timerId = window.setTimeout(() => setStarted(true), 350);
      }
    });
    return () => {
      cancelAnimationFrame(raf);
      if (idleId !== undefined) window.cancelIdleCallback?.(idleId);
      if (timerId !== undefined) window.clearTimeout(timerId);
    };
  }, []);

  // crossfade the placeholder out once the live robot (or fallback) is on screen
  useEffect(() => {
    if (!live) return;
    const id = window.setTimeout(() => setPhGone(true), 700);
    return () => window.clearTimeout(id);
  }, [live]);

  return (
    <>
      {!phGone && <RobotPlaceholder src={posterUrl} fading={live} />}
      {started && createPortal(
        <Suspense fallback={null}>
          {/* zIndex 45: above the header/navbar (z-40) so the robot covers it when it
              rises onto it, below the mobile menu / modals / intro (z-50). The canvas
              stays pointer-events-none except on the robot's own hit box, so nav links
              remain clickable whenever the robot is not over them. */}
          <Overlay accent="#CEFF00" finish="titanium" zIndex={45} fallbackUrl={posterUrl} staticFallback={false} onReady={() => setLive(true)} onStaticReady={() => {}} />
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
    <img className="robot-poster" src={src} alt="" draggable={false} fetchPriority="high" style={{ display: 'block', position: 'absolute', left: box.left, top: box.top, width: box.width, height: box.height, pointerEvents: 'none', opacity: fading ? 0 : 1, transition: ROBOT_CROSSFADE, willChange: 'opacity' }} />,
    slot,
  );
}
