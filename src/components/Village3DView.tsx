import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronUp,
  Compass,
  Droplets,
  Footprints,
  HardHat,
  Layers,
  MapPin,
  Moon,
  RotateCcw,
  Sun,
  X,
  Zap,
} from 'lucide-react';
import { runWaterSimulation } from '../lib/simulation';
import {
  buildAssetInspectorMetrics,
  DEFAULT_ISOMETRIC_CAMERA,
  resolveAssetAnchor,
  type DigitalTwinMode,
} from '../lib/villageMasterPlan';
import type { VillageSnapshot, WaterSimulationInput } from '../lib/types';
import {
  getCameraRequestForAsset,
  VillageSceneCanvas,
  type CameraRequest,
  type NavigationMode,
} from './village3d/VillageSceneCanvas';

interface Village3DViewProps {
  snapshot: VillageSnapshot;
  activeWaterSim: WaterSimulationInput;
  initialFocusAssetId: number | null;
  onClearInitialFocus: () => void;
  onEditInRegistry: () => void;
}

const MODE_OPTIONS: Array<{
  id: DigitalTwinMode;
  label: string;
  shortLabel: string;
  icon: typeof Layers;
}> = [
  { id: 'normal', label: 'Normal View', shortLabel: 'Normal', icon: Layers },
  { id: 'health', label: 'Infrastructure Health', shortLabel: 'Health', icon: Activity },
  { id: 'water', label: 'Water Network', shortLabel: 'Water', icon: Droplets },
  { id: 'energy', label: 'Energy Network', shortLabel: 'Energy', icon: Zap },
  { id: 'projects', label: 'Development Projects', shortLabel: 'Projects', icon: HardHat },
];

const QUICK_LANDMARKS: Array<{ code: string; label: string }> = [
  { code: 'WTR-01', label: 'Water Tank' },
  { code: 'WTR-02', label: 'Treatment Plant' },
  { code: 'EDU-01', label: 'School' },
  { code: 'HLT-01', label: 'Hospital' },
  { code: 'CIV-01', label: 'Panchayat' },
  { code: 'ENG-01', label: 'Solar Plant' },
];

export function Village3DView({
  snapshot,
  activeWaterSim,
  initialFocusAssetId,
  onClearInitialFocus,
  onEditInRegistry,
}: Village3DViewProps) {
  const assets = snapshot.infrastructure;
  const projects = snapshot.developmentProjects;

  const waterSimResult = useMemo(
    () => runWaterSimulation(activeWaterSim),
    [activeWaterSim],
  );
  const waterLevelPct = Math.max(
    18,
    Math.min(100, Math.round(waterSimResult.waterAvailabilityPct)),
  );

  const initialAsset = useMemo(
    () => (initialFocusAssetId ? assets.find((a) => a.id === initialFocusAssetId) ?? null : null),
    [assets, initialFocusAssetId],
  );

  const [selectedAssetCode, setSelectedAssetCode] = useState<string | null>(
    initialAsset?.code ?? null,
  );
  const [hoveredAssetCode, setHoveredAssetCode] = useState<string | null>(null);
  const [visualizationMode, setVisualizationMode] = useState<DigitalTwinMode>('normal');
  const [lightingMode, setLightingMode] = useState<'day' | 'dusk'>('day');
  const [navigationMode, setNavigationMode] = useState<NavigationMode>('orbit');
  const [dockOpen, setDockOpen] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);

  const requestCounterRef = useRef(1);
  const [cameraRequest, setCameraRequest] = useState<CameraRequest | null>(null);

  const selectedAsset = useMemo(
    () => (selectedAssetCode ? assets.find((a) => a.code === selectedAssetCode) ?? null : null),
    [assets, selectedAssetCode],
  );

  const selectedMetrics = useMemo(
    () =>
      selectedAsset
        ? buildAssetInspectorMetrics(selectedAsset, snapshot, waterSimResult)
        : [],
    [selectedAsset, snapshot, waterSimResult],
  );

  const selectedZoneName = useMemo(() => {
    if (!selectedAsset) return '';
    return resolveAssetAnchor(selectedAsset).zoneName;
  }, [selectedAsset]);

  // Focus on an asset when navigated from Dashboard, GIS Map, or Infrastructure CRUD
  useEffect(() => {
    if (initialFocusAssetId === null) return;
    const match = assets.find((a) => a.id === initialFocusAssetId);
    if (match) {
      setNavigationMode('orbit');
      setSelectedAssetCode(match.code);
      requestCounterRef.current += 1;
      setCameraRequest(getCameraRequestForAsset(match, requestCounterRef.current));
    }
    onClearInitialFocus();
  }, [initialFocusAssetId, assets, onClearInitialFocus]);

  const handleSelectAssetCode = useCallback(
    (code: string) => {
      const match = assets.find((a) => a.code === code);
      if (!match) return;
      setSelectedAssetCode(match.code);
      if (navigationMode === 'orbit') {
        requestCounterRef.current += 1;
        setCameraRequest(getCameraRequestForAsset(match, requestCounterRef.current));
      }
    },
    [assets, navigationMode],
  );

  const handleResetCamera = useCallback(() => {
    setNavigationMode('orbit');
    requestCounterRef.current += 1;
    setCameraRequest({
      id: requestCounterRef.current,
      position: DEFAULT_ISOMETRIC_CAMERA.position,
      target: DEFAULT_ISOMETRIC_CAMERA.target,
    });
  }, []);

  const handleToggleWalkthrough = useCallback(() => {
    setNavigationMode((prev) => {
      if (prev === 'orbit') {
        setSelectedAssetCode(null);
        return 'walkthrough';
      }
      return 'orbit';
    });
  }, []);

  // Keyboard shortcuts: H toggles bottom dock, Escape exits walkthrough or closes inspector
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key.toLowerCase() === 'h') {
        setDockOpen((v) => !v);
      } else if (e.key === 'Escape') {
        if (navigationMode === 'walkthrough') {
          setNavigationMode('orbit');
        } else if (selectedAssetCode) {
          setSelectedAssetCode(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [navigationMode, selectedAssetCode]);

  const modeLegendText = useMemo(() => {
    switch (visualizationMode) {
      case 'health':
        return (
          <>
            <span className="font-medium text-white">Infrastructure Health:</span>{' '}
            <span className="text-emerald-300">Optimal</span> ·{' '}
            <span className="text-sky-300">Good</span> ·{' '}
            <span className="text-amber-300">Moderate</span> ·{' '}
            <span className="text-rose-400">Critical</span>
          </>
        );
      case 'water':
        return (
          <>
            <span className="font-medium text-white">Water Network:</span>{' '}
            <span className="text-blue-300">Treated Main</span> ·{' '}
            <span className="text-sky-300">Distribution</span> ·{' '}
            <span className="text-rose-400">
              Riser Leak ({activeWaterSim.distributionLossPct.toFixed(1)}% loss)
            </span>
          </>
        );
      case 'energy': {
        const solarShare =
          snapshot.village.dailyEnergyDemandKwh > 0
            ? (
                (snapshot.village.solarGenerationKwh / snapshot.village.dailyEnergyDemandKwh) *
                100
              ).toFixed(1)
            : '0.0';
        return (
          <>
            <span className="font-medium text-white">Energy Network:</span>{' '}
            <span className="text-amber-300">Solar Trunk ({solarShare}% share)</span> ·{' '}
            <span className="text-emerald-300">Civic Priority Feed</span>
          </>
        );
      }
      case 'projects':
        return (
          <>
            <span className="font-medium text-white">Development Projects:</span>{' '}
            <span className="text-amber-300">In Progress</span> ·{' '}
            <span className="text-sky-300">Planned</span> ·{' '}
            <span className="text-emerald-300">Completed</span> ({projects.length} active)
          </>
        );
      default:
        return (
          <>
            <span className="font-medium text-white">Master Plan View:</span>{' '}
            <span className="text-slate-300">
              Click any building, facility, or road to inspect live metrics
            </span>
          </>
        );
    }
  }, [visualizationMode, activeWaterSim.distributionLossPct, snapshot.village, projects.length]);

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-cyan-300/90">
            Interactive 3D Smart Village Digital Twin · React Three Fiber Master Plan
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-semibold text-white">
            3D Digital Village — {snapshot.village.name}
          </h1>
        </div>
        <p className="text-xs text-slate-400">
          {navigationMode === 'walkthrough'
            ? 'WASD / Arrows Move · Drag Mouse to Look · Esc Exit Walkthrough'
            : 'Left-drag Rotate · Right-drag Pan · Scroll Zoom · Click Structure to Inspect'}
        </p>
      </div>

      {/* Full-Bleed Unobstructed 3D Viewport */}
      <div
        data-testid="village-3d-viewport"
        data-visualization-mode={visualizationMode}
        data-navigation-mode={navigationMode}
        data-lighting-mode={lightingMode}
        data-selected-asset={selectedAsset?.code ?? 'none'}
        className="relative h-[660px] w-full overflow-hidden rounded-xl border border-slate-800 bg-[#D4E4F2]"
      >
        {/* Dedicated Isolated R3F Canvas Layer */}
        <div className="h-full w-full">
          <VillageSceneCanvas
            assets={assets}
            projects={projects}
            visualizationMode={visualizationMode}
            lightingMode={lightingMode}
            navigationMode={navigationMode}
            selectedAssetCode={selectedAssetCode}
            hoveredAssetCode={hoveredAssetCode}
            waterLevelPct={waterLevelPct}
            cameraRequest={cameraRequest}
            onSelectAssetCode={handleSelectAssetCode}
            onHoverAssetCode={setHoveredAssetCode}
            onWebglError={setWebglError}
          />
        </div>

        {/* WebGL Fallback Banner */}
        {webglError && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0B1526] p-6 text-center">
            <AlertTriangle className="h-8 w-8 text-amber-400 mb-3" />
            <p className="text-sm font-medium text-white">{webglError}</p>
          </div>
        )}

        {/* Top-Left Compact Mode Legend (No backdrop-blur over WebGL) */}
        <div className="pointer-events-none absolute top-4 left-4 z-10 max-w-[calc(100%-22rem)] rounded-lg bg-[#0A1324]/92 border border-slate-700/80 px-3.5 py-2 text-xs text-slate-300 shadow-lg">
          {modeLegendText}
        </div>

        {/* Top-Right Compact Navigation & Atmosphere Controls (No backdrop-blur) */}
        <div className="absolute top-4 right-4 z-10 flex items-center gap-1.5">
          <button
            type="button"
            data-testid="btn-walkthrough-toggle"
            onClick={handleToggleWalkthrough}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium shadow-lg transition-colors whitespace-nowrap ${
              navigationMode === 'walkthrough'
                ? 'bg-cyan-500 border-cyan-300 text-slate-950 font-semibold'
                : 'bg-[#0A1324]/92 border-slate-700/80 text-slate-200 hover:border-cyan-400/70 hover:text-white'
            }`}
          >
            {navigationMode === 'walkthrough' ? (
              <>
                <Compass className="h-3.5 w-3.5" /> Exit Walkthrough
              </>
            ) : (
              <>
                <Footprints className="h-3.5 w-3.5 text-cyan-300" /> Walkthrough
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="btn-lighting-toggle"
            onClick={() => setLightingMode((m) => (m === 'day' ? 'dusk' : 'day'))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1324]/92 border border-slate-700/80 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white shadow-lg whitespace-nowrap"
          >
            {lightingMode === 'day' ? (
              <>
                <Moon className="h-3.5 w-3.5 text-sky-300" /> Dusk
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-amber-300" /> Day
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="btn-reset-camera"
            onClick={handleResetCamera}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1324]/92 border border-slate-700/80 px-3 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white shadow-lg whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Camera
          </button>
        </div>

        {/* Subtle Walkthrough Compass Banner */}
        {navigationMode === 'walkthrough' && (
          <div
            data-testid="walkthrough-hud-banner"
            className="pointer-events-none absolute top-16 left-4 z-10 rounded-lg bg-[#0A1324]/92 border border-cyan-500/40 px-3.5 py-2 text-xs text-slate-200 shadow-lg"
          >
            <span className="font-semibold text-cyan-300">Street-Level Exploration</span> · Use{' '}
            <span className="font-mono text-white">W A S D</span> or Arrow keys to walk along the
            village roads · Drag mouse to look around
          </div>
        )}

        {/* On-Click Infrastructure Asset Inspector Card (Never visible unless clicked) */}
        {selectedAsset && (
          <div
            data-testid="asset-inspector-card"
            className="absolute top-16 left-4 z-10 w-[340px] max-w-[calc(100%-2rem)] rounded-xl bg-[#0A1324]/95 border border-slate-700/90 p-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-mono text-cyan-300">
                  <span>{selectedAsset.code}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedAsset.category.toUpperCase()}</span>
                </div>
                <h2 className="mt-0.5 font-display text-base font-semibold text-white leading-snug">
                  {selectedAsset.name}
                </h2>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-400">
                  <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                  <span className="truncate">{selectedZoneName}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAssetCode(null)}
                aria-label="Close asset inspector"
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Condition + Status Strip */}
            <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-900/90 border border-slate-800 px-3 py-2 text-xs">
              <div>
                <span className="text-slate-400">Condition: </span>
                <span
                  className={`font-semibold ${
                    selectedAsset.condition === 'Critical'
                      ? 'text-rose-400'
                      : selectedAsset.condition === 'Moderate'
                        ? 'text-amber-300'
                        : selectedAsset.condition === 'Optimal'
                          ? 'text-emerald-300'
                          : 'text-sky-300'
                  }`}
                >
                  {selectedAsset.condition} ({selectedAsset.conditionScore}/100)
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-300">{selectedAsset.status}</span>
            </div>

            {/* Live Connected Domain Metrics */}
            <div className="mt-3 grid grid-cols-2 gap-2.5 text-xs border-b border-slate-800 pb-3">
              {selectedMetrics.map((metric) => (
                <div key={metric.label} className="rounded-md bg-slate-900/60 px-2.5 py-2">
                  <p className="text-[11px] text-slate-400">{metric.label}</p>
                  <p
                    className={`mt-0.5 font-mono text-xs font-medium tabular-nums ${
                      metric.tone === 'critical'
                        ? 'text-rose-400'
                        : metric.tone === 'warn'
                          ? 'text-amber-300'
                          : metric.tone === 'good'
                            ? 'text-emerald-300'
                            : metric.tone === 'accent'
                              ? 'text-cyan-300'
                              : 'text-slate-100'
                    }`}
                  >
                    {metric.value}
                  </p>
                </div>
              ))}
            </div>

            <p className="mt-2.5 text-xs text-slate-300 leading-relaxed">
              {selectedAsset.notes || 'Operational inspection logged.'}
            </p>

            <div className="mt-3 flex items-center justify-between text-[11px]">
              <span className="text-slate-400 font-mono">
                Demo Data · {selectedAsset.latitude.toFixed(4)}°N, {selectedAsset.longitude.toFixed(4)}°E
              </span>
              <button
                type="button"
                onClick={onEditInRegistry}
                className="font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
              >
                Edit in Registry
              </button>
            </div>
          </div>
        )}

        {/* Unified Collapsible Bottom Control Dock (Zero Center Occlusion) */}
        <div className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 w-[min(1020px,calc(100%-2rem))] flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg rounded-b-md bg-[#0A1324]/95 border border-slate-700/80 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white"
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
            <div className="w-full rounded-xl bg-[#0A1324]/95 border border-slate-700/85 px-3 py-2.5 shadow-2xl space-y-2">
              {/* Row 1: 5 Digital Twin Visualization Modes */}
              <div className="flex items-center justify-between gap-2 overflow-x-auto">
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="hidden sm:inline text-[11px] font-medium uppercase tracking-wider text-slate-400 pr-1">
                    Twin Mode
                  </span>
                  {MODE_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = visualizationMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`mode-btn-${opt.id}`}
                        aria-pressed={active}
                        onClick={() => setVisualizationMode(opt.id)}
                        className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-cyan-500 text-slate-950 font-semibold'
                            : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span className="hidden md:inline">{opt.label}</span>
                        <span className="md:hidden">{opt.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Full Asset Dropdown Picker */}
                <select
                  aria-label="Inspect village asset"
                  value={selectedAssetCode ?? ''}
                  onChange={(e) => {
                    const code = e.target.value;
                    if (code) {
                      handleSelectAssetCode(code);
                    } else {
                      setSelectedAssetCode(null);
                    }
                  }}
                  className="rounded-md bg-[#08101E] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 max-w-[190px] focus:border-cyan-400 focus:outline-none shrink-0"
                >
                  <option value="">All Assets ({assets.length})...</option>
                  {assets.map((a) => (
                    <option key={a.id} value={a.code}>
                      {a.code} — {a.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Row 2: Quick Landmark Focus Shortcuts */}
              <div className="flex items-center justify-between gap-2 border-t border-slate-800/90 pt-2 overflow-x-auto">
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400 pr-1 whitespace-nowrap">
                    <Building2 className="h-3 w-3" /> Focus:
                  </span>
                  {QUICK_LANDMARKS.map((lm) => {
                    const isSelected = selectedAssetCode === lm.code;
                    return (
                      <button
                        key={lm.code}
                        type="button"
                        data-testid={`focus-btn-${lm.code}`}
                        onClick={() => handleSelectAssetCode(lm.code)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/50'
                            : 'bg-slate-800/75 text-slate-300 hover:bg-slate-700 hover:text-white'
                        }`}
                      >
                        {lm.label}
                      </button>
                    );
                  })}
                </div>

                <span className="hidden lg:inline text-[11px] font-mono text-slate-400 whitespace-nowrap shrink-0">
                  {snapshot.village.totalHouseholds.toLocaleString()} Households · {waterLevelPct}% Water Avail.
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
