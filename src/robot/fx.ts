/**
 * Soft, volumetric-looking effects for the robot (no hard polygon edges, no flat cards, no banding):
 *  - ScanBeam   : feathered light cone with a moving scan plane + drifting dust, aimed at a world point
 *  - HoverFx    : emitter thrust column + contact shadow + falling motes
 * Everything is additive, depthWrite off, dithered, and fades on silhouettes (view-angle falloff).
 */
/** particle budget multiplier (the mobile light mode sets 0.5) */
export let FX_SCALE = 1;
export function setFxScale(v: number) {
  FX_SCALE = v;
}
/** 0 = dark theme, 1 = light theme; driven by the curtain front so the
 * hover glow/shadow under the robot recolour with the robot itself. */
export let FX_THEME = 0;
export function setFxTheme(v: number) {
  FX_THEME = Math.max(0, Math.min(1, v));
}
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  ConeGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  Vector3,
  type Object3D,
} from 'three';

const NOISE = /* glsl */ `
float hash13(vec3 p){p=fract(p*0.1031);p+=dot(p,p.zyx+31.32);return fract((p.x+p.y)*p.z);}
float vnoise(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),f.x),mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),f.x),mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=0.5,s=0.0;for(int i=0;i<4;i++){s+=a*vnoise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=0.5;}return s;}
float dither(){return (hash13(vec3(gl_FragCoord.xy,1.0))-0.5)/255.0;}
`;

/* ---------------------------------------------------------------- scan beam */
const beamVert = /* glsl */ `
varying vec3 vLocal; varying vec3 vN; varying vec3 vV;
void main(){
  vLocal = position;
  vec4 mv = modelViewMatrix * vec4(position,1.0);
  vV = -mv.xyz; vN = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * mv;
}`;
const beamFrag = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity; uniform float uTime; uniform float uSweep; uniform float uSweepOn;
varying vec3 vLocal; varying vec3 vN; varying vec3 vV;
${NOISE}
void main(){
  float along = clamp(vLocal.z, 0.0, 1.0);             // 0 at the eye, 0.8 at the target, 1 past it
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float soft = pow(facing, 2.2);                        // feathered silhouette, no polygon edge
  // The cone geometry runs 25% past the scan point (see update()) and
  // the light dissolves across that overshoot, so the beam reaches the
  // lit text at full strength yet never ends in a visible cone base:
  // by the geometric rim the alpha is effectively zero.
  float dissolve = pow(1.0 - smoothstep(0.78, 1.0, along), 1.6);
  float lenF = smoothstep(0.0, 0.10, along) * dissolve;
  float n = fbm(vec3(vLocal.xy * 3.0, along * 2.5 - uTime * 0.9));
  float haze = 0.10 + 0.16 * n;
  float d = (along - uSweep) / 0.035;
  float band = exp(-d * d) * 1.15 * uSweepOn * (1.0 - smoothstep(0.80, 0.97, along));
  float core = exp(-pow(length(vLocal.xy) * 2.2, 2.0)) * 0.12;   // brighter axis
  float a = uOpacity * soft * lenF * (haze + band + core);
  gl_FragColor = vec4(uColor * a + dither(), a);
}`;
const dustVert = /* glsl */ `
uniform float uTime; uniform float uSize; attribute vec3 seed; varying float vA;
uniform float uSweep;
void main(){
  float along = fract(seed.z + uTime * (0.08 + 0.06 * seed.x));
  float ang = seed.y * 6.2831 + uTime * 0.4 * (seed.x - 0.5);
  float rr = sqrt(seed.x) * along * 0.92;
  vec3 p = vec3(cos(ang) * rr, sin(ang) * rr, along);
  vA = smoothstep(0.05, 0.2, along) * (1.0 - smoothstep(0.7, 1.0, along)) * (0.35 + 0.65 * exp(-pow((along - uSweep) / 0.06, 2.0)));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * (0.5 + seed.x) / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const dustFrag = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity; varying float vA;
void main(){ vec2 c = gl_PointCoord - 0.5; float r = dot(c, c) * 4.0;
  if (r > 1.0) discard;   // circular sprite: the square point quad must never show
  float a = exp(-r * 4.5) * (1.0 - smoothstep(0.55, 1.0, r)) * vA * uOpacity;
  gl_FragColor = vec4(uColor * a, a); }`;

export class ScanBeam {
  readonly group = new Group();
  private cone: Mesh;
  private dust: Points;
  private mat: ShaderMaterial;
  private dmat: ShaderMaterial;
  private baseColor: Color;
  constructor(color: Color) {
    this.baseColor = color.clone();
    const g = new ConeGeometry(1, 1, 64, 24, true);
    g.translate(0, -0.5, 0);
    g.rotateX(-Math.PI / 2); // apex at origin, axis +Z, base at z = 1
    this.mat = new ShaderMaterial({
      uniforms: { uColor: { value: color.clone() }, uOpacity: { value: 0 }, uTime: { value: 0 }, uSweep: { value: 0.5 }, uSweepOn: { value: 1 } },
      vertexShader: beamVert,
      fragmentShader: beamFrag,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      toneMapped: false,
    });
    this.cone = new Mesh(g, this.mat);
    this.cone.raycast = () => {};
    this.cone.renderOrder = 11;
    const N = Math.round(160 * FX_SCALE), seeds = new Float32Array(N * 3), pos = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) seeds[i] = Math.random();
    const dg = new BufferGeometry();
    dg.setAttribute('position', new BufferAttribute(pos, 3));
    dg.setAttribute('seed', new BufferAttribute(seeds, 3));
    this.dmat = new ShaderMaterial({
      uniforms: { uColor: { value: color.clone().multiplyScalar(1.6) }, uOpacity: { value: 0 }, uTime: { value: 0 }, uSize: { value: 26 }, uSweep: { value: 0.5 } },
      vertexShader: dustVert,
      fragmentShader: dustFrag,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
    });
    this.dust = new Points(dg, this.dmat);
    this.dust.scale.setScalar(0.8); // dust spans eye->target; the cone overshoots past it
    this.dust.frustumCulled = false;
    this.dust.raycast = () => {};
    this.dust.renderOrder = 12;
    this.group.add(this.cone, this.dust);
    this.group.visible = false;
  }
  /** from/to in the group's PARENT space; radius = half-width of the lit area at the target. */
  update(time: number, opacity: number, from: Vector3, to: Vector3, radius: number, sweep: number, pxScale = 1) {
    this.group.visible = opacity > 0.002;
    if (!this.group.visible) return;
    const len = Math.max(1e-3, from.distanceTo(to));
    this.group.position.copy(from);
    this.group.lookAt(to); // +Z toward the target... Object3D.lookAt points +Z for non-cameras
    // Overshoot the target by 25% so the shader can dissolve the beam
    // past the lit text instead of ending on the cone's base rim; the
    // radius is scaled to match, keeping the width at the target exact.
    this.group.scale.set(radius * 1.25, radius * 1.25, len * 1.25);
    // Deep, clearly visible lime on light (additive neon washes out
    // there); bright lime on dark exactly as before.
    const beamLight = new Color('#5c7a00');
    this.mat.uniforms.uColor.value.copy(this.baseColor).lerp(beamLight, FX_THEME);
    this.dmat.uniforms.uColor.value.copy(this.baseColor).multiplyScalar(1.6).lerp(beamLight, FX_THEME);
    this.mat.uniforms.uOpacity.value = Math.min(1, opacity * (1 + 0.7 * FX_THEME));
    this.mat.uniforms.uTime.value = time;
    this.mat.uniforms.uSweep.value = sweep * 0.8; // sweep 1 = the target, at along = 0.8
    this.dmat.uniforms.uOpacity.value = Math.min(1, opacity * (1 + 0.7 * FX_THEME));
    this.dmat.uniforms.uTime.value = time;
    this.dmat.uniforms.uSweep.value = sweep;
    this.dmat.uniforms.uSize.value = 22 * pxScale;
  }
  dispose() {
    this.cone.geometry.dispose();
    this.mat.dispose();
    this.dust.geometry.dispose();
    this.dmat.dispose();
  }
}


/* ---------------------------------------------------------------- hover emitter */
const thrustVert = /* glsl */ `
varying vec3 vLocal; varying vec3 vN; varying vec3 vV;
void main(){ vLocal = position; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`;
const thrustFrag = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity; uniform float uTime; uniform float uPower;
varying vec3 vLocal; varying vec3 vN; varying vec3 vV;
${NOISE}
void main(){
  float along = clamp(-vLocal.y, 0.0, 1.0);                 // 0 at the emitter, 1 at the ground
  float facing = pow(abs(dot(normalize(vN), normalize(vV))), 2.4);
  float n = fbm(vec3(vLocal.x * 7.0, vLocal.y * 5.0 + uTime * 3.2, vLocal.z * 7.0));   // shimmering heat flow
  float fall = (1.0 - smoothstep(0.0, 1.0, along)) * smoothstep(0.0, 0.05, along);
  float a = uOpacity * facing * fall * (0.18 + 0.5 * n) * (0.6 + 0.6 * uPower);
  gl_FragColor = vec4(uColor * a + dither(), a);
}`;
const moteVert = /* glsl */ `
uniform float uTime; uniform float uSize; uniform float uPower; attribute vec3 seed; varying float vA;
void main(){
  float life = fract(seed.z + uTime * (0.45 + 0.4 * seed.x) * (0.7 + 0.6 * uPower));
  float ang = seed.y * 6.2831;
  float r = 0.03 + life * (0.18 + 0.2 * seed.x);
  vec3 p = vec3(cos(ang) * r, -life * (0.95 + 0.3 * seed.y), sin(ang) * r);
  vA = smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.55, 1.0, life));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = uSize * (0.4 + seed.x) / -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

export class HoverFx {
  readonly group = new Group();
  /** soft contact shadow on the floor under the robot (dark, not a glow) */
  readonly shadow: Mesh;
  private shadowMat: MeshBasicMaterial;
  private shadowTex: CanvasTexture;
  private thrust: Mesh;
  private thrustMat: ShaderMaterial;
  private motes: Points;
  private moteMat: ShaderMaterial;
  private baseColor: Color;
  private lightColor = new Color('#4d6b00');
  constructor(color: Color) {
    this.baseColor = color.clone();
    // contact shadow: a soft dark ellipse under the robot.
    // higher hover = larger + softer + fainter; lower hover = tighter + darker.
    const sc = document.createElement('canvas');
    sc.width = sc.height = 256;
    const sg = sc.getContext('2d')!;
    const grad = sg.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgba(0,0,0,0.85)');
    grad.addColorStop(0.55, 'rgba(0,0,0,0.35)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    sg.fillStyle = grad;
    sg.fillRect(0, 0, 256, 256);
    this.shadowTex = new CanvasTexture(sc);
    this.shadowMat = new MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0 });
    this.shadow = new Mesh(new PlaneGeometry(2, 2), this.shadowMat);
    this.shadow.rotation.x = -Math.PI / 2 + 0.36;
    this.shadow.renderOrder = 6;
    this.shadow.raycast = () => {};
    const cg = new ConeGeometry(1, 1, 48, 16, true);
    cg.translate(0, -0.5, 0); // apex at y = 0, widening down to y = -1
    this.thrustMat = new ShaderMaterial({
      uniforms: { uColor: { value: color.clone() }, uOpacity: { value: 1 }, uTime: { value: 0 }, uPower: { value: 0 } },
      vertexShader: thrustVert,
      fragmentShader: thrustFrag,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      toneMapped: false,
    });
    this.thrust = new Mesh(cg, this.thrustMat);
    this.thrust.renderOrder = 7;
    this.thrust.raycast = () => {};
    const N = Math.round(70 * FX_SCALE), seeds = new Float32Array(N * 3);
    for (let i = 0; i < N * 3; i++) seeds[i] = Math.random();
    const mg = new BufferGeometry();
    mg.setAttribute('position', new BufferAttribute(new Float32Array(N * 3), 3));
    mg.setAttribute('seed', new BufferAttribute(seeds, 3));
    this.moteMat = new ShaderMaterial({
      uniforms: { uColor: { value: color.clone().multiplyScalar(1.4) }, uOpacity: { value: 1 }, uTime: { value: 0 }, uSize: { value: 16 }, uPower: { value: 0 } },
      vertexShader: moteVert,
      fragmentShader: dustFrag,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      toneMapped: false,
    });
    this.motes = new Points(mg, this.moteMat);
    this.motes.frustumCulled = false;
    this.motes.raycast = () => {};
    this.motes.renderOrder = 7;
    this.group.add(this.thrust, this.motes);
  }
  /**
   * emitter: world-ish position of the nozzle (in group parent space); groundY: y of the ground (parent space);
   * power 0..1 (thrust), ground 0..1 (ground contact), pulse: retained for call-site compatibility, groundScale: shadow scale factor.
   */
  update(time: number, emitter: Vector3, groundY: number, power: number, ground: number, pulse: number, groundScale: number, pxScale: number, boot = 1) {
    void pulse;
    const h = Math.max(0.02, emitter.y - groundY);
    this.thrust.position.copy(emitter);
    this.thrust.scale.set(0.05 + 0.05 * power, h, 0.05 + 0.05 * power);
    this.thrustMat.uniforms.uTime.value = time;
    this.thrustMat.uniforms.uPower.value = power;
    // On the bright cyclorama additive neon reads as a smear: deepen
    // the lime and ease the glow/shadow down as the theme lightens.
    this.thrustMat.uniforms.uColor.value.copy(this.baseColor).lerp(this.lightColor, FX_THEME);
    this.moteMat.uniforms.uColor.value.copy(this.baseColor).multiplyScalar(1.4).lerp(this.lightColor, FX_THEME);
    this.thrustMat.uniforms.uOpacity.value = boot * (0.55 + 0.45 * ground) * (1 - 0.55 * FX_THEME);
    this.motes.position.copy(emitter);
    this.motes.scale.set(1, h, 1);
    this.moteMat.uniforms.uTime.value = time;
    this.moteMat.uniforms.uPower.value = power;
    this.moteMat.uniforms.uOpacity.value = boot * (0.5 + 0.5 * power) * (1 - 0.6 * FX_THEME);
    this.moteMat.uniforms.uSize.value = 14 * pxScale;
    const hn = Math.min(1, Math.max(0, h / (1.8 * groundScale)));
    // contact shadow tracks the robot's sway and hover height
    this.shadow.position.set(emitter.x, groundY + 0.002, emitter.z);
    this.shadow.scale.setScalar(0.42 * groundScale * (1 + 0.7 * hn));
    this.shadowMat.opacity = boot * ground * 0.55 * (1 - 0.55 * hn) * (1 - 0.45 * FX_THEME);
  }
  attach(parent: Object3D) {
    parent.add(this.group, this.shadow);
  }
  set visible(v: boolean) {
    this.group.visible = v;
    this.shadow.visible = v;
  }
  dispose() {
    for (const m of [this.thrust, this.shadow]) m.geometry.dispose();
    this.motes.geometry.dispose();
    this.shadowMat.dispose();
    this.shadowTex.dispose();
    this.thrustMat.dispose();
    this.moteMat.dispose();
  }
}

export const _v = new Vector3();

/* ---------------------------------------------------------------- soft light ribbon (trails) */
const ribVert = /* glsl */ `
attribute float aSide; attribute float aU; varying float vSide; varying float vU;
void main(){ vSide = aSide; vU = aU; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const ribFrag = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity; varying float vSide; varying float vU;
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){
  float across = exp(-vSide * vSide * 3.2);                 // gaussian cross-section, no hard border
  float core = exp(-vSide * vSide * 28.0) * 0.8;            // thin hot core
  float along = pow(1.0 - vU, 1.6) * smoothstep(0.0, 0.04, vU);
  float a = uOpacity * along * (across * 0.55 + core);
  a += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(uColor * a, a);
}`;
/** Camera-facing ribbon through a history of world points (head = newest). */
export class Ribbon {
  readonly mesh: Mesh;
  readonly n: number;
  private pos: Float32Array;
  private mat: ShaderMaterial;
  private hist: { p: Vector3; t: number }[] = [];
  private tmp = new Vector3();
  private side = new Vector3();
  constructor(color: Color, n = 40, public widthHead = 0.2, public widthTail = 0.02, public life = 0.34) {
    this.n = n;
    const g = new BufferGeometry();
    this.pos = new Float32Array(n * 2 * 3);
    const side = new Float32Array(n * 2), u = new Float32Array(n * 2), idx: number[] = [];
    for (let i = 0; i < n; i++) {
      side[i * 2] = -1;
      side[i * 2 + 1] = 1;
      u[i * 2] = u[i * 2 + 1] = i / (n - 1);
      if (i < n - 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    g.setAttribute('position', new BufferAttribute(this.pos, 3));
    g.setAttribute('aSide', new BufferAttribute(side, 1));
    g.setAttribute('aU', new BufferAttribute(u, 1));
    g.setIndex(idx);
    this.mat = new ShaderMaterial({
      uniforms: { uColor: { value: color.clone().multiplyScalar(1.5) }, uOpacity: { value: 0 } },
      vertexShader: ribVert,
      fragmentShader: ribFrag,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      toneMapped: false,
    });
    this.mesh = new Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 9;
    this.mesh.raycast = () => {};
    this.mesh.visible = false;
  }
  reset() {
    this.hist.length = 0;
  }
  private pool: { p: Vector3; t: number }[] = [];
  /** push the newest point (world), set strength 0..1, scale = width multiplier */
  update(p: Vector3, time: number, strength: number, scale: number) {
    // pooled history points: zero allocation in the render loop
    const entry = this.pool.pop() ?? { p: new Vector3(), t: 0 };
    entry.p.copy(p);
    entry.t = time;
    this.hist.unshift(entry);
    while (this.hist.length > 2 && time - this.hist[this.hist.length - 1].t > this.life) {
      this.pool.push(this.hist.pop()!);
    }
    const h = this.hist;
    let total = 0;
    for (let i = 1; i < h.length; i++) total += h[i].p.distanceTo(h[i - 1].p);
    this.mesh.visible = strength > 0.01 && total > 0.02 * scale && h.length > 2;
    if (!this.mesh.visible) return;
    this.mat.uniforms.uOpacity.value = strength;
    let seg = 1, acc = 0;
    for (let i = 0; i < this.n; i++) {
      const target = (i / (this.n - 1)) * total;
      while (seg < h.length - 1 && acc + h[seg].p.distanceTo(h[seg - 1].p) < target) {
        acc += h[seg].p.distanceTo(h[seg - 1].p);
        seg++;
      }
      const a = h[seg - 1].p, b = h[seg].p, l = a.distanceTo(b);
      const u = l > 1e-6 ? Math.min(1, Math.max(0, (target - acc) / l)) : 0;
      this.tmp.lerpVectors(a, b, u);
      // side vector: perpendicular to the path, in the screen plane
      this.side.subVectors(a, b);
      this.side.set(-this.side.y, this.side.x, 0);
      if (this.side.lengthSq() < 1e-10) this.side.set(0, 1, 0);
      this.side.normalize();
      const f = i / (this.n - 1);
      const w = (this.widthHead * (1 - f) + this.widthTail * f) * scale * 0.5;
      this.pos.set([this.tmp.x - this.side.x * w, this.tmp.y - this.side.y * w, this.tmp.z], i * 6);
      this.pos.set([this.tmp.x + this.side.x * w, this.tmp.y + this.side.y * w, this.tmp.z], i * 6 + 3);
    }
    (this.mesh.geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
