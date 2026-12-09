/**
 * Articulated robot hands (thumb + 3 fingers, 2 joints each) and a 2-bone arm IK.
 * Finger joints live in the GLB as Index1L/Index2L, Middle1L/2L, Ring1L/2L, Thumb1L/2L (and …R).
 * Fingers extend along local -Y; curl = rotation about local +Z (sign per side); spread = about local X.
 */
import { Euler, Matrix4, Object3D, Quaternion, Vector3 } from 'three';

export type HandPose =
  | 'relax'
  | 'open'
  | 'spread'
  | 'point'
  | 'fist'
  | 'thumbs'
  | 'count1'
  | 'count2'
  | 'count3'
  | 'claw'
  | 'tap'
  | 'pinch'
  | 'type'
  | 'typePress';

/** [index1, index2, middle1, middle2, ring1, ring2, thumbSwing, thumbBend, spread] in degrees */
const POSES: Record<HandPose, number[]> = {
  relax: [14, 18, 20, 24, 26, 30, 8, 14, 2],
  open: [3, 3, 2, 2, 3, 3, -6, 2, 5],
  spread: [-4, 0, -3, 0, -4, 0, -22, -4, 16],
  point: [0, 2, 92, 104, 96, 104, 34, 58, 0],
  fist: [92, 108, 95, 110, 98, 110, 38, 68, 0],
  thumbs: [92, 108, 95, 110, 98, 110, -34, -10, 0],
  count1: [0, 2, 92, 104, 96, 104, 34, 58, 0],
  count2: [0, 2, 0, 2, 96, 104, 34, 58, 9],
  count3: [0, 2, 0, 2, 2, 2, 34, 58, 10],
  claw: [42, 58, 46, 60, 50, 62, 18, 34, 6],
  tap: [10, 24, 72, 90, 80, 92, 26, 44, 0],
  pinch: [38, 48, 78, 92, 82, 96, 30, 40, 0],
  // typing on the home row: all fingers gently arched over the keys, thumb tucked;
  // typePress strikes with the index (straighter) while middle/ring stay arched
  type: [36, 52, 40, 58, 44, 62, 18, 32, 4],
  typePress: [10, 22, 58, 78, 62, 82, 22, 38, 2],
};

const D2R = Math.PI / 180;
const TAU = Math.PI * 2;

class SO {
  y: number;
  yd = 0;
  private k1: number;
  private k2: number;
  constructor(f: number, z: number, x0 = 0) {
    this.k1 = z / (Math.PI * f);
    this.k2 = 1 / ((TAU * f) ** 2);
    this.y = x0;
  }
  update(dt: number, x: number) {
    const k2 = Math.max(this.k2, (dt * dt) / 2 + (dt * this.k1) / 2, dt * this.k1);
    this.y += dt * this.yd;
    this.yd += (dt * (x - this.y - this.k1 * this.yd)) / k2;
    return this.y;
  }
}

interface Finger {
  j1: Object3D | null;
  j2: Object3D | null;
}

export class RobotHand {
  readonly side: 'L' | 'R';
  private sg: number;
  private f: Finger[];
  private thumb: Finger;
  private target: number[] = POSES.relax.slice();
  private vals: SO[];
  private flex = 0; // follow-through from hand acceleration
  private q = new Quaternion();
  private e = new Euler();
  /** sequential boot "finger test" phase (0..1, -1 = off) */
  boot = -1;
  constructor(root: Object3D, side: 'L' | 'R') {
    this.side = side;
    this.sg = side === 'L' ? 1 : -1;
    const g = (n: string) => root.getObjectByName(n + side) ?? null;
    this.f = ['Index', 'Middle', 'Ring'].map((n) => ({ j1: g(n + '1'), j2: g(n + '2') }));
    this.thumb = { j1: g('Thumb1'), j2: g('Thumb2') };
    // fingers are a little faster than thumbs; the tip joint lags the base => wave-like curl
    this.vals = POSES.relax.map((v, i) => new SO(i === 6 || i === 7 ? 3.6 : i % 2 ? 3.2 : 4.0, 0.62, v));
  }
  get nodes() {
    return [...this.f.flatMap((x) => [x.j1, x.j2]), this.thumb.j1, this.thumb.j2].filter(Boolean) as Object3D[];
  }
  get ok() {
    return !!this.f[0].j1;
  }
  setPose(p: HandPose, mix = 1) {
    const src = POSES[p];
    if (mix >= 1) this.target = src.slice();
    else this.target = this.target.map((v, i) => v + (src[i] - v) * mix);
  }
  /** call AFTER rest reset + animation; accel = hand accel magnitude (m/s²) for finger follow-through */
  update(dt: number, accel: number, time: number) {
    this.flex += (Math.min(1, accel / 30) - this.flex) * Math.min(1, dt * 6);
    const tgt = this.target.slice();
    if (this.boot >= 0) {
      // fingers flex one after another (servo self-test)
      const b = this.boot;
      const k = (c: number) => Math.exp(-((b - c) ** 2) / (2 * 0.06 ** 2));
      tgt[0] += 85 * k(0.2); tgt[1] += 95 * k(0.24);
      tgt[2] += 85 * k(0.36); tgt[3] += 95 * k(0.4);
      tgt[4] += 85 * k(0.52); tgt[5] += 95 * k(0.56);
      tgt[6] += 30 * k(0.68); tgt[7] += 55 * k(0.72);
    }
    const v = this.vals.map((s, i) => s.update(dt, tgt[i]));
    const micro = (i: number) => 2.2 * Math.sin(time * (1.3 + 0.37 * i) + i * 1.7) * (1 - Math.min(1, Math.abs(tgt[0]) / 90) * 0.5);
    const fl = this.flex * 14;
    const sp = v[8];
    this.f.forEach((fi, i) => {
      const c1 = v[i * 2] + micro(i) + fl * (0.6 + 0.2 * i);
      const c2 = v[i * 2 + 1] + micro(i + 3) * 0.6 + fl * (0.9 + 0.2 * i);
      const spread = (i - 1) * sp * -1;
      if (fi.j1) fi.j1.quaternion.multiply(this.q.setFromEuler(this.e.set(spread * D2R * this.sg, 0, this.sg * c1 * D2R, 'XZY')));
      if (fi.j2) fi.j2.quaternion.multiply(this.q.setFromEuler(this.e.set(0, 0, this.sg * c2 * D2R, 'XYZ')));
    });
    // thumb: swing across the palm (local Z of the thumb base), bend at the tip joint (local X)
    if (this.thumb.j1) this.thumb.j1.quaternion.multiply(this.q.setFromEuler(this.e.set(-v[7] * 0.35 * D2R, 0, this.sg * v[6] * D2R, 'XYZ')));
    if (this.thumb.j2) this.thumb.j2.quaternion.multiply(this.q.setFromEuler(this.e.set(-v[7] * D2R, 0, 0, 'XYZ')));
  }
}

/** 2-bone IK for the arm chain Arm (shoulder) -> Forearm (elbow) -> Hand (wrist). */
export class ArmIK {
  private arm: Object3D;
  private fore: Object3D;
  private hand: Object3D;
  private sg: number;
  private l1: number;
  private l2: number;
  private restDir1 = new Vector3();
  private restDir2 = new Vector3();
  private m = new Matrix4();
  private v1 = new Vector3();
  private v2 = new Vector3();
  private v3 = new Vector3();
  private q1 = new Quaternion();
  private q2 = new Quaternion();
  private qa = new Quaternion();
  private qb = new Quaternion();
  w = 0; // current blend weight
  constructor(arm: Object3D, fore: Object3D, hand: Object3D, side: 'L' | 'R') {
    this.arm = arm;
    this.fore = fore;
    this.hand = hand;
    this.sg = side === 'L' ? -1 : 1;
    this.restDir1.copy(fore.position).normalize();
    this.restDir2.copy(hand.position).normalize();
    this.l1 = fore.position.length();
    this.l2 = hand.position.length() + 0.13; // reach to the finger tips
  }
  /**
   * Solve toward target (in the arm's PARENT space). weight 0..1 blends with the animated pose.
   * mode 'reach' places the finger tips on the target, 'aim' points a nearly straight arm toward it.
   */
  solve(target: Vector3, weight: number, mode: 'reach' | 'aim' = 'reach', twist = 0) {
    if (weight <= 0.001) return;
    const S = this.arm.position;
    const d = this.v1.copy(target).sub(S);
    let dist = d.length();
    const dir = d.normalize();
    const L1 = this.l1, L2 = this.l2;
    if (mode === 'aim') dist = (L1 + L2) * 0.94;
    dist = Math.min(Math.max(dist, Math.abs(L1 - L2) + 0.05), (L1 + L2) * 0.985);
    // elbow angle via law of cosines
    const cosA = (L1 * L1 + dist * dist - L2 * L2) / (2 * L1 * dist);
    const a = Math.acos(Math.min(1, Math.max(-1, cosA)));
    // pole: elbow goes down/back and slightly outward
    const pole = this.v2.set(this.sg * 0.45, -0.75, -0.55).normalize();
    const axis = this.v3.crossVectors(dir, pole).normalize();
    if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
    const elbowDir = dir.clone().applyAxisAngle(axis, -a);
    const elbow = elbowDir.clone().multiplyScalar(L1).add(S);
    // upper arm rotation (parent space): rest dir1 -> elbowDir
    this.q1.setFromUnitVectors(this.restDir1, elbowDir);
    // forearm: in the arm's local frame after q1, rest dir2 -> (target - elbow) local
    const tgtDir = target.clone().sub(elbow).normalize();
    if (mode === 'aim') tgtDir.copy(dir);
    const local = tgtDir.applyQuaternion(this.q1.clone().invert());
    this.q2.setFromUnitVectors(this.restDir2, local);
    if (twist) this.q2.multiply(this.qa.setFromAxisAngle(this.restDir2, twist));
    this.arm.quaternion.slerp(this.qb.copy(this.q1), weight);
    this.fore.quaternion.slerp(this.q2, weight);
  }
  /** keep the hand aligned with the forearm (removes the animated wrist bend) by weight */
  straightenWrist(weight: number, bend = 0) {
    if (weight <= 0.001) return;
    this.qa.setFromAxisAngle(this.v1.set(1, 0, 0), bend);
    this.hand.quaternion.slerp(this.qa, weight);
  }
}
