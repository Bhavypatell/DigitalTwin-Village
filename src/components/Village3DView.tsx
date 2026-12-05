import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Compass,
  Droplets,
  Filter,
  Footprints,
  HardHat,
  Layers,
  MapPin,
  Moon,
  PowerOff,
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
import type {
  AssetCategory,
  ConditionLevel,
  ProjectStatus,
  VillageSnapshot,
  WaterSimulationInput,
} from '../lib/types';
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
  onQuickUpdateAsset: (
    id: number,
    payload: { condition: ConditionLevel; conditionScore: number; status: ProjectStatus },
  ) => Promise<void>;
  onToggleOutage: (outageSimulated: boolean) => Promise<void>;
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

const CATEGORY_FILTERS: Array<{ id: 'all' | AssetCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'water', label: 'Water' },
  { id: 'energy', label: 'Electricity' },
  { id: 'education', label: 'Education' },
  { id: 'healthcare', label: 'Healthcare' },
  { id: 'housing', label: 'Housing' },
  { id: 'roads', label: 'Roads & Drains' },
  { id: 'waste', label: 'Waste' },
  { id: 'civic', label: 'Civic' },
  { id: 'agriculture', label: 'Farms' },
];

const QUICK_LANDMARKS: Array<{ code: string; label: string }> = [
  { code: 'WTR-01', label: 'Water Tank' },
  { code: 'WTR-02', label: 'Treatment' },
  { code: 'EDU-01', label: 'School' },
  { code: 'HLT-01', label: 'Hospital' },
  { code: 'ELC-01', label: 'Transformer' },
  { code: 'ENG-01', label: 'Solar Plant' },
  { code: 'DRN-01', label: 'Drainage' },
  { code: 'WST-01', label: 'Waste Center' },
];

export function Village3DView({
  snapshot,
  activeWaterSim,
  initialFocusAssetId,
  onClearInitialFocus,
  onEditInRegistry,
  onQuickUpdateAsset,
  onToggleOutage,
}: Village3DViewProps) {
  const assets = snapshot.infrastructure;
  const projects = snapshot.developmentProjects;
  const outageSimulated = snapshot.village.outageSimulated;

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
  const [activeCategoryFilter, setActiveCategoryFilter] = useState<'all' | AssetCategory>('all');
  const [lightingMode, setLightingMode] = useState<'day' | 'dusk'>('day');
  const [navigationMode, setNavigationMode] = useState<NavigationMode>('orbit');
  const [dockOpen, setDockOpen] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [savingQuickEdit, setSavingQuickEdit] = useState(false);
  const [quickSavedMsg, setQuickSavedMsg] = useState<string | null>(null);

  const requestCounterRef = useRef(1);
  const [cameraRequest, setCameraRequest] = useState<CameraRequest | null>(null);

  const selectedAsset = useMemo(
    () => (selectedAssetCode ? assets.find((a) => a.code === selectedAssetCode) ?? null : null),
    [assets, selectedAssetCode],
  );

  const [editCondition, setEditCondition] = useState<ConditionLevel>('Good');
  const [editStatus, setEditStatus] = useState<ProjectStatus>('Operational');

  useEffect(() => {
    if (selectedAsset) {
      setEditCondition(selectedAsset.condition);
      setEditStatus(selectedAsset.status);
      setQuickSavedMsg(null);
    }
  }, [selectedAsset]);

  const filteredAssets = useMemo(
    () =>
      activeCategoryFilter === 'all'
        ? assets
        : assets.filter((a) => a.category === activeCategoryFilter),
    [assets, activeCategoryFilter],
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

  // Focus on an asset when navigated from Dashboard, GIS Map, Smart Alerts, or Infrastructure CRUD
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

  const handleSaveQuickStatus = async () => {
    if (!selectedAsset) return;
    setSavingQuickEdit(true);
    setQuickSavedMsg(null);
    const scoreMap: Record<ConditionLevel, number> = {
      Optimal: 93,
      Good: 82,
      Moderate: 64,
      Critical: 42,
    };
    try {
      await onQuickUpdateAsset(selectedAsset.id, {
        condition: editCondition,
        conditionScore: scoreMap[editCondition],
        status: editStatus,
      });
      setQuickSavedMsg('Synced to SQLite & 3D Twin');
    } finally {
      setSavingQuickEdit(false);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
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
    if (outageSimulated) {
      return (
        <>
          <span className="font-semibold text-rose-400">GRID OUTAGE SIMULATED:</span>{' '}
          <span className="text-slate-200">
            11kV Transformer offline · Solar microgrid &amp; rooftop homes supplying critical backup
          </span>
        </>
      );
    }
    switch (visualizationMode) {
      case 'health':
        return (
          <>
            <span className="font-medium text-white">Infrastructure Health:</span>{' '}
            <span className="text-emerald-300">Normal</span> ·{' '}
            <span className="text-amber-300">Warning</span> ·{' '}
            <span className="text-rose-400">Critical</span> (SQLite synced)
          </>
        );
      case 'water':
        return (
          <>
            <span className="font-medium text-white">Water &amp; Drainage Network:</span>{' '}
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
            <span className="font-medium text-white">Electricity &amp; Solar Grid:</span>{' '}
            <span className="text-amber-300">Solar Trunk ({solarShare}% share)</span> ·{' '}
            <span className="text-emerald-300">11kV Utility Poles &amp; Transformer</span>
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
            <span className="font-medium text-white">Master Plan ({assets.length} DB Assets):</span>{' '}
            <span className="text-emerald-300">Normal</span> ·{' '}
            <span className="text-amber-300">Warning</span> ·{' '}
            <span className="text-rose-400">Critical</span> — Click any building to inspect &amp; update
          </>
        );
    }
  }, [outageSimulated, visualizationMode, activeWaterSim.distributionLossPct, snapshot.village, projects.length, assets.length]);

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-teal-300/90">
            Interactive 3D Smart Village Digital Twin · Database-Synchronized React Three Fiber Master Plan
          </p>
          <h1 className="mt-0.5 font-display text-2xl font-semibold text-white">
            3D Digital Twin — {snapshot.village.name}
          </h1>
        </div>
        <p className="text-xs text-slate-400">
          {navigationMode === 'walkthrough'
            ? 'WASD / Arrows Move · Drag Mouse to Look · Esc Exit Walkthrough'
            : 'Left-drag Rotate · Right-drag Pan · Scroll Zoom · Click Any Building to Inspect'}
        </p>
      </div>

      {/* Infrastructure Category Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <span className="inline-flex items-center gap-1 text-xs text-slate-400 pr-1 shrink-0">
          <Filter className="h-3.5 w-3.5 text-teal-400" /> Filter:
        </span>
        {CATEGORY_FILTERS.map((cat) => {
          const active = activeCategoryFilter === cat.id;
          const count =
            cat.id === 'all' ? assets.length : assets.filter((a) => a.category === cat.id).length;
          return (
            <button
              key={cat.id}
              type="button"
              data-testid={`filter-cat-${cat.id}`}
              onClick={() => setActiveCategoryFilter(cat.id)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 border ${
                active
                  ? 'bg-teal-500/20 border-teal-400/60 text-teal-200'
                  : 'bg-[#0E1A2E] border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
              }`}
            >
              {cat.label} <span className="font-mono text-[10px] opacity-75">({count})</span>
            </button>
          );
        })}
      </div>

      {/* Full-Bleed Unobstructed 3D Viewport */}
      <div
        data-testid="village-3d-viewport"
        data-visualization-mode={visualizationMode}
        data-navigation-mode={navigationMode}
        data-lighting-mode={lightingMode}
        data-category-filter={activeCategoryFilter}
        data-selected-asset={selectedAsset?.code ?? 'none'}
        className="relative h-[640px] w-full overflow-hidden rounded-xl border border-slate-800 bg-[#D4E4F2]"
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
            activeCategoryFilter={activeCategoryFilter}
            outageSimulated={outageSimulated}
            waterLevelPct={waterLevelPct}
            cameraRequest={cameraRequest}
            onSelectAssetCode={handleSelectAssetCode}
            onHoverAssetCode={setHoveredAssetCode}
            onWebglError={setWebglError}
          />
        </div>

        {webglError && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0B1526] p-6 text-center">
            <AlertTriangle className="h-8 w-8 text-amber-400 mb-3" />
            <p className="text-sm font-medium text-white">{webglError}</p>
          </div>
        )}

        {/* Top-Left Compact Mode Legend (No backdrop-blur over WebGL) */}
        <div className="pointer-events-none absolute top-4 left-4 z-10 max-w-[calc(100%-26rem)] rounded-lg bg-[#0A1324]/92 border border-slate-700/80 px-3.5 py-2 text-xs text-slate-300 shadow-lg">
          {modeLegendText}
        </div>

        {/* Top-Right Compact Navigation, Outage & Atmosphere Controls */}
        <div className="absolute top-4 right-4 z-10 flex items-center gap-1.5">
          <button
            type="button"
            data-testid="btn-3d-outage-toggle"
            onClick={() => onToggleOutage(!outageSimulated)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium shadow-lg transition-colors whitespace-nowrap ${
              outageSimulated
                ? 'bg-rose-500 border-rose-300 text-white font-semibold'
                : 'bg-[#0A1324]/92 border-slate-700/80 text-slate-200 hover:border-rose-400/70 hover:text-white'
            }`}
          >
            <PowerOff className="h-3.5 w-3.5" />
            {outageSimulated ? 'Restore Grid' : 'Test Outage'}
          </button>

          <button
            type="button"
            data-testid="btn-walkthrough-toggle"
            onClick={handleToggleWalkthrough}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium shadow-lg transition-colors whitespace-nowrap ${
              navigationMode === 'walkthrough'
                ? 'bg-teal-500 border-teal-300 text-slate-950 font-semibold'
                : 'bg-[#0A1324]/92 border-slate-700/80 text-slate-200 hover:border-teal-400/70 hover:text-white'
            }`}
          >
            {navigationMode === 'walkthrough' ? (
              <>
                <Compass className="h-3.5 w-3.5" /> Exit Walk
              </>
            ) : (
              <>
                <Footprints className="h-3.5 w-3.5 text-teal-300" /> Walkthrough
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="btn-lighting-toggle"
            onClick={() => setLightingMode((m) => (m === 'day' ? 'dusk' : 'day'))}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1324]/92 border border-slate-700/80 px-2.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white shadow-lg whitespace-nowrap"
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
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A1324]/92 border border-slate-700/80 px-2.5 py-2 text-xs font-medium text-slate-200 hover:border-slate-500 hover:text-white shadow-lg whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset
          </button>
        </div>

        {/* Subtle Walkthrough Compass Banner */}
        {navigationMode === 'walkthrough' && (
          <div
            data-testid="walkthrough-hud-banner"
            className="pointer-events-none absolute top-16 left-4 z-10 rounded-lg bg-[#0A1324]/92 border border-teal-500/40 px-3.5 py-2 text-xs text-slate-200 shadow-lg"
          >
            <span className="font-semibold text-teal-300">Street-Level Exploration</span> · Use{' '}
            <span className="font-mono text-white">W A S D</span> or Arrow keys to walk · Drag mouse to look
          </div>
        )}

        {/* On-Click Database-Connected Building Inspector Card */}
        {selectedAsset && (
          <div
            data-testid="asset-inspector-card"
            className="absolute top-16 left-4 z-10 w-[355px] max-w-[calc(100%-2rem)] max-h-[calc(100%-9rem)] overflow-y-auto rounded-xl bg-[#0A1324]/95 border border-slate-700/90 p-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-mono text-teal-300">
                  <span>DB #{selectedAsset.id}</span>
                  <span aria-hidden="true">·</span>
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
            <div className="mt-3 grid grid-cols-2 gap-2 text-xs border-b border-slate-800 pb-3">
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
                              ? 'text-teal-300'
                              : 'text-slate-100'
                    }`}
                  >
                    {metric.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Quick Live SQLite Status Sync Control */}
            <div className="mt-3 rounded-lg bg-slate-900/70 border border-slate-800 p-2.5 space-y-2">
              <p className="text-[11px] font-medium text-slate-300">
                Quick Live DB Update (Syncs 3D + Alerts + Dashboard)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <select
                  aria-label="Update condition"
                  value={editCondition}
                  onChange={(e) => setEditCondition(e.target.value as ConditionLevel)}
                  className="rounded bg-[#08101E] border border-slate-700 px-2 py-1 text-xs text-slate-200 focus:border-teal-400 focus:outline-none"
                >
                  <option value="Optimal">Optimal (Normal)</option>
                  <option value="Good">Good (Normal)</option>
                  <option value="Moderate">Moderate (Warning)</option>
                  <option value="Critical">Critical (Alert)</option>
                </select>
                <select
                  aria-label="Update operational status"
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as ProjectStatus)}
                  className="rounded bg-[#08101E] border border-slate-700 px-2 py-1 text-xs text-slate-200 focus:border-teal-400 focus:outline-none"
                >
                  <option value="Operational">Operational</option>
                  <option value="In Progress">In Progress</option>
                  <option value="Planned">Planned</option>
                  <option value="Maintenance Required">Maintenance Req.</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="btn-3d-quick-save"
                  disabled={savingQuickEdit}
                  onClick={handleSaveQuickStatus}
                  className="inline-flex items-center gap-1 rounded bg-teal-500 hover:bg-teal-400 px-2.5 py-1 text-xs font-semibold text-slate-950 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" /> {savingQuickEdit ? 'Syncing...' : 'Save to DB'}
                </button>
                {quickSavedMsg && (
                  <span className="text-[11px] text-emerald-300">{quickSavedMsg}</span>
                )}
              </div>
            </div>

            <p className="mt-2.5 text-xs text-slate-300 leading-relaxed">
              {selectedAsset.notes || 'Operational inspection logged.'}
            </p>

            <div className="mt-3 flex items-center justify-between text-[11px]">
              <span className="text-slate-400 font-mono">
                {selectedAsset.latitude.toFixed(4)}°N, {selectedAsset.longitude.toFixed(4)}°E
              </span>
              <button
                type="button"
                onClick={onEditInRegistry}
                className="font-medium text-teal-300 hover:text-teal-200 whitespace-nowrap"
              >
                Full Registry
              </button>
            </div>
          </div>
        )}

        {/* Unified Collapsible Bottom Control Dock */}
        <div className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2 w-[min(1060px,calc(100%-2rem))] flex flex-col items-center">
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
              {/* Row 1: 5 Digital Twin Visualization Modes + Asset Selector */}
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
                            ? 'bg-teal-500 text-slate-950 font-semibold'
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
                  className="rounded-md bg-[#08101E] border border-slate-700 px-2.5 py-1.5 text-xs text-slate-200 max-w-[210px] focus:border-teal-400 focus:outline-none shrink-0"
                >
                  <option value="">
                    {activeCategoryFilter === 'all'
                      ? `All DB Assets (${assets.length})...`
                      : `Filtered (${filteredAssets.length})...`}
                  </option>
                  {filteredAssets.map((a) => (
                    <option key={a.id} value={a.code}>
                      #{a.id} {a.code} — {a.name}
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
                        className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-teal-500/20 text-teal-200 border border-teal-400/50'
                            : 'bg-slate-800/75 text-slate-300 hover:bg-slate-700 hover:text-white'
                        }`}
                      >
                        {lm.label}
                      </button>
                    );
                  })}
                </div>

                <span className="hidden lg:inline text-[11px] font-mono text-slate-400 whitespace-nowrap shrink-0">
                  {snapshot.village.totalHouseholds.toLocaleString()} Homes · {waterLevelPct}% Water
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
