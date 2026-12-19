import { use, useEffect, useMemo } from 'react';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Object3D } from 'three';
import { RobotController, type RobotControllerOptions } from './robotController';
import { tuneMaterials } from './materials';

/**
 * The Blender-modeled robot (professional articulated arms/hands modeled
 * in the model itself), meshopt-compressed and shipped base64-encoded
 * because the repository upload path accepts UTF-8 text only — the same
 * constraint the CV download and entrance poster already work around.
 * It is preloaded from index.html, decoded here in one pass, and parsed
 * by three's GLTFLoader + MeshoptDecoder (both already inside `three`).
 */
export const DEFAULT_ROBOT_URL = '/models/eslam-robot.glb.b64';

let loader: GLTFLoader | null = null;
const cache = new Map<string, Promise<GLTF>>();

function getLoader() {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

async function fetchModel(url: string): Promise<GLTF> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`robot model fetch failed: ${res.status}`);
  const b64 = (await res.text()).trim();
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return getLoader().parseAsync(bytes.buffer, '');
}

export function loadRobot(url: string = DEFAULT_ROBOT_URL): Promise<GLTF> {
  let p = cache.get(url);
  if (!p) {
    p = fetchModel(url);
    cache.set(url, p);
    void p.catch(() => cache.delete(url));
  }
  return p;
}

export function preloadRobot(url: string = DEFAULT_ROBOT_URL) {
  void loadRobot(url);
}

/**
 * Loads the model, makes an independent clone and creates its motion controller.
 */
export function useRobot(url: string, options: RobotControllerOptions & { physicalMaterials?: boolean }) {
  const gltf = use(loadRobot(url));
  const root = useMemo<Object3D>(() => {
    const r = gltf.scene.clone(true);
    tuneMaterials(r, options.physicalMaterials ?? true);
    return r;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gltf.scene]);
  const controller = useMemo(
    () => new RobotController(root, gltf.animations, options),
    // options are read once on creation on purpose
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [root, gltf.animations],
  );
  useEffect(() => () => controller.dispose(), [controller]);
  return { root, controller };
}
