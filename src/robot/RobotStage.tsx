import { Suspense, useEffect, useMemo, type MutableRefObject } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { AgXToneMapping, PMREMGenerator, SRGBColorSpace, type Object3D } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useRobot } from './useRobot';
import type { RobotController, RobotFrameInput, RobotMode } from './robotController';

export interface RobotStageProps {
  mode: RobotMode;
  url: string;
  reducedMotion: boolean;
  /** Render loop runs only while true (pauses off-screen). */
  active: boolean;
  /** Called every frame to get pointer/scroll input. */
  getInput: () => RobotFrameInput;
  /** Contact only: start the entrance when true. */
  start?: boolean;
  /** Mirror the robot (e.g. point to the right instead of the left). */
  mirror?: boolean;
  /** Receives the controller (for custom triggers: controller.play('nod'), etc.). */
  controllerRef?: MutableRefObject<RobotController | null>;
  autoVariations?: boolean;
  /** Hero: play the boot-up entrance on load (default true). */
  intro?: boolean;
  /** Light trails / shockwaves / scan fan (default true). */
  effects?: boolean;
  /** Advanced manually via `advance()` from @react-three/fiber (deterministic capture / tests). */
  manual?: boolean;
  onReady?: () => void;
}

/** Soft studio reflections without downloading an HDR. */
function StudioEnvironment({ intensity = 0.32 }: { intensity?: number }) {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = intensity;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene, intensity]);
  return null;
}

function Lights() {
  return (
    <>
      <ambientLight intensity={0.08} />
      {/* key: warm-white, front-left-top */}
      <directionalLight position={[-3, 4.2, 4]} intensity={1.7} color="#fff6ee" />
      {/* lime rim: back-right (site accent) */}
      <directionalLight position={[3.4, 2.2, -3]} intensity={2.6} color="#d7ff4d" />
      {/* cool rim: back-left */}
      <directionalLight position={[-3.4, 2.6, -3]} intensity={1.6} color="#b9cdff" />
      {/* soft fill from the right-front */}
      <directionalLight position={[3.8, 1.4, 3]} intensity={0.35} color="#dbe6ff" />
    </>
  );
}

function RobotModel(props: RobotStageProps) {
  const { root, controller } = useRobot(props.url, {
    mode: props.mode,
    reducedMotion: props.reducedMotion,
    autoVariations: props.autoVariations ?? true,
    intro: props.intro ?? true,
    effects: props.effects ?? true,
  });

  useEffect(() => {
    if (props.controllerRef) props.controllerRef.current = controller;
    props.onReady?.();
    return () => {
      if (props.controllerRef) props.controllerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [controller]);

  useEffect(() => {
    if (props.mode === 'contact' && props.start) controller.playIntro();
  }, [props.mode, props.start, controller]);

  useFrame((_, dt) => controller.update(dt, props.getInput()));

  const group = useMemo(() => root as Object3D, [root]);
  return (
    <group scale={[props.mirror ? -1 : 1, 1, 1]}>
      <primitive
        object={group}
        onPointerOver={(e: { stopPropagation: () => void }) => {
          e.stopPropagation();
          controller.wave();
        }}
        onClick={(e: { stopPropagation: () => void }) => {
          e.stopPropagation();
          controller.showcase();
        }}
      />
    </group>
  );
}

/** The WebGL canvas. Lazy-loaded by RobotHero / RobotContact so three.js stays out of the main bundle. */
export default function RobotStage(props: RobotStageProps) {
  return (
    <Canvas
      frameloop={props.manual ? 'never' : props.active ? 'always' : 'never'}
      dpr={[1, 1.75]}
      gl={{ alpha: true, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
      camera={{ fov: 30, position: [0, 1.25, 5.7], near: 0.1, far: 50 }}
      onCreated={({ gl, camera }) => {
        gl.toneMapping = AgXToneMapping;
        gl.toneMappingExposure = 1.0;
        gl.outputColorSpace = SRGBColorSpace;
        gl.setClearColor(0x000000, 0);
        camera.lookAt(0, 1.18, 0);
      }}
      style={{ background: 'transparent' }}
    >
      <Lights />
      <StudioEnvironment />
      <Suspense fallback={null}>
        <RobotModel {...props} />
      </Suspense>
    </Canvas>
  );
}
