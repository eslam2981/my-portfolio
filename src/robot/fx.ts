/**
 * Soft, volumetric-looking effects for the robot (no hard polygon edges, no flat cards, no banding):
 *  - ScanBeam   : feathered light cone with a moving scan plane + drifting dust, aimed at a world point
 *  - ShockRing  : a real 3D torus ring (lit tube, expands + rises + fades)
 *  - HoverFx    : emitter thrust column + living light pool + contact shadow + falling motes
 * Everything is additive, depthWrite off, dithered, and fades on silhouettes (view-angle falloff).
 */
/** particle budget multiplier (the mobile light mode sets 0.5) */
export let FX_SCALE = 1;
export function setFxScale(v: number) {
  FX_SCALE = v;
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
  MeshStandardMaterial,
  PlaneGeometry,
  Points,
  ShaderMaterial,
  TorusGeometry,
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
  float along = clamp(vLocal.z, 0.0, 1.0);             // 0 at the eye, 1 at the target
  float facing = abs(dot(normalize(vN), normalize(vV)));
  float soft = pow(facing, 2.2);                        // feathered silhouette, no polygon edge
  float lenF = smoothstep(0.0, 0.10, along) * (1.0 - smoothstep(0.62, 1.0, along));
  float n = fbm(vec3(vLocal.xy * 3.0, along * 2.5 - uTime * 0.9));
  float haze = 0.10 + 0.16 * n;
  float d = (along - uSweep) / 0.035;
  float band = exp(-d * d) * 1.15 * uSweepOn;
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
void main(){ vec2 c = gl_PointCoord - 0.5; float r = dot(c, c) * 4.0; float a = exp(-r * 3.0) * vA * uOpacity;
  gl_FragColor = vec4(uColor * a, a); }`;

export class ScanBeam {
  readonly group = new Group();
  private cone: Mesh;
  private dust: Points;
  private mat: ShaderMaterial;
  private dmat: ShaderMaterial;
  constructor(color: Color) {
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
    this.group.scale.set(radius, radius, len);
    this.mat.uniforms.uOpacity.value = opacity;
    this.mat.uniforms.uTime.value = time;
    this.mat.uniforms.uSweep.value = sweep;
    this.dmat.uniforms.uOpacity.value = opacity;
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

/* ---------------------------------------------------------------- click ring: a real 3D torus (shock / pool) */
const ringVert = /* glsl */ `varying vec2 vUv; void main(){ vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
export class ShockRing {
  readonly mesh: Mesh;
  t = -1;
  size = 1;
  private mat: MeshStandardMaterial;
  private y0 = 0;
  constructor(color: Color) {
    // true 3D ring: a torus tube with real thickness, lit by the studio lights —
    // the tube's top catches light, its sides shade, and it foreshortens as it
    // expands, so it reads as a solid object in space, not a drawn ellipse
    const geo = new TorusGeometry(1, 0.05, 24, 96);
    this.mat = new MeshStandardMaterial({
      color: color.clone().multiplyScalar(0.85),
      emissive: color.clone(),
      emissiveIntensity: 0.9,
      metalness: 0.15,
      roughness: 0.35,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.mesh = new Mesh(geo, this.mat);
    this.mesh.rotation.x = -Math.PI / 2; // flat shockwave ring, expanding horizontally
    this.mesh.visible = false;
    this.mesh.renderOrder = 8;
    this.mesh.raycast = () => {};
  }
  fire(size: number) {
    this.t = 0;
    this.size = size;
    this.y0 = this.mesh.position.y;
    this.mesh.visible = true;
  }
  update(dt: number, time: number) {
    void time;
    if (this.t < 0) return;
    this.t += dt;
    const u = this.t / 0.9;
    if (u >= 1) {
      this.t = -1;
      this.mesh.visible = false;
      return;
    }
    const e = 1 - Math.pow(1 - u, 3); // easeOutCubic: fast launch, gentle settle
    this.mesh.scale.setScalar(this.size * (0.15 + 1.1 * e));
    this.mat.opacity = 1.15 * (1 - u) * (1 - u) * smoothstep01(u / 0.06);
    this.mat.emissiveIntensity = 0.9 + 0.9 * (1 - u);
    // rises gently as it expands — a volume travelling outward, not a decal
    this.mesh.position.y = this.y0 + 0.14 * this.size * e;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
const smoothstep01 = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/* ---------------------------------------------------------------- hover emitter */
const poolFrag = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity; uniform float uTime; uniform float uPulse; uniform float uHeight;
varying vec2 vUv;
${NOISE}
void main(){
  float d = length(vUv);
  float ang = atan(vUv.y, vUv.x);
  // breathing: the pool swells and dims with the hover — never a frozen blob
  float breathe = 1.0 + 0.10 * sin(uTime * 1.4) + 0.05 * sin(uTime * 2.7 + 1.3);
  // higher hover = wider, softer, dimmer pool; lower hover = tighter, brighter
  float spread = 7.0 - 3.5 * uHeight;
  float pool = exp(-d * d * spread) * 0.5;
  float ringR = 0.58 + 0.04 * sin(uTime * 1.1);
  float ring = exp(-pow((d - ringR) / 0.022, 2.0)) * 0.7;                   // thin holographic ring
  float ticks = smoothstep(0.55, 1.0, sin(ang * 36.0 + uTime * 0.8)) * exp(-pow((d - 0.7) / 0.018, 2.0)) * 0.55;
  float arcs = smoothstep(0.2, 0.9, sin(ang * 3.0 - uTime * 1.3)) * exp(-pow((d - 0.82) / 0.012, 2.0)) * 0.6;
  // faint ripples travelling outward across the pool
  float rip = 0.0;
  for (int k = 0; k < 2; k++) {
    float ph = fract(uTime * 0.22 + float(k) * 0.5);
    rip += exp(-pow((d - ph * 0.85) / 0.03, 2.0)) * (1.0 - ph) * 0.30;
  }
  float n = 0.75 + 0.25 * fbm(vec3(vUv * 3.0, uTime * 0.6));
  float heightFade = 1.0 - 0.40 * uHeight;
  float a = uOpacity * n * (pool * breathe * (1.0 + uPulse) + ring + ticks + arcs + rip) * (1.0 - smoothstep(0.85, 1.0, d)) * heightFade;
  gl_FragColor = vec4(uColor * a + dither(), a);
}`;
const thrustVert = /* glsl */ `
varying vec3 vLocal; varying vec3 vN; varying vec3 vV;
void main(){ vLocal = position; vec4 mv = modelViewMatrix * vec4(position,1.0); vV = -mv.xyz; vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`;
const thrustFrag = /* glsl */ `
uniform vec3 uColor; uniform float uOpacity; uniform float uTime; uniform float uPower;
varying vec3 vLocal; varying vec3 vN; varying vec3 vV;
${NOISE}
void main(){
  float along = clamp(-vLocal.y, 0.0, 1.0);                 // 0 at the emitter, 1 at the pool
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
  readonly pool: Mesh;
  /** soft contact shadow on the floor under the robot (dark, not a glow) */
  readonly shadow: Mesh;
  private poolMat: ShaderMaterial;
  private shadowMat: MeshBasicMaterial;
  private shadowTex: CanvasTexture;
  private thrust: Mesh;
  private thrustMat: ShaderMaterial;
  private motes: Points;
  private moteMat: ShaderMaterial;
  constructor(color: Color) {
    this.poolMat = new ShaderMaterial({
      uniforms: { uColor: { value: color.clone() }, uOpacity: { value: 1 }, uTime: { value: 0 }, uPulse: { value: 0 }, uHeight: { value: 0 } },
      vertexShader: ringVert,
      fragmentShader: poolFrag,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      toneMapped: false,
    });
    this.pool = new Mesh(new PlaneGeometry(2, 2), this.poolMat);
    this.pool.rotation.x = -Math.PI / 2 + 0.36;
    this.pool.renderOrder = 7;
    this.pool.raycast = () => {};
    // contact shadow: a soft dark ellipse, same tilt as the pool so they align.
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
    this.shadow.renderOrder = 6; // under the additive pool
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
   * emitter: world-ish position of the nozzle (in group parent space); groundY: y of the pool (parent space);
   * power 0..1 (thrust), ground 0..1 (pool visible), pulse: extra pool brightness, squash: pool scale factor.
   */
  update(time: number, emitter: Vector3, groundY: number, power: number, ground: number, pulse: number, poolScale: number, pxScale: number, boot = 1) {
    const h = Math.max(0.02, emitter.y - groundY);
    this.thrust.position.copy(emitter);
    this.thrust.scale.set(0.05 + 0.05 * power, h, 0.05 + 0.05 * power);
    this.thrustMat.uniforms.uTime.value = time;
    this.thrustMat.uniforms.uPower.value = power;
    this.thrustMat.uniforms.uOpacity.value = boot * (0.55 + 0.45 * ground);
    this.motes.position.copy(emitter);
    this.motes.scale.set(1, h, 1);
    this.moteMat.uniforms.uTime.value = time;
    this.moteMat.uniforms.uPower.value = power;
    this.moteMat.uniforms.uOpacity.value = boot * (0.5 + 0.5 * power);
    this.moteMat.uniforms.uSize.value = 14 * pxScale;
    this.pool.position.set(emitter.x, groundY, emitter.z);
    // hover height drives the whole floor system: higher hover = wider + dimmer pool,
    // larger + fainter shadow; lower hover = tighter + brighter pool, smaller + darker shadow
    const hn = Math.min(1, Math.max(0, h / (1.8 * poolScale)));
    const s = 0.32 * poolScale * (1 + 0.6 * (1 - ground)) * (1 + 0.45 * hn);
    this.pool.scale.setScalar(s);
    this.poolMat.uniforms.uTime.value = time;
    this.poolMat.uniforms.uOpacity.value = boot * ground * 0.95 * (1 - 0.35 * hn);
    this.poolMat.uniforms.uPulse.value = pulse;
    this.poolMat.uniforms.uHeight.value = hn;
    // contact shadow tracks the robot's sway (same x/z as the pool) and its height.
    // it is deliberately wider than the pool's bright core, so its dark rim reads
    // around the glow instead of hiding underneath it
    this.shadow.position.set(emitter.x, groundY + 0.002, emitter.z);
    this.shadow.scale.setScalar(0.42 * poolScale * (1 + 0.7 * hn));
    this.shadowMat.opacity = boot * ground * 0.55 * (1 - 0.55 * hn);
  }
  attach(parent: Object3D) {
    parent.add(this.group, this.pool, this.shadow);
  }
  set visible(v: boolean) {
    this.group.visible = v;
    this.pool.visible = v;
    this.shadow.visible = v;
  }
  dispose() {
    for (const m of [this.pool, this.thrust, this.shadow]) m.geometry.dispose();
    this.motes.geometry.dispose();
    this.poolMat.dispose();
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
  /** push the newest point (world), set strength 0..1, scale = width multiplier */
  update(p: Vector3, time: number, strength: number, scale: number) {
    this.hist.unshift({ p: p.clone(), t: time });
    while (this.hist.length > 2 && time - this.hist[this.hist.length - 1].t > this.life) this.hist.pop();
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
