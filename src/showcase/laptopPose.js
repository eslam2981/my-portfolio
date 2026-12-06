/** Shared laptop dimensions / pose so the CSS placeholder and the WebGL model share one silhouette. */
export const LAPTOP = {
  W: 1.6,
  D: 1.08,
  T: 0.045,
  LT: 0.022,
  LH: 1.03,
  SW: 1.5,
  SH: 0.92,
  CHIN: 0.068,
  LID_CLOSED: 0.0,
  LID_OPEN: 1.9,
  YAW0: -0.36,
  ROOT_Z: -1.08 / 2 + 0.06,
  FOV: 24,
  CAM: [0, 1.2, 4.0],
  LOOK: [0, 0.43, 0.02],
};

/**
 * Projects the CLOSED laptop (same camera / pose as DeviceCanvas) into 0..1 box coordinates, so the
 * placeholder silhouette shown before WebGL is ready lines up with the first 3D frame (no pop).
 * Returns { top, front, side, shadow } polygons as arrays of [x, y] in 0..1.
 */
export function projectClosedLaptop(aspect, side = 1) {
  const { W, D, T, LT, FOV, CAM, LOOK, ROOT_Z, YAW0 } = LAPTOP;
  const yaw = side * YAW0;
  const H = T + 0.006 + LT;
  // camera basis (lookAt)
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const norm = (v) => {
    const l = Math.hypot(...v);
    return v.map((x) => x / l);
  };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const zc = norm(sub(CAM, LOOK));
  const xc = norm(cross([0, 1, 0], zc));
  const yc = cross(zc, xc);
  const f = 1 / Math.tan((FOV * Math.PI) / 360);
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  const P = (x, y, z) => {
    // laptop local → world (rotation.y = yaw, then translate z)
    const wx = c * x + s * z;
    const wz = -s * x + c * z + ROOT_Z;
    const v = sub([wx, y, wz], CAM);
    const cx = dot(v, xc);
    const cy = dot(v, yc);
    const cz = -dot(v, zc);
    return [0.5 + ((cx / cz) * f) / aspect / 2, 0.5 - ((cy / cz) * f) / 2];
  };
  const x0 = -W / 2;
  const x1 = W / 2;
  const top = [P(x0, H, 0), P(x1, H, 0), P(x1, H, D), P(x0, H, D)];
  const front = [P(x0, H, D), P(x1, H, D), P(x1, 0, D), P(x0, 0, D)];
  const sx = side >= 0 ? x1 : x0;
  const sideFace = [P(sx, H, 0), P(sx, H, D), P(sx, 0, D), P(sx, 0, 0)];
  const shadow = [P(-1.3, -0.007, D / 2 - 0.875), P(1.3, -0.007, D / 2 - 0.875), P(1.3, -0.007, D / 2 + 0.875), P(-1.3, -0.007, D / 2 + 0.875)];
  return { top, front, side: sideFace, shadow };
}
