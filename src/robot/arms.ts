/**
 * Arm upgrade layer: professional armour/detail pieces fitted over the
 * model's existing arm chain (shoulder pauldron, tapered upper-arm and
 * forearm shells, satin bands, elbow side discs with lime centres,
 * forearm vent panel, wrist ring, palm back plate, finger base rings).
 * Every piece is parented to the original nodes, so IK, animation clips,
 * collision resolution and hand poses drive them unchanged. Geometry and
 * materials are shared and segment counts are low, keeping the mobile
 * cost to a handful of extra draw calls with no per-frame work.
 */
import {
  BoxGeometry,
  CylinderGeometry,
  Mesh,
  SphereGeometry,
  TorusGeometry,
  type Material,
  type Object3D,
} from 'three';

type Mats = Map<string, Material>;

const GEO = {
  pauldron: new SphereGeometry(1, 24, 16),
  upperShell: new CylinderGeometry(0.058, 0.049, 0.24, 20),
  foreShell: new CylinderGeometry(0.06, 0.047, 0.23, 20),
  band: new TorusGeometry(0.056, 0.007, 8, 24),
  cuffBand: new TorusGeometry(0.05, 0.007, 8, 24),
  elbowDisc: new CylinderGeometry(0.045, 0.045, 0.018, 20),
  elbowDot: new CylinderGeometry(0.014, 0.014, 0.022, 12),
  vent: new BoxGeometry(0.014, 0.11, 0.045),
  palmPlate: new BoxGeometry(0.014, 0.072, 0.082),
  fingerRing: new TorusGeometry(0.0175, 0.0045, 8, 18),
};

function add(
  parent: Object3D,
  geo: keyof typeof GEO,
  mat: Material | undefined,
  pos: [number, number, number],
  scale: [number, number, number] = [1, 1, 1],
  rot: [number, number, number] = [0, 0, 0],
) {
  if (!mat) return;
  const m = new Mesh(GEO[geo], mat);
  m.position.set(...pos);
  m.scale.set(...scale);
  m.rotation.set(...rot);
  m.castShadow = false;
  m.receiveShadow = false;
  parent.add(m);
}

export function enhanceArms(root: Object3D, mats: Mats) {
  if (root.userData.armsEnhanced) return;
  root.userData.armsEnhanced = true;
  const graphite = mats.get('Graphite');
  const gun = mats.get('Gunmetal');
  const satin = mats.get('Satin');
  const matte = mats.get('GraphiteMatte');
  // lime joint material is not retuned; reuse the model's own via a node
  const lime = (root.getObjectByName('WristLightL') as Mesh | undefined)?.material as Material | undefined;

  for (const side of ['L', 'R'] as const) {
    const out = side === 'L' ? -1 : 1; // outward from the torso
    const arm = root.getObjectByName('Arm' + side);
    const fore = root.getObjectByName('Forearm' + side);
    const hand = root.getObjectByName('HandFrame' + side);
    if (!arm || !fore || !hand) continue;

    // shoulder pauldron: flattened armour cap over the shoulder ball,
    // pushed outward/up so it reads as a designed shoulder, not a sphere
    add(arm, 'pauldron', graphite, [out * 0.028, 0.035, 0], [0.098, 0.082, 0.098]);
    add(arm, 'band', satin, [out * 0.01, -0.045, 0], [1.35, 1.35, 1.35], [Math.PI / 2, 0, 0]);

    // upper-arm shell + two machined bands
    add(arm, 'upperShell', graphite, [out * 0.045, -0.17, 0.011]);
    add(arm, 'band', satin, [out * 0.045, -0.085, 0.011], [1, 1, 1], [Math.PI / 2, 0, 0]);
    add(arm, 'band', gun, [out * 0.045, -0.255, 0.011], [0.92, 0.92, 0.92], [Math.PI / 2, 0, 0]);

    // elbow side disc + lime centre, on the outer face of the joint
    add(fore, 'elbowDisc', gun, [out * 0.062, 0, 0], [1, 1, 1], [0, 0, Math.PI / 2]);
    add(fore, 'elbowDot', lime, [out * 0.066, 0, 0], [1, 1, 1], [0, 0, Math.PI / 2]);

    // forearm shell, vent panel on the outer face, cuff band at the wrist
    add(fore, 'foreShell', graphite, [out * 0.012, -0.148, 0.054]);
    add(fore, 'vent', matte, [out * 0.066, -0.14, 0.054]);
    add(fore, 'cuffBand', satin, [out * 0.012, -0.245, 0.054], [1, 1, 1], [Math.PI / 2, 0, 0]);

    // palm back plate (armour over the back of the hand)
    add(hand, 'palmPlate', gun, [out * 0.027, -0.067, 0]);

    // machined rings at each finger/thumb base joint
    for (const f of ['Index1', 'Middle1', 'Ring1', 'Thumb1']) {
      const node = root.getObjectByName(f + side);
      if (node) add(node, 'fingerRing', satin, [0, -0.004, 0], [1, 1, 1], [Math.PI / 2, 0, 0]);
    }
  }
}
