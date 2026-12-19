/**
 * Adaptive render quality for the robot overlay.
 *
 * The robot canvas covers the whole viewport with alpha, so its cost is
 * dominated by fragment work and full-screen compositing — exactly what
 * mobile GPUs choke on. Quality is therefore chosen per device class up
 * front, then tuned live from the measured frame rate: DPR steps down
 * when frames run long and only steps back up after sustained headroom,
 * so motion stays smooth on every screen instead of pretty-but-janky.
 */
export type QualityTier = 'high' | 'balanced' | 'lite';

export interface QualityProfile {
  tier: QualityTier;
  /** DPR ladder, best first; the adaptive controller walks it by FPS. */
  dprSteps: number[];
  /** MSAA on a full-screen alpha canvas is very expensive on mobile GPUs. */
  antialias: boolean;
  /** Particle / ribbon budget multiplier. */
  fxScale: number;
  /** Clearcoat + anisotropy (MeshPhysicalMaterial) vs plain standard material. */
  physicalMaterials: boolean;
  /** Directional lights in the studio rig. */
  lights: number;
}

const PROFILES: Record<QualityTier, Omit<QualityProfile, 'tier'>> = {
  high: { dprSteps: [1.6, 1.35, 1.15, 1], antialias: true, fxScale: 1, physicalMaterials: true, lights: 5 },
  balanced: { dprSteps: [1.5, 1.25, 1.1, 1], antialias: true, fxScale: 0.7, physicalMaterials: true, lights: 5 },
  lite: { dprSteps: [1.3, 1.15, 1], antialias: false, fxScale: 0.4, physicalMaterials: false, lights: 3 },
};

/** Pick the starting tier from the device class (touch, size, cores). */
export function initialQuality(): QualityProfile {
  let tier: QualityTier = 'high';
  if (typeof window !== 'undefined') {
    const coarse = window.matchMedia('(pointer: coarse)').matches;
    const w = window.innerWidth;
    const cores = navigator.hardwareConcurrency ?? 8;
    if (coarse || w < 760) tier = 'lite';
    else if (w < 1280 || cores <= 4) tier = 'balanced';
    if (cores <= 3 && tier === 'balanced') tier = 'lite';
  }
  return { tier, ...PROFILES[tier] };
}

/**
 * Live FPS governor: feed it every frame's dt, it returns a new DPR when
 * the ladder should move (null = keep). Windows are ~2 s; stepping down
 * needs one bad window, stepping up needs two good ones (hysteresis, so
 * the resolution never oscillates). The first window is skipped while
 * shaders compile and the entrance plays.
 */
export class DprGovernor {
  private step = 0;
  private acc = 0;
  private frames = 0;
  private windows = 0;
  private goodStreak = 0;
  constructor(private steps: number[]) {}
  get dpr() {
    return this.steps[this.step];
  }
  /** Returns the DPR to apply, or null when nothing changes. */
  sample(dt: number): number | null {
    if (dt <= 0) return null;
    // Long frames are the strongest lag signal there is: clamp instead of
    // ignoring them, or a device stuck under 4 fps would never step down.
    this.acc += Math.min(dt, 0.25);
    this.frames++;
    if (this.acc < 2) return null;
    const fps = this.frames / this.acc;
    this.acc = 0;
    this.frames = 0;
    this.windows++;
    if (this.windows === 1) return null; // warm-up window
    if (fps < 45 && this.step < this.steps.length - 1) {
      this.step++;
      this.goodStreak = 0;
      return this.dpr;
    }
    if (fps > 57 && this.step > 0) {
      if (++this.goodStreak >= 2) {
        this.step--;
        this.goodStreak = 0;
        return this.dpr;
      }
    } else {
      this.goodStreak = 0;
    }
    return null;
  }
}
