import {
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  Color,
  CylinderGeometry,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  TextureLoader,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ACCENT } from './shared';

/**
 * The procedural laptop (extracted from the 3d-showcase DeviceCanvas work, refactored as a
 * plain model factory for the studio desk — no React, no canvas of its own).
 * Same material language as the robot: satin titanium unibody (#8C929B), graphite details
 * (#30343B), black-glass display with a real env reflection layer.
 * Details: thin bezels + camera, hinge barrel, speaker grilles, side ports, rubber feet,
 * power LED, individual keycaps with lime backlit legends, trackpad, soft contact shadow.
 * The display shows a browser window (address bar with the project's real domain) and the
 * live project's screenshot.
 * Units: laptop width 1.6. Origin: hinge line, centre.
 */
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
  LID_OPEN: 1.9, // ≈108°
  YAW0: -0.36,
  ROOT_Z: -1.08 / 2 + 0.06,
  FOV: 24,
  CAM: [0, 1.2, 4.0],
  LOOK: [0, 0.43, 0.02],
};

const { W, D, T, LT, LH, SW, SH, CHIN } = LAPTOP;
const BAR = 0.062; // browser address bar height on screen

function radialTexture(stops, size = 128) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const h = size / 2;
  const grd = g.createRadialGradient(h, h, 0, h, h, h);
  stops.forEach(([o, col]) => grd.addColorStop(o, col));
  g.fillStyle = grd;
  g.fillRect(0, 0, size, size);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

function browserBarTexture(domain) {
  const w = 1024;
  const h = Math.round((w * BAR) / SW);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.fillStyle = '#15181e';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,255,255,0.06)';
  g.fillRect(0, h - 1, w, 1);
  const cy = h / 2;
  ['#ff5f57', '#febc2e', '#28c840'].forEach((col, i) => {
    g.beginPath();
    g.arc(18 + i * 15, cy, 4.6, 0, Math.PI * 2);
    g.fillStyle = col;
    g.globalAlpha = 0.85;
    g.fill();
  });
  g.globalAlpha = 1;
  const px = 92;
  const pw = w - px - 70;
  const ph = h - 14;
  g.fillStyle = '#0b0d11';
  g.beginPath();
  g.roundRect(px, (h - ph) / 2, pw, ph, ph / 2);
  g.fill();
  g.strokeStyle = 'rgba(206,255,0,0.22)';
  g.lineWidth = 1;
  g.stroke();
  g.strokeStyle = '#CEFF00';
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(px + 18, cy - 1.5, 3.2, Math.PI, 0);
  g.stroke();
  g.fillStyle = '#CEFF00';
  g.fillRect(px + 13.5, cy - 1, 9, 7);
  g.font = '500 15px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  g.textBaseline = 'middle';
  g.fillStyle = '#8e96a7';
  g.fillText('https://', px + 32, cy + 0.5);
  const pre = g.measureText('https://').width;
  g.fillStyle = '#e8ecf3';
  g.fillText(domain || '', px + 32 + pre, cy + 0.5);
  g.fillStyle = '#CEFF00';
  g.beginPath();
  g.arc(w - 40, cy, 4, 0, Math.PI * 2);
  g.fill();
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const ROWS = [
  { u: Array(14).fill(1), d: 0.05 },
  { u: [...Array(13).fill(1), 2] },
  { u: [1.5, ...Array(12).fill(1), 1.5] },
  { u: [1.8, ...Array(11).fill(1), 2.2] },
  { u: [2.3, ...Array(10).fill(1), 2.7] },
  { u: [1, 1, 1.25, 6.2, 1.25, 1, 1, 1] },
];

export function buildLaptop(shotTex, domain) {
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const body = keep(new MeshPhysicalMaterial({ color: new Color('#8c929b'), metalness: 0.74, roughness: 0.38, envMapIntensity: 0.68, clearcoat: 0.3, clearcoatRoughness: 0.3 }));
  const graphite = keep(new MeshPhysicalMaterial({ color: new Color('#30343b'), metalness: 0.45, roughness: 0.5, envMapIntensity: 0.7 }));
  const rubber = keep(new MeshStandardMaterial({ color: new Color('#0c0d10'), roughness: 0.95, metalness: 0 }));
  const well = keep(new MeshStandardMaterial({ color: new Color('#0f1115'), roughness: 0.82, metalness: 0.1, emissive: new Color(ACCENT), emissiveIntensity: 0.02 }));
  const keyMat = keep(new MeshPhysicalMaterial({ color: new Color('#1b1e23'), metalness: 0.1, roughness: 0.52, envMapIntensity: 0.55, clearcoat: 0.12 }));
  const legendMat = keep(new MeshBasicMaterial({ color: new Color('#ffffff'), transparent: true, opacity: 0.9, blending: AdditiveBlending, depthWrite: false, toneMapped: false }));
  const pad = keep(new MeshPhysicalMaterial({ color: new Color('#7d838c'), metalness: 0.6, roughness: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.18, envMapIntensity: 0.75 }));
  const bezel = keep(new MeshPhysicalMaterial({ color: new Color('#030405'), metalness: 0, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 0.5 }));
  const shotMat = keep(new MeshBasicMaterial({ map: shotTex, toneMapped: false, color: new Color(0.95, 0.95, 0.95) }));
  const barTex = keep(browserBarTexture(domain));
  const barMat = keep(new MeshBasicMaterial({ map: barTex, toneMapped: false }));
  const glassMat = keep(new MeshPhysicalMaterial({ color: new Color('#000000'), metalness: 0, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.6, transparent: true, opacity: 1, blending: AdditiveBlending, depthWrite: false }));
  const camMat = keep(new MeshPhysicalMaterial({ color: new Color('#0b0f16'), metalness: 0.2, roughness: 0.1, clearcoat: 1, envMapIntensity: 1.2 }));
  const ledMat = keep(new MeshBasicMaterial({ color: new Color(ACCENT), toneMapped: false }));
  const grilleMat = keep(new MeshBasicMaterial({ color: new Color('#16181c') }));
  const shadowTex = keep(radialTexture([[0, 'rgba(0,0,0,0.88)'], [0.45, 'rgba(0,0,0,0.45)'], [1, 'rgba(0,0,0,0)']]));
  const glowTex = keep(radialTexture([[0, 'rgba(206,255,0,0.55)'], [0.5, 'rgba(206,255,0,0.12)'], [1, 'rgba(206,255,0,0)']]));
  const spillTex = keep(radialTexture([[0, 'rgba(206,255,0,0.5)'], [0.6, 'rgba(206,255,0,0.08)'], [1, 'rgba(206,255,0,0)']], 64));

  const root = new Object3D();
  const interior = []; // keyboard deck + trackpad: hidden while the lid is closed (saves draw calls)
  const geo = (g) => keep(g);
  const mesh = (g, m, pos, rot) => {
    const o = new Mesh(g, m);
    if (pos) o.position.set(...pos);
    if (rot) o.rotation.set(...rot);
    return o;
  };

  // ---- base ----
  root.add(mesh(geo(new RoundedBoxGeometry(W, T, D, 6, 0.02)), body, [0, T / 2, D / 2]));
  root.add(mesh(geo(new RoundedBoxGeometry(W - 0.012, 0.0016, D - 0.012, 3, 0.0008)), keep(new MeshPhysicalMaterial({ color: new Color('#c7ccd3'), metalness: 0.9, roughness: 0.18, envMapIntensity: 1.1 })), [0, T + 0.0002, D / 2]));
  // rubber feet + side ports merged into one mesh each (draw-call budget: 5 laptops on one desk).
  // mergeGeometries needs compatible attributes: normalize everything to non-indexed first
  // (RoundedBoxGeometry is non-indexed, CylinderGeometry is indexed).
  const deindex = (g) => {
    if (!g.index) return g;
    const ng = g.toNonIndexed();
    g.dispose();
    return ng;
  };
  const footGeos = [[-0.66, 0.1], [0.66, 0.1], [-0.66, D - 0.1], [0.66, D - 0.1]].map(([x, z]) => {
    const g = new CylinderGeometry(0.03, 0.03, 0.008, 20);
    g.translate(x, -0.003, z);
    return deindex(g);
  });
  root.add(mesh(geo(mergeGeometries(footGeos)), rubber));
  footGeos.forEach((g) => g.dispose());
  const portGeos = [0.26, 0.34].map((z) => {
    const g = new RoundedBoxGeometry(0.004, 0.012, 0.05, 2, 0.003);
    g.translate(-W / 2 - 0.0005, T * 0.5, z);
    return deindex(g);
  });
  const portR = new RoundedBoxGeometry(0.004, 0.012, 0.05, 2, 0.003);
  portR.translate(W / 2 + 0.0005, T * 0.5, 0.3);
  portGeos.push(deindex(portR));
  const audio = new CylinderGeometry(0.0065, 0.0065, 0.004, 14);
  audio.rotateZ(Math.PI / 2);
  audio.translate(W / 2 + 0.0005, T * 0.5, 0.42);
  portGeos.push(deindex(audio));
  root.add(mesh(geo(mergeGeometries(portGeos)), rubber));
  portGeos.forEach((g) => g.dispose());
  root.add(mesh(geo(new CircleGeometry(0.004, 14)), ledMat, [0.58, T * 0.5, D + 0.0012]));
  root.add(mesh(geo(new PlaneGeometry(0.3, 0.004)), graphite, [0, T * 0.55, D + 0.0003]));

  // keyboard well
  const wellZ0 = 0.085;
  const wellZ1 = 0.615;
  const wellMesh = mesh(geo(new PlaneGeometry(1.372, wellZ1 - wellZ0)), well, [0, T + 0.0006, (wellZ0 + wellZ1) / 2], [-Math.PI / 2, 0, 0]);
  root.add(wellMesh);
  interior.push(wellMesh);
  const dot = geo(new CircleGeometry(0.0042, 8));
  const grille = [];
  for (const sx of [-1, 1])
    for (let r = 0; r < 26; r++)
      for (let c = 0; c < 3; c++) grille.push([sx * (0.745 - c * 0.014 - (r % 2) * 0.007), wellZ0 + 0.015 + r * 0.019]);
  const gr = new InstancedMesh(dot, grilleMat, grille.length);
  const tmp = new Object3D();
  grille.forEach(([x, z], i) => {
    tmp.position.set(x, T + 0.0007, z);
    tmp.rotation.set(-Math.PI / 2, 0, 0);
    tmp.scale.set(1, 1, 1);
    tmp.updateMatrix();
    gr.setMatrixAt(i, tmp.matrix);
  });
  root.add(gr);
  interior.push(gr);

  // keycaps + backlit legends (instanced)
  const capGeo = geo(new RoundedBoxGeometry(1, 0.012, 1, 2, 0.004));
  const legendGeo = geo(new PlaneGeometry(1, 1));
  const caps = [];
  const gap = 0.013;
  let z = 0.12;
  ROWS.forEach((row, ri) => {
    const sum = row.u.reduce((a, b) => a + b, 0);
    const unit = (1.36 - gap * (row.u.length - 1)) / sum;
    const depth = row.d ?? 0.078;
    let x = -0.68;
    row.u.forEach((u) => {
      const w = u * unit;
      caps.push([x + w / 2, z, w, depth, u]);
      x += w + gap;
    });
    z += (ri === 0 ? 0.05 : 0.078) + gap + (ri === 0 ? 0.006 : 0);
  });
  const keys = new InstancedMesh(capGeo, keyMat, caps.length);
  const legends = new InstancedMesh(legendGeo, legendMat, caps.length);
  const keyPos = [];
  caps.forEach(([x, kz, w, d, u], i) => {
    const cz = kz + d / 2 - 0.04;
    tmp.rotation.set(0, 0, 0);
    tmp.position.set(x, T + 0.0065, cz);
    tmp.scale.set(w, 1, d);
    tmp.updateMatrix();
    keys.setMatrixAt(i, tmp.matrix);
    const lw = u > 1.6 ? Math.min(w * 0.4, 0.06) : 0.014;
    tmp.position.set(u > 1.6 ? x : x - w * 0.18, T + 0.0128, cz - d * 0.16);
    tmp.rotation.set(-Math.PI / 2, 0, 0);
    tmp.scale.set(lw, u > 1.6 ? 0.004 : 0.012, 1);
    tmp.updateMatrix();
    legends.setMatrixAt(i, tmp.matrix);
    legends.setColorAt(i, new Color(ACCENT).multiplyScalar(0.12));
    keyPos.push([x, cz]);
  });
  keys.instanceMatrix.needsUpdate = true;
  legends.instanceMatrix.needsUpdate = true;
  root.add(keys);
  root.add(legends);
  interior.push(keys, legends);
  const spill = mesh(geo(new PlaneGeometry(1.5, 0.62)), keep(new MeshBasicMaterial({ map: spillTex, transparent: true, opacity: 0.05, blending: AdditiveBlending, depthWrite: false, toneMapped: false })), [0, T + 0.0009, (wellZ0 + wellZ1) / 2], [-Math.PI / 2, 0, 0]);
  root.add(spill);
  interior.push(spill);

  // trackpad (with a machined rim)
  const padRim = mesh(geo(new RoundedBoxGeometry(0.556, 0.0016, 0.326, 2, 0.0008)), graphite, [0, T + 0.0002, 0.84]);
  const padMesh = mesh(geo(new RoundedBoxGeometry(0.54, 0.002, 0.31, 2, 0.001)), pad, [0, T + 0.0006, 0.84]);
  root.add(padRim);
  root.add(padMesh);
  interior.push(padRim, padMesh);
  // hinge barrel
  root.add(mesh(geo(new CylinderGeometry(0.02, 0.02, W * 0.86, 28)), graphite, [0, T + 0.006, 0.018], [0, 0, Math.PI / 2]));

  // ---- lid ----
  const lid = new Object3D();
  lid.position.set(0, T + 0.006, 0.018);
  root.add(lid);
  lid.add(mesh(geo(new RoundedBoxGeometry(W, LT, LH, 6, 0.011)), body, [0, LT / 2, LH / 2]));
  lid.add(mesh(geo(new PlaneGeometry(W - 0.02, LH - 0.02)), bezel, [0, -0.0006, LH / 2], [Math.PI / 2, 0, 0]));
  lid.add(mesh(geo(new CircleGeometry(0.009, 20)), camMat, [0, -0.0012, LH - 0.018], [Math.PI / 2, 0, 0]));
  lid.add(mesh(geo(new CircleGeometry(0.003, 12)), keep(new MeshBasicMaterial({ color: new Color('#1d2a3f') })), [0.022, -0.0012, LH - 0.018], [Math.PI / 2, 0, 0]));
  const shotH = SH - BAR;
  lid.add(mesh(geo(new PlaneGeometry(SW, BAR)), barMat, [0, -0.0011, CHIN + shotH + BAR / 2], [Math.PI / 2, 0, 0]));
  lid.add(mesh(geo(new PlaneGeometry(SW, shotH)), shotMat, [0, -0.0011, CHIN + shotH / 2], [Math.PI / 2, 0, 0]));
  lid.add(mesh(geo(new PlaneGeometry(W - 0.02, LH - 0.02)), glassMat, [0, -0.0018, LH / 2], [Math.PI / 2, 0, 0]));

  // contact shadow + lime underglow
  root.add(mesh(geo(new PlaneGeometry(2.6, 1.75)), keep(new MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, toneMapped: false })), [0, -0.007, D / 2], [-Math.PI / 2, 0, 0]));
  const glow = mesh(geo(new PlaneGeometry(3, 2)), keep(new MeshBasicMaterial({ map: glowTex, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false })), [0, -0.008, D / 2], [-Math.PI / 2, 0, 0]);
  root.add(glow);

  // screenshot crop: fill the area below the bar, aligned to the top of the page
  const imgAspect = shotTex.image ? shotTex.image.width / shotTex.image.height : 1.6;
  const areaAspect = SW / shotH;
  const baseRepeatY = Math.min(1, imgAspect / areaAspect);
  shotTex.repeat.set(1, baseRepeatY);
  shotTex.offset.set(0, 1 - baseRepeatY);

  return {
    root,
    lid,
    interior,
    glow: glow.material,
    spill: spill.material,
    legends,
    keyPos,
    shotTex,
    baseRepeatY,
    dispose: () => disposables.forEach((d) => d.dispose?.()),
  };
}

export const textureLoader = TextureLoader;
