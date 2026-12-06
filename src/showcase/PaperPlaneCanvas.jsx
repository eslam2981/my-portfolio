import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, CanvasTexture, Color, DoubleSide, MeshStandardMaterial, PlaneGeometry, ShaderMaterial, SRGBColorSpace, Vector3 } from 'three';
import { robotApi } from './robotBus';

/**
 * The contact "message sent" moment. A sheet with the visitor's message lifts out of the textarea,
 * flies into the robot's hands (or hovers above the form when the robot is away), folds into a dart
 * paper plane — two corner folds, the centre crease, the wings — and is thrown off-screen with a
 * lime trail. World units are CSS pixels (origin = viewport centre, y up), so it lines up with the DOM.
 * Self-unmounts after ~4.6 s; folds are rigid rotations of a fine grid, recomputed only while folding.
 */

const PW = 1;
const PH = 1.4;
const T = { lift: 0.55, travel: 1.25, corners: 1.85, center: 2.3, wings: 2.75, windup: 3.05, gone: 4.45, end: 4.7 };
const TILT = -0.95;
const THETA = Math.PI / 2 - 0.22;

const R = 0.045;
const smooth = (sd) => {
  const x = sd < -R ? 0 : sd > R ? 1 : (sd + R) / (2 * R);
  return x * x * (3 - 2 * x);
};
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const easeIO = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const easeBack = (x) => {
  const c1 = 1.3;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

// Rodrigues rotation of p around the axis through o with unit direction d
function rotAxis(p, o, d, a) {
  const rx = p.x - o.x, ry = p.y - o.y, rz = p.z - o.z;
  const c = Math.cos(a), s = Math.sin(a), k = (d.x * rx + d.y * ry + d.z * rz) * (1 - c);
  p.set(
    o.x + rx * c + (d.y * rz - d.z * ry) * s + d.x * k,
    o.y + ry * c + (d.z * rx - d.x * rz) * s + d.y * k,
    o.z + rz * c + (d.x * ry - d.y * rx) * s + d.z * k,
  );
}
function rotY(p, a) {
  const c = Math.cos(a), s = Math.sin(a);
  const x = p.x * c + p.z * s;
  p.z = -p.x * s + p.z * c;
  p.x = x;
}

function messageTexture(name, message) {
  const W = 512, H = 716;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#f2f4f6';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#CEFF00';
  g.fillRect(0, 0, W, 10);
  g.strokeStyle = 'rgba(48,52,59,0.07)';
  g.lineWidth = 2;
  for (let y = 150; y < H - 60; y += 34) {
    g.beginPath();
    g.moveTo(44, y);
    g.lineTo(W - 44, y);
    g.stroke();
  }
  g.fillStyle = '#30343B';
  g.font = '600 30px system-ui, -apple-system, Segoe UI, sans-serif';
  g.fillText('Hello Eslam,', 44, 96);
  g.fillStyle = '#5b6370';
  g.font = '22px system-ui, -apple-system, Segoe UI, sans-serif';
  const words = String(message || '').replace(/\s+/g, ' ').trim().split(' ');
  let line = '';
  let y = 142;
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (g.measureText(next).width > W - 88 && line) {
      g.fillText(line, 44, y);
      y += 34;
      line = w;
      if (y > H - 130) break;
    } else line = next;
  }
  if (line && y <= H - 130) g.fillText(line, 44, y);
  if (name) {
    g.fillStyle = '#8C929B';
    g.font = 'italic 22px system-ui, -apple-system, Segoe UI, sans-serif';
    g.fillText(`— ${String(name).slice(0, 28)}`, 44, H - 70);
  }
  const tex = new CanvasTexture(cv);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function usePaper(name, message) {
  return useMemo(() => {
    const geo = new PlaneGeometry(PW, PH, 60, 84);
    const pos = geo.attributes.position;
    const n = pos.count;
    const orig = new Float32Array(n * 2);
    const q = new Float32Array(n * 2); // flat position after the corner folds
    const flap = new Int8Array(n); // -1 left corner, 1 right corner, 0 body
    for (let i = 0; i < n; i++) {
      const x = pos.getX(i), y = pos.getY(i);
      orig[i * 2] = x;
      orig[i * 2 + 1] = y;
      if (x < 0 && y > x + 0.7) {
        flap[i] = -1;
        q[i * 2] = y - 0.7;
        q[i * 2 + 1] = x + 0.7;
      } else if (x > 0 && y > -x + 0.7) {
        flap[i] = 1;
        q[i * 2] = 0.7 - y;
        q[i * 2 + 1] = 0.7 - x;
      } else {
        q[i * 2] = x;
        q[i * 2 + 1] = y;
      }
    }
    const mat = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.88, metalness: 0, side: DoubleSide, transparent: true, opacity: 0 });
    mat.map = messageTexture(name, message);
    mat.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <map_fragment>',
        `#ifdef USE_MAP
          vec4 sampledDiffuseColor = texture2D( map, vMapUv );
          diffuseColor *= gl_FrontFacing ? sampledDiffuseColor : vec4( 0.9, 0.915, 0.93, 1.0 );
        #endif`,
      );
    };
    return { geo, mat, orig, q, flap, n };
  }, [name, message]);
}

const trailShader = {
  vertexShader: `attribute float aA; varying float vA; void main(){ vA = aA; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = 2.0 + aA * 7.0; }`,
  fragmentShader: `uniform vec3 uColor; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(uColor, smoothstep(0.5, 0.0, d) * vA * 0.75); }`,
};

function Scene({ shot, onDone }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const paper = usePaper(shot.name, shot.message);
  const group = useRef();
  const mesh = useRef();
  const trail = useMemo(() => {
    const N = 72;
    const pos = new Float32Array(N * 3);
    const alpha = new Float32Array(N);
    const geo = new BufferGeometry();
    geo.setAttribute('position', new BufferAttribute(pos, 3));
    geo.setAttribute('aA', new BufferAttribute(alpha, 1));
    const mat = new ShaderMaterial({ ...trailShader, uniforms: { uColor: { value: new Color('#CEFF00') } }, transparent: true, depthWrite: false, blending: AdditiveBlending });
    return { N, pos, alpha, geo, mat, head: 0, count: 0 };
  }, []);
  const st = useRef({ t: 0, nodded: false, waved: false, done: false, start: null, fold: null, end: null, dir: 1 });
  const tmp = useMemo(() => ({ p: new Vector3(), o: new Vector3(), d: new Vector3(), a: new Vector3(), b: new Vector3(), nose: new Vector3(), tail: new Vector3() }), []);

  useEffect(
    () => () => {
      paper.geo.dispose();
      paper.mat.map?.dispose();
      paper.mat.dispose();
      robotApi.current?.brain?.setPointer?.(null);
    },
    [paper],
  );
  useEffect(
    () => () => {
      trail.geo.dispose();
      trail.mat.dispose();
    },
    [trail],
  );

  // viewport px → world
  const W = size.width;
  const H = size.height;
  const px = (x, y) => [x - W / 2, H / 2 - y];

  const lastFold = useRef(-1);
  const applyFolds = (cA, cB, cC) => {
    const key = `${cA.toFixed(3)}|${cB.toFixed(3)}|${cC.toFixed(3)}`;
    if (key === lastFold.current) return;
    lastFold.current = key;
    const { geo, orig, q, n } = paper;
    const pos = geo.attributes.position;
    const { p, o, d, a, b } = tmp;
    const angA = cA * Math.PI;
    const th = cB * THETA;
    const wing = cC * (THETA + 0.14);
    // wing hinge lines: nose (0, .7) → (±.17, -.7), carried by the centre crease
    const hinge = (sx) => {
      a.set(0, 0.7, 0);
      b.set(0.17 * sx, -0.7, 0);
      rotY(b, sx < 0 ? -th : th);
      d.subVectors(b, a).normalize();
    };
    for (let i = 0; i < n; i++) {
      const ox = orig[i * 2], oy = orig[i * 2 + 1];
      const qx = q[i * 2], qy = q[i * 2 + 1];
      p.set(ox, oy, 0);
      // soft creases: vertices within R of a fold line take a partial turn, so the paper bends round
      // the crease instead of tearing into saw-teeth where triangles straddle it
      if (angA > 0) {
        const f = ox < 0 ? -1 : 1;
        const wA = smooth((oy + f * ox - 0.7) * Math.SQRT1_2);
        if (wA > 0) {
          o.set(0, 0.7, 0);
          d.set(f * 0.5, -0.5, 0).normalize();
          rotAxis(p, o, d, (f < 0 ? -angA : angA) * wA);
          p.z += 0.004 * cA * wA;
        }
      }
      if (th > 0 && qx !== 0) rotY(p, qx < 0 ? -th : th);
      if (wing > 0) {
        const edge = -0.17 * ((0.7 - qy) / 1.4); // hinge x at this height (left side)
        if (qx <= 0) {
          const wW = smooth((edge - qx) * 0.9927);
          if (wW > 0) {
            hinge(-1);
            rotAxis(p, a, d, -wing * wW);
          }
        } else {
          const wW = smooth((qx + edge) * 0.9927);
          if (wW > 0) {
            hinge(1);
            rotAxis(p, a, d, wing * wW);
          }
        }
      }
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
  };

  useFrame((_, dtRaw) => {
    const s = st.current;
    // wall-clock pacing (a slow frame skips ahead instead of stretching the moment)
    const dt = Math.min(dtRaw, 0.1);
    s.t += dt;
    const t = s.t;
    // camera so that z = 0 maps 1:1 to CSS px
    const dist = H / 2 / Math.tan((camera.fov * Math.PI) / 360);
    camera.position.set(0, 0, dist);
    camera.near = dist * 0.2;
    camera.far = dist * 3;
    camera.updateProjectionMatrix();

    const api = robotApi.current;
    if (!s.start) {
      const r = shot.rect || { x: W * 0.3, y: H * 0.6, w: W * 0.4, h: 120 };
      const sheetH = Math.min(Math.max(r.h * 1.5, 150), 240);
      s.start = { x: r.x + r.w / 2, y: r.y + r.h / 2, scale: sheetH / PH };
      const b = api?.box?.();
      if (b && b.visible && b.w > 40 && b.y + b.h > 0 && b.y < H) {
        s.fold = { x: b.x + b.w / 2 - b.w * 0.05, y: b.y + b.h * 0.62, scale: Math.min(Math.max(b.w * 0.52, 90), 170), robot: true };
      } else {
        s.fold = { x: s.start.x, y: Math.max(s.start.y - sheetH * 0.9, 120), scale: 130, robot: false };
      }
      s.dir = s.fold.x > W * 0.58 ? -1 : 1;
    }
    // keep the sheet in the robot's hands if it drifts while folding
    if (s.fold.robot && t < T.windup) {
      const b = api?.box?.();
      if (b && b.visible) {
        const k = 1 - Math.exp(-6 * dt);
        s.fold.x += (b.x + b.w / 2 - b.w * 0.05 - s.fold.x) * k;
        s.fold.y += (b.y + b.h * 0.62 - s.fold.y) * k;
      }
    }
    const A = s.start, F = s.fold;

    // folds
    const cA = easeBack(seg(t, T.travel, T.corners));
    const cB = easeIO(seg(t, T.corners, T.center));
    const cC = easeBack(seg(t, T.center, T.wings));
    applyFolds(cA, cB, cC);

    let x, y, scale, opacity = 1, rx = 0, rz = 0, ry = 0;
    if (t < T.lift) {
      const k = easeOut(seg(t, 0, T.lift));
      x = A.x;
      y = A.y - 46 * k;
      scale = A.scale * (0.82 + 0.18 * k);
      opacity = k;
      rx = (1 - k) * 0.9;
    } else if (t < T.travel) {
      const k = easeIO(seg(t, T.lift, T.travel));
      const ax = A.x, ay = A.y - 46;
      x = ax + (F.x - ax) * k;
      y = ay + (F.y - ay) * k - Math.sin(k * Math.PI) * 70;
      scale = A.scale + (F.scale - A.scale) * k;
      rz = Math.sin(k * Math.PI) * 0.12 * s.dir;
    } else if (t < T.windup) {
      const kf = easeIO(seg(t, T.corners, T.wings));
      const kw = easeIO(seg(t, T.wings, T.windup));
      x = F.x - s.dir * 26 * kw;
      y = F.y + 14 * kw + Math.sin(t * 5) * 2 * (1 - kw);
      scale = F.scale;
      rx = TILT * kf;
      // turn the nose toward the throw direction
      rz = -s.dir * (0.9 * kf + 0.25 * kw);
      ry = 0.25 * s.dir * kf;
    } else {
      // flight: cubic bezier off-screen, nose along the velocity
      const k = seg(t, T.windup, T.gone);
      const e = k * k * (1.6 - 0.6 * k);
      const x0 = F.x - s.dir * 26, y0 = F.y + 14;
      const p1 = [x0 + s.dir * 160, y0 + 40];
      const p2 = [x0 + s.dir * W * 0.42, y0 - H * 0.42];
      const p3 = [s.dir > 0 ? W + 220 : -220, -160];
      const bz = (u, i) => {
        const v = 1 - u;
        const pts = [[x0, y0], p1, p2, p3];
        return v * v * v * pts[0][i] + 3 * v * v * u * pts[1][i] + 3 * v * u * u * pts[2][i] + u * u * u * pts[3][i];
      };
      x = bz(e, 0);
      y = bz(e, 1);
      const e2 = Math.min(e + 0.01, 1);
      const vx = bz(e2, 0) - x, vy = -(bz(e2, 1) - y); // world y up
      rz = Math.atan2(-vx, vy);
      rx = TILT + 0.2 * Math.sin(k * Math.PI);
      ry = Math.sin(k * 9) * 0.22 * (1 - k) + 0.3 * s.dir;
      scale = F.scale * (1 - 0.35 * k);
      opacity = 1 - seg(k, 0.88, 1);
    }

    const g = group.current;
    if (g) {
      const [wx, wy] = px(x, y);
      g.position.set(wx, wy, 0);
      g.scale.setScalar(scale);
      g.rotation.set(rx, ry, rz, 'ZXY');
      paper.mat.opacity = opacity;
      // trail from the plane's tail once it is thrown
      g.updateMatrixWorld();
      tmp.tail.set(0, -0.62, -0.1).applyMatrix4(g.matrixWorld);
      tmp.tail.z = 0;
    }
    const tr = trail;
    if (t > T.windup && t < T.gone + 0.1) {
      // up to 3 interpolated motes per frame so the trail stays continuous on slower frames
      const prev = tr.last || [tmp.tail.x, tmp.tail.y];
      const steps = Math.max(1, Math.min(3, Math.round(Math.hypot(tmp.tail.x - prev[0], tmp.tail.y - prev[1]) / 6)));
      for (let k = 1; k <= steps; k++) {
        const u = k / steps;
        tr.pos.set([prev[0] + (tmp.tail.x - prev[0]) * u, prev[1] + (tmp.tail.y - prev[1]) * u, 0], tr.head * 3);
        tr.head = (tr.head + 1) % tr.N;
        tr.count = Math.min(tr.count + 1, tr.N);
      }
      tr.last = [tmp.tail.x, tmp.tail.y];
    }
    for (let i = 0; i < tr.N; i++) {
      const age = (tr.head - 1 - i + tr.N) % tr.N;
      tr.alpha[i] = age < tr.count ? Math.pow(1 - age / tr.N, 1.6) * (t > T.gone ? 1 - seg(t, T.gone, T.end) : 1) : 0;
    }
    tr.geo.attributes.position.needsUpdate = true;
    tr.geo.attributes.aA.needsUpdate = true;

    // robot acting: watch the sheet, nod when it arrives, throw-wave at release
    if (api && F.robot) {
      api.brain?.setPointer?.({ x, y });
      if (!s.nodded && t > T.travel - 0.1) {
        s.nodded = true;
        api.controller?.play?.('nod');
      }
      if (!s.waved && t > T.windup - 0.12) {
        s.waved = true;
        api.controller?.play?.('wave');
      }
    }
    if (!s.done && t > T.end) {
      s.done = true;
      onDone();
    }
  });

  return (
    <>
      <hemisphereLight args={['#ffffff', '#CEFF00', 0.55]} />
      <ambientLight intensity={0.35} />
      <directionalLight position={[-0.4, 0.8, 1]} intensity={1.7} />
      <group ref={group}>
        <mesh ref={mesh} geometry={paper.geo} material={paper.mat} frustumCulled={false} />
      </group>
      <points geometry={trail.geo} material={trail.mat} frustumCulled={false} />
    </>
  );
}

export default function PaperPlaneCanvas({ shot, onDone }) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance' }}
      camera={{ fov: 35, position: [0, 0, 1000], near: 10, far: 5000 }}
      onCreated={({ gl }) => gl.setClearColor(0x000000, 0)}
      style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 45 }}
      aria-hidden="true"
    >
      <Scene shot={shot} onDone={onDone} />
    </Canvas>
  );
}
