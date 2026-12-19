import { use, useEffect, useMemo } from 'react';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { Object3D } from 'three';
import { RobotController, type RobotControllerOptions } from './robotController';
import { tuneMaterials } from './materials';
import { enhanceArms } from './arms';

export const DEFAULT_ROBOT_URL = '/models/eslam-robot.glb';

/**
 * Loads the robot GLB (meshopt-compressed).
 *
 * Pharos build note: the shipped package used drei's useGLTF, which would add a dependency for a single
 * loader. This version uses three's own GLTFLoader + MeshoptDecoder (both already inside `three`), caches
 * the promise per URL and consumes it with React 19 `use()` inside the canvas Suspense boundary, so the
 * package needs nothing beyond three + @react-three/fiber.
 */
let loader: GLTFLoader | null = null;
const cache = new Map<string, Promise<GLTF>>();

function getLoader() {
  if (!loader) {
    loader = new GLTFLoader();
    loader.setMeshoptDecoder(MeshoptDecoder);
  }
  return loader;
}

export function loadRobot(url: string = DEFAULT_ROBOT_URL): Promise<GLTF> {
  let p = cache.get(url);
  if (!p) {
    p = getLoader().loadAsync(url);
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
    enhanceArms(r, tuneMaterials(r, options.physicalMaterials ?? true));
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
