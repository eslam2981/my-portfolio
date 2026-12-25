/**
 * Work scroll sequence math — single source of truth.
 *
 * The pinned track maps scroll progress p (0..1) to three phases:
 *   0 .. ENTER_END    camera enters the studio;
 *   ENTER_END .. LAPTOP_END
 *                     the five laptops present one by one, in order;
 *   LAPTOP_END .. 1   camera settles back/up and the scene releases.
 *
 * Every visual (camera, laptops, robot, name card) reads the SAME
 * smoothed progress value, and each laptop's pose is a pure function
 * of that value — no per-laptop damping, no second clock. That is
 * what guarantees the sequence Soly asked for: each laptop presents
 * exactly once, in order, holds, returns, then the next one comes —
 * with no skipping, no repeats and no confusion, scrolling down or
 * back up (the function is deterministic, so reverse is exact).
 */

export const ENTER_END = 0.12;
export const LAPTOP_END = 0.88;
export const LAPTOP_COUNT = 5;

export const clamp01 = (v) => Math.min(1, Math.max(0, v));

/** Smootherstep easing, clamped. */
export function smooth(t) {
  const c = clamp01(t);
  return c * c * c * (c * (c * 6 - 15) + 10);
}

/** Eased 0..1 across the sub-range [a, b] of progress. */
export const seg = (p, a, b) => smooth((p - a) / (b - a));

/** Position inside the laptop phase: 0..5, one unit per laptop. */
export function laptopSeq(p) {
  return clamp01((p - ENTER_END) / (LAPTOP_END - ENTER_END)) * LAPTOP_COUNT;
}

/**
 * How presented laptop i is: 0 resting in the arc, 1 slid forward.
 * Within its own slot (local 0..1) it rises over 0.05..0.32, holds
 * fully presented over 0.32..0.72, and returns over 0.72..0.98 —
 * fully back before the next laptop starts rising, so two laptops
 * are never presented at once and none is ever skipped or repeated.
 */
export function presentAmount(p, i) {
  const local = laptopSeq(p) - i;
  if (local <= 0 || local >= 1) return 0;
  return smooth((local - 0.05) / 0.27) * (1 - smooth((local - 0.72) / 0.26));
}

/** Which laptop the name card lights up at progress p. */
export function activeIndexAt(p) {
  const seq = laptopSeq(p);
  return Math.min(LAPTOP_COUNT - 1, Math.max(0, Math.floor(seq)));
}

/** Scroll progress that centres laptop i in its presentation hold. */
export function progressForLaptop(i) {
  return ENTER_END + ((i + 0.52) / LAPTOP_COUNT) * (LAPTOP_END - ENTER_END);
}
