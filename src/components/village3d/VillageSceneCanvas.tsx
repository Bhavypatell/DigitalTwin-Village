import { type ComponentRef, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  clampWalkthroughPosition,
  DEFAULT_ISOMETRIC_CAMERA,
  resolveAssetAnchor,
  WALKTHROUGH_SPAWN,
  type DigitalTwinMode,
} from '../../lib/villageMasterPlan';
import type { AssetCategory, DevelopmentProject, InfrastructureAsset } from '../../lib/types';
import { createVillageTextureSet } from './proceduralTextures';
import { VillageTerrainAndRoads } from './VillageTerrainAndRoads';
import { VillageBuildings } from './VillageBuildings';
import { DigitalTwinOverlays } from './DigitalTwinOverlays';

export type NavigationMode = 'orbit' | 'walkthrough';

export interface CameraRequest {
  id: number;
  position: [number, number, number];
  target: [number, number, number];
}

interface VillageSceneCanvasProps {
  assets: InfrastructureAsset[];
  projects: DevelopmentProject[];
  visualizationMode: DigitalTwinMode;
  lightingMode: 'day' | 'dusk';
  navigationMode: NavigationMode;
  selectedAssetCode: string | null;
  hoveredAssetCode: string | null;
  activeCategoryFilter: 'all' | AssetCategory;
  outageSimulated: boolean;
  waterShortageSimulated?: boolean;
  waterLevelPct: number;
  cameraRequest: CameraRequest | null;
  onSelectAssetCode: (code: string) => void;
  onHoverAssetCode: (code: string | null) => void;
  onWebglError: (message: string | null) => void;
}

let globalCanvasMountCount = 0;

declare global {
  interface Window {
    __village3dState?: {
      navigationMode: NavigationMode;
      visualizationMode: DigitalTwinMode;
      selectedAssetCode: string | null;
      cameraPos: [number, number, number];
      canvasMountCount?: number;
      renderedAssetCodes?: string[];
      waterShortageSimulated?: boolean;
      outageSimulated?: boolean;
    };
  }
}

const _goalPos = new THREE.Vector3();
const _goalTarget = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

/** Lightweight procedural gradient sky dome matching architectural master-plan aesthetics */
function ArchitecturalSkyDome({ lightingMode }: { lightingMode: 'day' | 'dusk' }) {
  const geo = useMemo(() => {
    const sphere = new THREE.SphereGeometry(235, 32, 20);
    const pos = sphere.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const top = new THREE.Color(lightingMode === 'day' ? '#7EB2DF' : '#050C18');
    const horizon = new THREE.Color(lightingMode === 'day' ? '#DCEAF5' : '#162946');
    const bottom = new THREE.Color(lightingMode === 'day' ? '#BDD4C0' : '#0B1628');
    const temp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const ny = pos.getY(i) / 235;
      if (ny >= 0) {
        temp.copy(horizon).lerp(top, Math.pow(ny, 0.65));
      } else {
        temp.copy(horizon).lerp(bottom, Math.min(1, -ny * 3));
      }
      colors[i * 3] = temp.r;
      colors[i * 3 + 1] = temp.g;
      colors[i * 3 + 2] = temp.b;
    }
    sphere.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return sphere;
  }, [lightingMode]);

  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <mesh geometry={geo} name="architectural-sky-dome" frustumCulled={false}>
      <meshBasicMaterial vertexColors side={THREE.BackSide} depthWrite={false} fog={false} />
    </mesh>
  );
}

/** Procedural RoomEnvironment IBL + PBR lighting rig */
function SceneLightingAndEnvironment({
  lightingMode,
  isSoftwareGl,
}: {
  lightingMode: 'day' | 'dusk';
  isSoftwareGl: boolean;
}) {
  const { gl, scene, invalidate } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();
    invalidate();
    return () => {
      scene.environment = null;
      envTarget.dispose();
    };
  }, [gl, scene, invalidate]);

  useEffect(() => {
    invalidate();
  }, [lightingMode, invalidate]);

  const isDay = lightingMode === 'day';

  return (
    <>
      <color attach="background" args={[isDay ? '#D4E4F2' : '#0E1C33']} />
      <fog attach="fog" args={[isDay ? '#D4E4F2' : '#0E1C33', isDay ? 112 : 95, isDay ? 265 : 235]} />
      <ArchitecturalSkyDome lightingMode={lightingMode} />

      {/* Warm/cool balanced outdoor architectural lighting with crisp sunlit-vs-shaded facade contrast */}
      <hemisphereLight
        args={[isDay ? '#C9E1F8' : '#64748B', isDay ? '#4E6241' : '#1E293B', isDay ? 0.64 : 0.45]}
      />

      <directionalLight
        position={isDay ? [68, 82, 54] : [-42, 48, 36]}
        intensity={isDay ? 1.92 : 0.72}
        color={isDay ? '#FFF1D4' : '#93C5FD'}
        castShadow={!isSoftwareGl}
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={15}
        shadow-camera-far={230}
        shadow-camera-left={-74}
        shadow-camera-right={74}
        shadow-camera-top={74}
        shadow-camera-bottom={-74}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
      />

      {/* Cool architectural rim/fill light separating facades cleanly */}
      <directionalLight
        position={[-58, 36, -48]}
        intensity={isDay ? 0.42 : 0.4}
        color={isDay ? '#B5D4F4' : '#38BDF8'}
      />
    </>
  );
}

/** Dual Camera Rig: Smooth Isometric OrbitControls + Street-Level WASD & Mouse-Drag Walkthrough */
function DualCameraRig({
  navigationMode,
  visualizationMode,
  selectedAssetCode,
  cameraRequest,
  isSoftwareGl,
}: {
  navigationMode: NavigationMode;
  visualizationMode: DigitalTwinMode;
  selectedAssetCode: string | null;
  cameraRequest: CameraRequest | null;
  isSoftwareGl: boolean;
}) {
  const controlsRef = useRef<ComponentRef<typeof OrbitControls> | null>(null);
  const { camera, gl, invalidate } = useThree();

  const transitionActiveRef = useRef(false);
  const lastRequestIdRef = useRef<number | null>(null);

  // Walkthrough state refs
  const walkPosRef = useRef({ x: WALKTHROUGH_SPAWN.x, z: WALKTHROUGH_SPAWN.z });
  const walkYawRef = useRef(WALKTHROUGH_SPAWN.yaw);
  const walkPitchRef = useRef(WALKTHROUGH_SPAWN.pitch);
  const keysHeldRef = useRef<Set<string>>(new Set());
  const draggingLookRef = useRef(false);
  const lastPointerRef = useRef({ x: 0, y: 0 });

  const publishDebugState = () => {
    window.__village3dState = {
      ...(window.__village3dState ?? {}),
      navigationMode,
      visualizationMode,
      selectedAssetCode,
      canvasMountCount: globalCanvasMountCount,
      cameraPos: [
        Number(camera.position.x.toFixed(2)),
        Number(camera.position.y.toFixed(2)),
        Number(camera.position.z.toFixed(2)),
      ],
    };
  };

  // Handle scripted orbit camera requests (Reset View, Landmark Click, Initial Focus)
  useEffect(() => {
    if (!cameraRequest || navigationMode !== 'orbit') return;
    if (lastRequestIdRef.current === cameraRequest.id) return;
    lastRequestIdRef.current = cameraRequest.id;

    _goalPos.set(...cameraRequest.position);
    _goalTarget.set(...cameraRequest.target);

    if (isSoftwareGl) {
      camera.position.copy(_goalPos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(_goalTarget);
        controlsRef.current.update();
      }
      transitionActiveRef.current = false;
      publishDebugState();
      invalidate();
    } else {
      transitionActiveRef.current = true;
      invalidate();
    }
  }, [cameraRequest, navigationMode, camera, invalidate, isSoftwareGl]);

  // Enter / Exit Street-Level Walkthrough mode cleanly
  useEffect(() => {
    if (navigationMode === 'walkthrough') {
      transitionActiveRef.current = false;
      walkPosRef.current = { x: WALKTHROUGH_SPAWN.x, z: WALKTHROUGH_SPAWN.z };
      walkYawRef.current = WALKTHROUGH_SPAWN.yaw;
      walkPitchRef.current = WALKTHROUGH_SPAWN.pitch;

      camera.position.set(WALKTHROUGH_SPAWN.x, WALKTHROUGH_SPAWN.y, WALKTHROUGH_SPAWN.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(WALKTHROUGH_SPAWN.pitch, WALKTHROUGH_SPAWN.yaw, 0);
      publishDebugState();
      invalidate();
    } else {
      keysHeldRef.current.clear();
      draggingLookRef.current = false;
      // Smoothly return to isometric overview if leaving walkthrough
      camera.position.set(...DEFAULT_ISOMETRIC_CAMERA.position);
      if (controlsRef.current) {
        controlsRef.current.target.set(...DEFAULT_ISOMETRIC_CAMERA.target);
        controlsRef.current.update();
      }
      publishDebugState();
      invalidate();
    }
  }, [navigationMode, camera, invalidate]);

  // Update debug readout on mode or asset change
  useEffect(() => {
    publishDebugState();
    invalidate();
  }, [visualizationMode, selectedAssetCode, invalidate]);

  // Walkthrough Keyboard (WASD + Arrows) & Mouse-Drag Look Handlers
  useEffect(() => {
    if (navigationMode !== 'walkthrough') return;
    const dom = gl.domElement;

    const applyWalkStep = (dtSec: number) => {
      const held = keysHeldRef.current;
      let forward = 0;
      let strafe = 0;
      if (held.has('KeyW') || held.has('ArrowUp')) forward += 1;
      if (held.has('KeyS') || held.has('ArrowDown')) forward -= 1;
      if (held.has('KeyA') || held.has('ArrowLeft')) strafe -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) strafe += 1;
      if (forward === 0 && strafe === 0) return false;

      const len = Math.hypot(forward, strafe);
      forward /= len;
      strafe /= len;

      const speed = 14.0; // m/s smooth village exploration speed
      const yaw = walkYawRef.current;
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);

      const nextX = walkPosRef.current.x + (fwdX * forward + rightX * strafe) * speed * dtSec;
      const nextZ = walkPosRef.current.z + (fwdZ * forward + rightZ * strafe) * speed * dtSec;
      const clamped = clampWalkthroughPosition(nextX, nextZ);

      walkPosRef.current = clamped;
      camera.position.set(clamped.x, WALKTHROUGH_SPAWN.y, clamped.z);
      camera.rotation.order = 'YXZ';
      camera.rotation.set(walkPitchRef.current, walkYawRef.current, 0);
      publishDebugState();
      invalidate();
      return true;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
        e.preventDefault();
        const wasEmpty = keysHeldRef.current.size === 0;
        keysHeldRef.current.add(e.code);
        if (wasEmpty) {
          // Immediate responsive step on first press
          applyWalkStep(0.08);
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      draggingLookRef.current = true;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!draggingLookRef.current) return;
      const dx = e.clientX - lastPointerRef.current.x;
      const dy = e.clientY - lastPointerRef.current.y;
      lastPointerRef.current = { x: e.clientX, y: e.clientY };

      walkYawRef.current -= dx * 0.0045;
      walkPitchRef.current = Math.max(-0.55, Math.min(0.62, walkPitchRef.current - dy * 0.0038));
      camera.rotation.order = 'YXZ';
      camera.rotation.set(walkPitchRef.current, walkYawRef.current, 0);
      publishDebugState();
      invalidate();
    };

    const onPointerUp = () => {
      draggingLookRef.current = false;
    };

    const intervalMs = isSoftwareGl ? 90 : 28;
    const ticker = window.setInterval(() => {
      if (keysHeldRef.current.size > 0) {
        applyWalkStep(intervalMs / 1000);
      }
    }, intervalMs);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    return () => {
      window.clearInterval(ticker);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [navigationMode, camera, gl, invalidate, isSoftwareGl]);

  // Smooth exponential camera transition in Orbit Mode
  useFrame((_, delta) => {
    if (navigationMode !== 'orbit' || !transitionActiveRef.current || !controlsRef.current) return;
    const dt = Math.min(delta, 0.08);
    const alpha = 1 - Math.exp(-6.5 * dt);
    camera.position.lerp(_goalPos, alpha);
    controlsRef.current.target.lerp(_goalTarget, alpha);
    controlsRef.current.update();

    if (
      camera.position.distanceTo(_goalPos) < 0.18 &&
      controlsRef.current.target.distanceTo(_goalTarget) < 0.18
    ) {
      camera.position.copy(_goalPos);
      controlsRef.current.target.copy(_goalTarget);
      controlsRef.current.update();
      transitionActiveRef.current = false;
      publishDebugState();
    } else {
      invalidate();
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enabled={navigationMode === 'orbit'}
      target={DEFAULT_ISOMETRIC_CAMERA.target}
      enableDamping={!isSoftwareGl}
      dampingFactor={0.07}
      enableRotate
      enableZoom
      enablePan
      minPolarAngle={0.2}
      maxPolarAngle={Math.PI / 2 - 0.06}
      minDistance={12}
      maxDistance={155}
      onStart={() => {
        transitionActiveRef.current = false;
      }}
      onChange={() => {
        publishDebugState();
        invalidate();
      }}
    />
  );
}

/** Inner R3F Scene Graph */
function VillageSceneContent({
  assets,
  projects,
  visualizationMode,
  lightingMode,
  navigationMode,
  selectedAssetCode,
  hoveredAssetCode,
  activeCategoryFilter,
  outageSimulated,
  waterShortageSimulated,
  waterLevelPct,
  cameraRequest,
  isSoftwareGl,
  onSelectAssetCode,
  onHoverAssetCode,
}: Omit<VillageSceneCanvasProps, 'onWebglError'> & { isSoftwareGl: boolean }) {
  const { gl, invalidate } = useThree();

  const textures = useMemo(() => {
    const maxAniso = isSoftwareGl ? 1 : gl.capabilities.getMaxAnisotropy();
    return createVillageTextureSet(maxAniso);
  }, [gl, isSoftwareGl]);

  useEffect(() => {
    invalidate();
    return () => {
      textures.disposeAll();
    };
  }, [textures, invalidate]);

  useEffect(() => {
    if (navigationMode === 'walkthrough') {
      gl.domElement.style.cursor = 'grab';
    } else {
      gl.domElement.style.cursor = hoveredAssetCode ? 'pointer' : 'grab';
    }
  }, [hoveredAssetCode, navigationMode, gl]);

  useEffect(() => {
    window.__village3dState = {
      ...(window.__village3dState ?? {
        navigationMode,
        visualizationMode,
        selectedAssetCode,
        cameraPos: DEFAULT_ISOMETRIC_CAMERA.position,
      }),
      canvasMountCount: globalCanvasMountCount,
      renderedAssetCodes: assets.map((a) => a.code),
      waterShortageSimulated,
      outageSimulated,
    };
    invalidate();
  }, [
    assets,
    projects,
    visualizationMode,
    lightingMode,
    navigationMode,
    selectedAssetCode,
    hoveredAssetCode,
    activeCategoryFilter,
    outageSimulated,
    waterShortageSimulated,
    waterLevelPct,
    invalidate,
  ]);

  return (
    <>
      <SceneLightingAndEnvironment lightingMode={lightingMode} isSoftwareGl={isSoftwareGl} />

      <DualCameraRig
        navigationMode={navigationMode}
        visualizationMode={visualizationMode}
        selectedAssetCode={selectedAssetCode}
        cameraRequest={cameraRequest}
        isSoftwareGl={isSoftwareGl}
      />

      <VillageTerrainAndRoads
        textures={textures}
        lightingMode={lightingMode}
        outageSimulated={outageSimulated}
        onSelectAssetCode={onSelectAssetCode}
        onHoverAssetCode={onHoverAssetCode}
      />

      <VillageBuildings
        assets={assets}
        textures={textures}
        lightingMode={lightingMode}
        waterLevelPct={waterLevelPct}
        outageSimulated={outageSimulated}
        onSelectAssetCode={onSelectAssetCode}
        onHoverAssetCode={onHoverAssetCode}
      />

      <DigitalTwinOverlays
        mode={visualizationMode}
        assets={assets}
        projects={projects}
        selectedAssetCode={selectedAssetCode}
        hoveredAssetCode={hoveredAssetCode}
        activeCategoryFilter={activeCategoryFilter}
        outageSimulated={outageSimulated}
        waterShortageSimulated={waterShortageSimulated}
        onSelectAssetCode={onSelectAssetCode}
      />
    </>
  );
}

/** Helper to compute ideal camera focus position for any clicked asset */
export function getCameraRequestForAsset(
  asset: InfrastructureAsset,
  requestId: number,
  customIndex = 0,
): CameraRequest {
  const anchor = resolveAssetAnchor(asset, customIndex);
  return {
    id: requestId,
    target: [anchor.x, anchor.focusY, anchor.z],
    position: [
      anchor.x + anchor.cameraOffset[0],
      anchor.focusY + anchor.cameraOffset[1],
      anchor.z + anchor.cameraOffset[2],
    ],
  };
}

export function VillageSceneCanvas(props: VillageSceneCanvasProps) {
  const isSoftwareGl = useMemo(() => detectSoftwareGl(), []);

  return (
    <Canvas
      frameloop="demand"
      dpr={isSoftwareGl ? 1 : [1, 2]}
      shadows={!isSoftwareGl}
      camera={{
        position: DEFAULT_ISOMETRIC_CAMERA.position,
        fov: DEFAULT_ISOMETRIC_CAMERA.fov,
        near: 0.4,
        far: 450,
      }}
      gl={{
        antialias: !isSoftwareGl,
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 0.96,
        powerPreference: 'high-performance',
      }}
      onCreated={({ gl }) => {
        globalCanvasMountCount += 1;
        gl.outputColorSpace = THREE.SRGBColorSpace;
        const dom = gl.domElement;
        const onLost = (e: Event) => {
          e.preventDefault();
          props.onWebglError('WebGL context lost. Switch views or refresh to restore 3D rendering.');
        };
        const onRestored = () => {
          props.onWebglError(null);
        };
        dom.addEventListener('webglcontextlost', onLost);
        dom.addEventListener('webglcontextrestored', onRestored);
      }}
      onPointerMissed={() => {
        // Clicking open sky/background keeps navigation smooth without intrusive overlays
      }}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      <VillageSceneContent {...props} isSoftwareGl={isSoftwareGl} />
    </Canvas>
  );
}
