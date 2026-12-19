/**
 * Geometry that makes the entrance poster pixel-match the live robot.
 *
 * The poster is a render of the same model (750x1068, robot occupying
 * 91% of the frame height, centred). The live robot's on-screen height
 * is sizePx * (modelHeight / MODEL_H) where modelHeight is the full
 * antenna-tip to emitter height (2.011 world units, measured) and MODEL_H is the
 * 1.86 the overlay scales by. Sizing and placing the poster with the
 * same numbers puts it exactly where the live robot boots, so the
 * crossfade between them is invisible: no size, position or light jump.
 */
export const POSTER_ASPECT = 750 / 1068;
/** Poster image height per unit of overlay sizePx. */
const IMG_H_PER_SIZE = (2.011 / 1.86) / 0.91;
/** Live robot centre sits this fraction of sizePx above the slot centre
 *  (home is slot centre + 0.09*size, model centre is 0.122 world units
 *  above the pivot = 0.065*size on screen). */
const CENTER_DY_PER_SIZE = 0.09 - 0.122 / 1.86;
/** Model bbox centre is slightly right of the pivot. */
const CENTER_DX_PER_SIZE = 0.026 / 1.86;

/** Overlay robot size for a viewport, mirroring RobotOverlay's formula. */
export function robotSizePx(viewportH: number, lite: boolean): number {
  return Math.round(Math.min(460, Math.max(300, viewportH * 0.48)) * (lite ? 0.58 : 1));
}

/** True when the overlay would pick the lite tier (mirrors initialQuality). */
export function isLiteViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
}

/** Absolute poster box inside the home slot, matching the live robot. */
export function posterBox(slotW: number, slotH: number, viewportH: number, lite: boolean) {
  const size = robotSizePx(viewportH, lite);
  const height = IMG_H_PER_SIZE * size;
  const width = height * POSTER_ASPECT;
  return {
    width,
    height,
    left: slotW / 2 + CENTER_DX_PER_SIZE * size - width / 2,
    top: slotH / 2 + CENTER_DY_PER_SIZE * size - height / 2,
  };
}

/** One shared crossfade for poster-out and canvas-in: same duration and
 *  easing, started on the same frame, so the swap cannot be seen. */
export const ROBOT_CROSSFADE = 'opacity 650ms cubic-bezier(0.4, 0, 0.2, 1)';
