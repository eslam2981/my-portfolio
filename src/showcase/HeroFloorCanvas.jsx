import { useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, Plane, PlaneGeometry, Raycaster, ShaderMaterial, Vector2, Vector3 } from 'three';
import { robotApi } from './robotBus';
import { damp } from './shared';

/**
 * Hero backdrop: a perspective grid floor that fades into the page background, a few hundred slow dust
 * motes, a faint lime light pool + soft shadow under the robot (it reads the robot's live screen box)
 * and a gentle highlight where the pointer falls on the floor. One full-screen-ish shader + one points
 * draw call; paused when the hero is off screen.
 */
const floorVert = /* glsl */ `
  varying vec3 vW;
  void main() {
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }
`;
const floorFrag = /* glsl */ `
  uniform vec3 uLine;
  uniform vec3 uLime;
  uniform vec2 uRobot;     // robot light pool centre on the floor (xz)
  uniform float uRobotI;   // pool intensity (0 = robot away / high up)
  uniform vec2 uPtr;       // pointer on the floor
  uniform float uPtrI;
  uniform float uTime;
  varying vec3 vW;
  float grid(vec2 p, float s) {
    vec2 g = p / s;
    vec2 d = abs(fract(g - 0.5) - 0.5) / fwidth(g);
    return 1.0 - min(min(d.x, d.y), 1.0);
  }
  void main() {
    vec2 p = vW.xz;
    float dist = length(p - vec2(0.0, 2.0));
    float fade = smoothstep(18.0, 3.0, -vW.z + 2.0) * smoothstep(14.0, 4.0, abs(vW.x));
    float minor = grid(p, 0.5) * 0.5;
    float major = grid(p, 2.0);
    float lines = max(minor, major);
    float pr = length(p - uRobot);
    float pool = exp(-pr * pr * 0.9) * uRobotI;
    float shadow = exp(-pr * pr * 5.0) * uRobotI;
    float pp = length(p - uPtr);
    float ptr = exp(-pp * pp * 1.4) * uPtrI;
    // slow scan line travelling toward the viewer
    float scan = exp(-pow(fract(uTime * 0.045) * 20.0 - (-vW.z + 2.0), 2.0) * 0.6) * 0.35;
    vec3 col = uLine * lines * (0.55 + scan) + uLime * lines * (pool * 1.6 + ptr * 0.9) + uLime * pool * 0.05;
    float a = lines * (0.6 + pool * 0.9 + ptr * 0.6 + scan * 0.4) + pool * 0.05;
    float haze = smoothstep(16.0, 6.0, -vW.z + 2.0) * smoothstep(2.0, 10.0, -vW.z + 2.0) * 0.035;
    col += uLine * haze; a += haze;
    a *= fade * (1.0 - shadow * 0.55);
    gl_FragColor = vec4(col, clamp(a, 0.0, 1.0));
  }
`;

const dustVert = /* glsl */ `
  attribute float aSeed;
  uniform float uTime;
  uniform float uPx;
  varying float vA;
  varying float vLime;
  void main() {
    vec3 p = position;
    float t = uTime * (0.05 + aSeed * 0.06);
    p.y = mod(p.y + t, 4.2) - 0.3;
    p.x += sin(uTime * 0.2 + aSeed * 40.0) * 0.12;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (1.4 + aSeed * 2.2) * uPx * (6.0 / -mv.z);
    float edge = smoothstep(-0.3, 0.4, p.y) * smoothstep(3.9, 3.0, p.y);
    vA = edge * (0.25 + 0.55 * fract(aSeed * 13.7)) * (0.6 + 0.4 * sin(uTime * (0.6 + aSeed) + aSeed * 20.0));
    vLime = step(0.82, fract(aSeed * 7.3));
  }
`;
const dustFrag = /* glsl */ `
  uniform vec3 uLime;
  varying float vA;
  varying float vLime;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    float s = smoothstep(0.5, 0.0, d);
    vec3 c = mix(vec3(0.62, 0.68, 0.78), uLime, vLime);
    gl_FragColor = vec4(c, s * vA * 0.55);
  }
`;

function Scene({ hostRef, lite, reduced }) {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const floor = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: floorVert,
        fragmentShader: floorFrag,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uLine: { value: new Color('#8a96a8') },
          uLime: { value: new Color('#CEFF00') },
          uRobot: { value: new Vector2(0, 0) },
          uRobotI: { value: 0 },
          uPtr: { value: new Vector2(0, 0) },
          uPtrI: { value: 0 },
          uTime: { value: 0 },
        },
      }),
    [],
  );
  const floorGeo = useMemo(() => new PlaneGeometry(40, 30).rotateX(-Math.PI / 2).translate(0, 0, -10), []);
  const dust = useMemo(() => {
    const n = lite ? 160 : 420;
    const g = new BufferGeometry();
    const p = new Float32Array(n * 3);
    const s = new Float32Array(n);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < n; i++) {
      p[i * 3] = (rnd() - 0.5) * 16;
      p[i * 3 + 1] = rnd() * 4.2 - 0.3;
      p[i * 3 + 2] = -rnd() * 12 + 2.5;
      s[i] = rnd();
    }
    g.setAttribute('position', new BufferAttribute(p, 3));
    g.setAttribute('aSeed', new BufferAttribute(s, 1));
    const m = new ShaderMaterial({
      vertexShader: dustVert,
      fragmentShader: dustFrag,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uPx: { value: 1 }, uLime: { value: new Color('#CEFF00') } },
    });
    return { g, m };
  }, [lite]);
  useEffect(
    () => () => {
      floor.dispose();
      floorGeo.dispose();
      dust.g.dispose();
      dust.m.dispose();
    },
    [floor, floorGeo, dust],
  );

  const st = useRef({ px: 0, py: 0, ptr: null, cx: 0, cy: 0, robot: new Vector2(), robotI: 0, ptrW: new Vector2(), ptrI: 0, t: 0 });
  const ray = useMemo(() => new Raycaster(), []);
  const plane = useMemo(() => new Plane(new Vector3(0, 1, 0), 0), []);
  const hit = useMemo(() => new Vector3(), []);
  const ndc = useMemo(() => new Vector2(), []);

  useEffect(() => {
    if (lite) return;
    const move = (e) => {
      if (e.pointerType === 'touch') return;
      const r = hostRef.current?.getBoundingClientRect();
      if (!r) return;
      st.current.px = ((e.clientX - r.left) / r.width) * 2 - 1;
      st.current.py = ((e.clientY - r.top) / r.height) * 2 - 1;
      st.current.ptr = [e.clientX - r.left, e.clientY - r.top];
    };
    const leave = () => (st.current.ptr = null);
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
    };
  }, [hostRef, lite]);

  // screen px (canvas-local) → floor point
  const toFloor = (x, y) => {
    ndc.set((x / size.width) * 2 - 1, -(y / size.height) * 2 + 1);
    ray.setFromCamera(ndc, camera);
    return ray.ray.intersectPlane(plane, hit);
  };

  useFrame((_, dtRaw) => {
    const dt = Math.min(dtRaw, 1 / 30);
    const s = st.current;
    if (!reduced) s.t += dt;
    // camera parallax
    s.cx = damp(s.cx, reduced ? 0 : s.px * 0.28, 2.5, dt);
    s.cy = damp(s.cy, reduced ? 0 : -s.py * 0.1, 2.5, dt);
    camera.position.set(s.cx, 1.55 + s.cy, 6.5);
    camera.lookAt(s.cx * 0.4, 0.75, 0);

    // robot light pool: under the robot's emitter, softer the higher it floats
    let targetI = 0;
    const api = robotApi.current;
    const host = hostRef.current;
    if (api && host) {
      const b = api.box();
      const r = host.getBoundingClientRect();
      if (b.visible) {
        const cx = b.x + b.w / 2 - r.left;
        const by = b.y + b.h - r.top;
        const onFloor = toFloor(cx, by + b.h * 0.12);
        if (onFloor && onFloor.z > -1.5) {
          s.robot.set(onFloor.x, onFloor.z);
          targetI = 1;
        } else {
          // above the horizon line: project down to the z = -1.5 strip, fading with height
          const far = toFloor(cx, size.height * 0.98);
          if (far) s.robot.set(far.x * 0.6, -1.5);
          targetI = 0.45;
        }
      }
    }
    s.robotI = damp(s.robotI, targetI, 3, dt);
    let ptrT = 0;
    if (s.ptr) {
      const f = toFloor(s.ptr[0], s.ptr[1]);
      if (f) {
        s.ptrW.set(damp(s.ptrW.x, f.x, 8, dt), damp(s.ptrW.y, f.z, 8, dt));
        ptrT = 1;
      }
    }
    s.ptrI = damp(s.ptrI, ptrT, 4, dt);

    const u = floor.uniforms;
    u.uTime.value = s.t;
    u.uRobot.value.copy(s.robot);
    u.uRobotI.value = s.robotI;
    u.uPtr.value.copy(s.ptrW);
    u.uPtrI.value = s.ptrI * 0.8;
    dust.m.uniforms.uTime.value = s.t;
    dust.m.uniforms.uPx.value = dpr;
  });

  return (
    <>
      <mesh geometry={floorGeo} material={floor} />
      <points geometry={dust.g} material={dust.m} />
    </>
  );
}

export default function HeroFloorCanvas({ hostRef, visible, lite, reduced, onReady }) {
  return (
    <Canvas
      frameloop={visible ? (reduced ? 'demand' : 'always') : 'never'}
      dpr={lite ? [1, 1.25] : [1, 1.5]}
      gl={{ alpha: true, antialias: false, powerPreference: 'high-performance' }}
      camera={{ fov: 38, position: [0, 1.55, 6.5], near: 0.1, far: 40 }}
      onCreated={({ gl }) => {
        gl.setClearColor(0x000000, 0);
        requestAnimationFrame(() => onReady?.());
      }}
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
      aria-hidden="true"
    >
      <Scene hostRef={hostRef} lite={lite} reduced={reduced} />
    </Canvas>
  );
}
