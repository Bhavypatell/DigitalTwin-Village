import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Eye,
  Moon,
  RotateCcw,
  Sun,
  X,
} from 'lucide-react';
import {
  buildDigitalVillageScene,
  type BuiltVillageScene,
} from '../lib/villageSceneBuilder';
import type { InfrastructureAsset } from '../lib/types';

interface Village3DViewProps {
  assets: InfrastructureAsset[];
  villageName: string;
  initialFocusAssetId: number | null;
  onClearInitialFocus: () => void;
  onEditInRegistry: () => void;
}

const OVERVIEW_POS = new THREE.Vector3(36, 26, 38);
const OVERVIEW_TARGET = new THREE.Vector3(0, 1.5, 0);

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

export function Village3DView({
  assets,
  villageName,
  initialFocusAssetId,
  onClearInitialFocus,
  onEditInRegistry,
}: Village3DViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const assetsRef = useRef<InfrastructureAsset[]>(assets);
  assetsRef.current = assets;

  const [selectedAssetId, setSelectedAssetId] = useState<number | null>(
    initialFocusAssetId,
  );
  const [highlightCritical, setHighlightCritical] = useState(false);
  const [lightingMode, setLightingMode] = useState<'day' | 'dusk'>('day');
  const [dockOpen, setDockOpen] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);

  // Refs to interact with mounted Three.js engine without remounting WebGL
  const sceneCtrlRef = useRef<{
    focusOnAsset: (id: number) => void;
    resetCamera: () => void;
    applyVisualModes: (highlightCrit: boolean, selectedId: number | null, mode: 'day' | 'dusk') => void;
  } | null>(null);

  const selectedAsset = assets.find((a) => a.id === selectedAssetId) ?? null;

  // Mount Three.js WebGLRenderer once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError('WebGL context could not be initialized on this device.');
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0c1b2e);
    scene.fog = new THREE.FogExp2(0x0c1b2e, 0.0082);

    // Mandatory studio environment reflection on every device
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.5, 260);
    camera.position.copy(OVERVIEW_POS);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(OVERVIEW_TARGET);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.minDistance = 10;
    controls.maxDistance = 95;
    controls.update();

    // Balanced warm/cool lighting rig (1 shadow caster)
    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x1e293b, 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.0);
    keyLight.position.set(34, 48, 28);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 10;
    keyLight.shadow.camera.far = 135;
    keyLight.shadow.camera.left = -42;
    keyLight.shadow.camera.right = 42;
    keyLight.shadow.camera.top = 42;
    keyLight.shadow.camera.bottom = -42;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.65);
    rimLight.position.set(-38, 22, -30);
    scene.add(rimLight);

    const built: BuiltVillageScene = buildDigitalVillageScene(
      assetsRef.current,
      isSoftwareGl ? 1 : renderer.capabilities.getMaxAnisotropy(),
    );
    scene.add(built.root);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Smooth camera transition state (pre-allocated scratch vectors)
    let transitionActive = false;
    const goalCamPos = new THREE.Vector3();
    const goalTarget = new THREE.Vector3();
    let lastTransitionTime = performance.now();

    // Coalesced on-demand renderer with software-WebGL afterDraw pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;

        if (transitionActive) {
          const now = performance.now();
          const dt = Math.min(0.1, (now - lastTransitionTime) / 1000);
          lastTransitionTime = now;

          if (isSoftwareGl) {
            camera.position.copy(goalCamPos);
            controls.target.copy(goalTarget);
            transitionActive = false;
          } else {
            const alpha = 1 - Math.exp(-6.5 * dt);
            camera.position.lerp(goalCamPos, alpha);
            controls.target.lerp(goalTarget, alpha);
            if (
              camera.position.distanceTo(goalCamPos) < 0.15 &&
              controls.target.distanceTo(goalTarget) < 0.15
            ) {
              camera.position.copy(goalCamPos);
              controls.target.copy(goalTarget);
              transitionActive = false;
            }
          }
        }

        controls.update();
        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || transitionActive) {
            requestRender();
          }
        };
        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    };

    // Cancel camera glide immediately when the user grabs OrbitControls
    const onControlStart = () => {
      transitionActive = false;
    };
    const onControlChange = () => {
      requestRender();
    };
    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    // Raycasting click-to-inspect (distinguish click vs orbit drag)
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downX = 0;
    let downY = 0;

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist > 6) return; // User was orbiting/panning

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObjects(built.clickTargets, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.assetId as number | undefined;
        if (typeof hitId === 'number') {
          setSelectedAssetId(hitId);
          focusOnAsset(hitId);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL context lost. Switch views or refresh to restore 3D rendering.');
    };
    const onContextRestored = () => {
      setWebglError(null);
      requestRender();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const focusOnAsset = (id: number) => {
      const handle = built.handles.get(id);
      if (!handle) return;
      goalTarget.copy(handle.focusPoint);
      goalCamPos.copy(handle.focusPoint).add(handle.cameraOffset);
      transitionActive = true;
      lastTransitionTime = performance.now();
      requestRender();
    };

    const resetCamera = () => {
      goalTarget.copy(OVERVIEW_TARGET);
      goalCamPos.copy(OVERVIEW_POS);
      transitionActive = true;
      lastTransitionTime = performance.now();
      requestRender();
    };

    const applyVisualModes = (
      highlightCrit: boolean,
      selectedId: number | null,
      mode: 'day' | 'dusk',
    ) => {
      // Lighting mood
      if (mode === 'dusk') {
        scene.background = new THREE.Color(0x060d1a);
        (scene.fog as THREE.FogExp2).color.setHex(0x060d1a);
        keyLight.color.setHex(0x93c5fd);
        keyLight.intensity = 0.85;
        hemiLight.intensity = 0.42;
        built.streetLampMaterials.forEach((m) => {
          m.emissiveIntensity = 2.1;
        });
        built.windowMaterials.forEach((m) => {
          m.emissive.setHex(0x38bdf8);
          m.emissiveIntensity = 1.1;
        });
      } else {
        scene.background = new THREE.Color(0x0f2238);
        (scene.fog as THREE.FogExp2).color.setHex(0x0f2238);
        keyLight.color.setHex(0xfff1d6);
        keyLight.intensity = 2.05;
        hemiLight.intensity = 0.88;
        built.streetLampMaterials.forEach((m) => {
          m.emissiveIntensity = 0.45;
        });
        built.windowMaterials.forEach((m) => {
          m.emissive.setHex(0x0c4a6e);
          m.emissiveIntensity = 0.4;
        });
      }

      // Highlight critical & selected rings
      built.handles.forEach((handle, id) => {
        const ringMat = handle.ringMesh.material as THREE.MeshBasicMaterial;
        const isSelected = id === selectedId;
        if (highlightCrit) {
          if (handle.isCritical) {
            ringMat.color.setHex(0xef4444);
            ringMat.opacity = 1.0;
            handle.ringMesh.scale.setScalar(1.22);
          } else {
            ringMat.opacity = 0.16;
            handle.ringMesh.scale.setScalar(0.95);
          }
        } else if (isSelected) {
          ringMat.color.setHex(0x22d3ee);
          ringMat.opacity = 1.0;
          handle.ringMesh.scale.setScalar(1.16);
        } else {
          const asset = assetsRef.current.find((a) => a.id === id);
          const hex =
            asset?.condition === 'Critical'
              ? 0xef4444
              : asset?.condition === 'Moderate'
                ? 0xf59e0b
                : asset?.condition === 'Optimal'
                  ? 0x14b8a6
                  : 0x06b6d4;
          ringMat.color.setHex(hex);
          ringMat.opacity = 0.72;
          handle.ringMesh.scale.setScalar(1.0);
        }
      });

      requestRender();
    };

    sceneCtrlRef.current = {
      focusOnAsset,
      resetCamera,
      applyVisualModes,
    };

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || !container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 360);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(container);

    // Initial focus or overview paint
    applyVisualModes(false, initialFocusAssetId, 'day');
    if (initialFocusAssetId !== null) {
      focusOnAsset(initialFocusAssetId);
      onClearInitialFocus();
    } else {
      requestRender();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      built.disposables.forEach((d) => d.dispose());
      envTarget.dispose();
      renderer.dispose();
      sceneCtrlRef.current = null;
    };
  }, []);

  // Sync visual highlights & lighting without rebuilding WebGL
  useEffect(() => {
    sceneCtrlRef.current?.applyVisualModes(highlightCritical, selectedAssetId, lightingMode);
  }, [highlightCritical, selectedAssetId, lightingMode]);

  // Keyboard shortcut H to toggle bottom control dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      ) {
        setDockOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const jumpToCode = (code: string) => {
    const match = assets.find((a) => a.code === code);
    if (match) {
      setSelectedAssetId(match.id);
      sceneCtrlRef.current?.focusOnAsset(match.id);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-cyan-300/90">
            Interactive Three.js Spatial Twin · Rotate, Zoom, Pan & Click Buildings
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-semibold text-white">
            3D Digital Village — {villageName}
          </h1>
        </div>
        <p className="text-xs text-slate-400">
          Left-drag Orbit · Right-drag Pan · Scroll Zoom · Click Structure to Inspect
        </p>
      </div>

      {/* Full-Bleed Unobstructed 3D Viewport Container */}
      <div
        data-testid="village-3d-viewport"
        data-selected-asset={selectedAsset?.code ?? 'none'}
        data-highlight-critical={String(highlightCritical)}
        className="relative h-[640px] w-full overflow-hidden rounded-xl border border-slate-800 bg-[#0B1526]"
      >
        {/* Dedicated isolated WebGL canvas container (no sibling React overlays inside) */}
        <div ref={mountRef} className="h-full w-full" />

        {webglError && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0B1526] p-6 text-center">
            <AlertTriangle className="h-8 w-8 text-amber-400 mb-3" />
            <p className="text-sm font-medium text-white">{webglError}</p>
          </div>
        )}

        {/* Compact Top-Left Legend (No backdrop-blur over WebGL) */}
        <div className="pointer-events-none absolute top-4 left-4 z-10 rounded-lg bg-[#0B1526]/92 border border-slate-700/80 px-3.5 py-2 text-xs text-slate-300">
          <span className="font-medium text-white">Condition Rings:</span>{' '}
          <span className="text-teal-300">Optimal</span> ·{' '}
          <span className="text-cyan-300">Good</span> ·{' '}
          <span className="text-amber-300">Moderate</span> ·{' '}
          <span className="text-rose-400">Critical</span>
        </div>

        {/* Selected Asset Inspector (Compact Bottom-Left above dock only when an asset is chosen) */}
        {selectedAsset && (
          <div
            data-testid="asset-inspector-card"
            className="absolute top-16 left-4 z-10 w-80 max-w-[calc(100%-2rem)] rounded-xl bg-[#0B1526]/95 border border-slate-700/80 p-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-mono text-cyan-300">
                  {selectedAsset.code} · {selectedAsset.category.toUpperCase()}
                </p>
                <h2 className="mt-0.5 font-display text-base font-semibold text-white leading-snug">
                  {selectedAsset.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAssetId(null)}
                aria-label="Close asset inspector"
                className="rounded p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs border-y border-slate-800 py-3">
              <div>
                <p className="text-slate-400">Condition</p>
                <p
                  className={`mt-0.5 font-medium ${
                    selectedAsset.condition === 'Critical'
                      ? 'text-rose-400'
                      : selectedAsset.condition === 'Moderate'
                        ? 'text-amber-300'
                        : 'text-teal-300'
                  }`}
                >
                  {selectedAsset.condition} ({selectedAsset.conditionScore}/100)
                </p>
              </div>
              <div>
                <p className="text-slate-400">Priority</p>
                <p className="mt-0.5 font-medium text-white">{selectedAsset.priority}</p>
              </div>
              <div>
                <p className="text-slate-400">Capacity</p>
                <p className="mt-0.5 font-mono text-slate-200">{selectedAsset.capacityLabel}</p>
              </div>
              <div>
                <p className="text-slate-400">Utilization</p>
                <p className="mt-0.5 font-mono text-cyan-300 tabular-nums">
                  {selectedAsset.utilizationPct}%
                </p>
              </div>
            </div>

            <p className="mt-2.5 text-xs text-slate-300 leading-relaxed">
              {selectedAsset.notes || 'Operational inspection logged.'}
            </p>

            <div className="mt-3 flex items-center justify-between text-xs">
              <span className="text-slate-500 font-mono">
                {selectedAsset.status}
              </span>
              <button
                type="button"
                onClick={onEditInRegistry}
                className="font-medium text-cyan-300 hover:text-cyan-200"
              >
                Update in Registry
              </button>
            </div>
          </div>
        )}

        {/* Unified Collapsible Bottom Control Dock (Zero Center Occlusion) */}
        <div className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 w-[min(960px,calc(100%-2rem))] flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg rounded-b-md bg-[#0B1526]/95 border border-slate-700/80 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
          >
            {dockOpen ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" /> Hide Controls (H)
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5" /> Show Controls (H)
              </>
            )}
          </button>

          {dockOpen && (
            <div className="w-full rounded-xl bg-[#0B1526]/95 border border-slate-700/80 px-3 py-2.5 shadow-2xl flex flex-wrap lg:flex-nowrap items-center justify-between gap-2">
              {/* Camera Presets */}
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => sceneCtrlRef.current?.resetCamera()}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Overview
                </button>
                <button
                  type="button"
                  onClick={() => jumpToCode('WTR-01')}
                  className="rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-cyan-500/20 hover:text-cyan-200 whitespace-nowrap shrink-0"
                >
                  Water Tank
                </button>
                <button
                  type="button"
                  onClick={() => jumpToCode('ENG-01')}
                  className="rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-cyan-500/20 hover:text-cyan-200 whitespace-nowrap shrink-0"
                >
                  Solar Array
                </button>
                <button
                  type="button"
                  onClick={() => jumpToCode('EDU-01')}
                  className="rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-cyan-500/20 hover:text-cyan-200 whitespace-nowrap shrink-0"
                >
                  School
                </button>
                <button
                  type="button"
                  onClick={() => jumpToCode('HLT-01')}
                  className="rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-cyan-500/20 hover:text-cyan-200 whitespace-nowrap shrink-0"
                >
                  PHC
                </button>
              </div>

              {/* Asset Picker + Critical Highlight + Day/Dusk */}
              <div className="flex items-center gap-1.5 shrink-0">
                <select
                  aria-label="Inspect village asset"
                  value={selectedAssetId ?? ''}
                  onChange={(e) => {
                    const id = Number(e.target.value);
                    if (id) {
                      setSelectedAssetId(id);
                      sceneCtrlRef.current?.focusOnAsset(id);
                    } else {
                      setSelectedAssetId(null);
                    }
                  }}
                  className="rounded-md bg-[#08101E] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 max-w-[165px] focus:border-cyan-400 focus:outline-none"
                >
                  <option value="">Inspect Asset...</option>
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setHighlightCritical((v) => !v)}
                  aria-pressed={highlightCritical}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    highlightCritical
                      ? 'bg-rose-500 text-white'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Highlight Critical
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setLightingMode((m) => (m === 'day' ? 'dusk' : 'day'))
                  }
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0"
                >
                  {lightingMode === 'day' ? (
                    <>
                      <Moon className="h-3.5 w-3.5 text-cyan-300" /> Dusk
                    </>
                  ) : (
                    <>
                      <Sun className="h-3.5 w-3.5 text-amber-300" /> Day
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
