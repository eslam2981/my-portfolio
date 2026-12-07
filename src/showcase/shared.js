import { useEffect, useRef, useState } from 'react';
import { canRender3D } from '../robot/env';

/**
 * Shared helpers for the page's 3D pieces (project devices, tech graph, hero floor, paper plane).
 * Everything is opt-in: no WebGL / weak device / reduced motion → the original 2D markup stays.
 */

let can3DCache = null;
/** WebGL check (same rules as the robot: software renderers and save-data get the 2D page). */
export function can3D() {
  if (can3DCache === null) can3DCache = canRender3D();
  return can3DCache;
}

/** Phones / touch-first devices run the light mode (lower DPR, fewer particles, no hover tilt). */
export function isLite() {
  if (typeof window === 'undefined') return true;
  return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
}

/** True once the single studio canvas is mounted (Home sets html[data-studio3d]).
 *  DOM pieces that become transparent stage windows (ProjectShot, graph stage) read this. */
export function useStudioActive() {
  const [on, setOn] = useState(() => typeof document !== 'undefined' && document.documentElement.dataset.studio3d === '1');
  useEffect(() => {
    const fn = () => setOn(document.documentElement.dataset.studio3d === '1');
    window.addEventListener('studio:ready', fn);
    return () => window.removeEventListener('studio:ready', fn);
  }, []);
  return on;
}

export function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Resolves after the browser is idle (keeps the 3D chunks away from first paint). */
export function useIdle(timeout = 2500) {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let done = false;
    const go = () => !done && setIdle(true);
    const ric = window.requestIdleCallback;
    const id = ric ? ric(go, { timeout }) : window.setTimeout(go, 1200);
    return () => {
      done = true;
      if (ric) window.cancelIdleCallback?.(id);
      else window.clearTimeout(id);
    };
  }, [timeout]);
  return idle;
}

/**
 * Mount / visibility tracking for a WebGL block:
 *  - `near`: within ~1 screen → mount the canvas (unmounted again when far away, so phones never
 *    hold more than a couple of WebGL contexts),
 *  - `visible`: actually on screen → render loop runs; otherwise it is paused.
 */
export function useStage(nearMargin = '90% 0px', farMargin = '160% 0px') {
  const ref = useRef(null);
  const [near, setNear] = useState(false);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const inObs = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: nearMargin });
    const outObs = new IntersectionObserver(([e]) => !e.isIntersecting && setNear(false), { rootMargin: farMargin });
    const visObs = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { rootMargin: '40px 0px' });
    inObs.observe(el);
    outObs.observe(el);
    visObs.observe(el);
    return () => {
      inObs.disconnect();
      outObs.disconnect();
      visObs.disconnect();
    };
  }, [nearMargin, farMargin]);
  return [ref, near, visible];
}

/** Critically damped spring toward a target (frame-rate independent). */
export function damp(current, target, lambda, dt) {
  return target + (current - target) * Math.exp(-lambda * dt);
}

export const ACCENT = '#CEFF00';
export const BG = '#0A0C10';
