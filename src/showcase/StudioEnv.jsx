import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { PMREMGenerator } from 'three';
import { makeStudioEnvScene } from '../robot/materials';

/** The robot's dark studio reflections (soft top box, cool strips, faint lime kicker) for any canvas. */
export default function StudioEnv({ accent = '#CEFF00' }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const pm = new PMREMGenerator(gl);
    const src = makeStudioEnvScene(accent);
    const rt = pm.fromScene(src, 0.035);
    scene.environment = rt.texture;
    return () => {
      scene.environment = null;
      rt.dispose();
      pm.dispose();
      src.traverse((o) => {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
    };
  }, [gl, scene, accent]);
  return null;
}
