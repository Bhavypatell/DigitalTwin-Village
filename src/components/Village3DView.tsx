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
import { computeVillageKPIs, runWaterSimulation } from '../lib/simulation';
import {
  buildAssetInspectorMetrics,
  DEFAULT_ISOMETRIC_CAMERA,
  resolveAssetAnchor,
  type DigitalTwinMode,
} from '../lib/villageMasterPlan';
import type {
  AssetCategory,
  ConditionLevel,
  ElectricitySupplyStatus,
  InfrastructureAsset,
  ProjectStatus,
  VillageSnapshot,
  WaterSimulationInput,
  WaterSimulationResult,
  WaterSupplyStatus,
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
  onFetchLatestAsset?: (idOrCode: number | string) => Promise<InfrastructureAsset | null>;
  onQuickUpdateAsset: (
    id: number,
    payload: {
      condition: ConditionLevel;
      conditionScore: number;
      status: ProjectStatus;
      waterStatus?: WaterSupplyStatus;
      electricityStatus?: ElectricitySupplyStatus;
    },
  ) => Promise<void>;
  onToggleOutage: (outageSimulated: boolean) => Promise<void>;
}

const MODE_OPTIONS: Array<{
  id: DigitalTwinMode;
  label: string;
  shortLabel: string;
  icon: typeof Layers;
}> = [
  { id: 'normal', label: 'Master Plan', shortLabel: 'Plan', icon: Layers },
  { id: 'health', label: 'Asset Health', shortLabel: 'Health', icon: Activity },
  { id: 'water', label: 'Water Network', shortLabel: 'Water', icon: Droplets },
  { id: 'energy', label: 'Power Grid', shortLabel: 'Grid', icon: Zap },
  { id: 'projects', label: 'Works & Sites', shortLabel: 'Works', icon: HardHat },
];

const CATEGORY_FILTERS: Array<{ id: 'all' | AssetCategory; label: string }> = [
  { id: 'all', label: 'All Sectors' },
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
  { code: 'HOUSE-001', label: 'HOUSE-001' },
  { code: 'WATER-TANK-001', label: 'Water Tank' },
  { code: 'TREATMENT-001', label: 'Treatment' },
  { code: 'SCHOOL-001', label: 'School' },
  { code: 'HOSPITAL-001', label: 'Hospital' },
  { code: 'TRANSFORMER-001', label: 'Transformer' },
  { code: 'SOLAR-001', label: 'Solar Plant' },
  { code: 'WASTE-001', label: 'Waste Center' },
];

export function Village3DView({
  snapshot,
  activeWaterSim,
  initialFocusAssetId,
  onClearInitialFocus,
  onEditInRegistry,
  onFetchLatestAsset,
  onQuickUpdateAsset,
  onToggleOutage,
}: Village3DViewProps) {
  const assets = snapshot.infrastructure;
  const projects = snapshot.developmentProjects;
  const outageSimulated = snapshot.village.outageSimulated;
  const activeBackendWaterSim = snapshot.activeWaterSimulation;

  const effectiveWaterInput =
    (activeBackendWaterSim?.inputs as WaterSimulationInput | undefined) ?? activeWaterSim;
  const waterSimResult = useMemo(
    () =>
      (activeBackendWaterSim?.outputs as WaterSimulationResult | undefined) ??
      runWaterSimulation(effectiveWaterInput),
    [activeBackendWaterSim, effectiveWaterInput],
  );
  const waterLevelPct = Math.max(
    18,
    Math.min(100, Math.round(waterSimResult.waterAvailabilityPct)),
  );
  const esrReservePct = useMemo(
    () => computeVillageKPIs(snapshot).waterStoragePct,
    [snapshot],
  );
  const waterShortageSimulated =
    Boolean(activeBackendWaterSim) &&
    (waterSimResult.dailyShortageLpd > 0 || waterSimResult.waterAvailabilityPct < 88);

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

  useEffect(() => {
    if (selectedAssetCode && !selectedAsset) {
      setSelectedAssetCode(null);
    }
  }, [selectedAssetCode, selectedAsset]);

  const [editCondition, setEditCondition] = useState<ConditionLevel>('Good');
  const [editStatus, setEditStatus] = useState<ProjectStatus>('Operational');
  const [editWaterStatus, setEditWaterStatus] = useState<WaterSupplyStatus>('Available');
  const [editElectricityStatus, setEditElectricityStatus] =
    useState<ElectricitySupplyStatus>('Connected');

  useEffect(() => {
    if (selectedAsset) {
      setEditCondition(selectedAsset.condition);
      setEditStatus(selectedAsset.status);
      setEditWaterStatus(selectedAsset.waterStatus);
      setEditElectricityStatus(selectedAsset.electricityStatus);
      setQuickSavedMsg(null);
    }
  }, [selectedAsset]);

  const relatedAlerts = useMemo(() => {
    if (!selectedAsset) return [];
    return snapshot.alerts.filter(
      (alert) =>
        alert.status !== 'Resolved' &&
        (alert.relatedAssetId === selectedAsset.id ||
          alert.relatedAssetCode === selectedAsset.code ||
          alert.title.includes(selectedAsset.code) ||
          alert.detail.includes(selectedAsset.code)),
    );
  }, [selectedAsset, snapshot.alerts]);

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
        ? buildAssetInspectorMetrics(selectedAsset, snapshot, waterSimResult).filter(
            (m) => m.label !== 'Water Availability' && m.label !== 'Electricity Status',
          )
        : [],
    [selectedAsset, snapshot, waterSimResult],
  );

  const selectedZoneName = useMemo(() => {
    if (!selectedAsset) return '';
    return resolveAssetAnchor(selectedAsset).zoneName;
  }, [selectedAsset]);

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
      if (onFetchLatestAsset) {
        void onFetchLatestAsset(match.code);
      }
      if (navigationMode === 'orbit') {
        requestCounterRef.current += 1;
        setCameraRequest(getCameraRequestForAsset(match, requestCounterRef.current));
      }
    },
    [assets, navigationMode, onFetchLatestAsset],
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
        waterStatus: editWaterStatus,
        electricityStatus: editElectricityStatus,
      });
      setQuickSavedMsg('Synced to SQLite & Live Twin');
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
          <span className="font-mono font-semibold text-critical">GRID OUTAGE SIMULATED:</span>{' '}
          <span className="text-ink-secondary">
            11kV Transformer offline · Solar microgrid supplying critical backup
          </span>
        </>
      );
    }
    if (waterShortageSimulated && activeBackendWaterSim) {
      return (
        <>
          <span className="font-mono font-semibold text-critical">WATER SHORTAGE SIMULATED:</span>{' '}
          <span className="text-ink-secondary">
            {activeBackendWaterSim.label} · ESR Reserve {waterLevelPct}%
          </span>
        </>
      );
    }
    switch (visualizationMode) {
      case 'health':
        return (
          <>
            <span className="font-mono font-semibold text-ink">HEALTH AUDIT:</span>{' '}
            <span className="text-ok">Normal</span> ·{' '}
            <span className="text-signal">Warning</span> ·{' '}
            <span className="text-critical">Critical</span>
          </>
        );
      case 'water':
        return (
          <>
            <span className="font-mono font-semibold text-ink">HYDRAULIC NETWORK:</span>{' '}
            <span className="text-blueprint">Treated Mains</span> ·{' '}
            <span className="text-critical">
              Riser Leak ({effectiveWaterInput.distributionLossPct.toFixed(1)}% NRW)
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
            <span className="font-mono font-semibold text-ink">11kV &amp; SOLAR GRID:</span>{' '}
            <span className="text-signal">Solar Trunk ({solarShare}%)</span> ·{' '}
            <span className="text-olive">Utility Feeders</span>
          </>
        );
      }
      case 'projects':
        return (
          <>
            <span className="font-mono font-semibold text-ink">CAPITAL WORKS:</span>{' '}
            <span className="text-signal">In Progress</span> ·{' '}
            <span className="text-blueprint">Planned</span> ·{' '}
            <span className="text-ok">Completed</span> ({projects.length} sites)
          </>
        );
      default:
        return (
          <>
            <span className="font-mono font-semibold text-ink">
              SURVEY MASTER PLAN ({assets.length} ASSETS):
            </span>{' '}
            <span className="text-ok">Normal</span> ·{' '}
            <span className="text-signal">Warning</span> ·{' '}
            <span className="text-critical">Critical</span>
          </>
        );
    }
  }, [
    outageSimulated,
    waterShortageSimulated,
    activeBackendWaterSim,
    waterLevelPct,
    visualizationMode,
    effectiveWaterInput.distributionLossPct,
    snapshot.village,
    projects.length,
    assets.length,
  ]);

  const activeLat = selectedAsset ? selectedAsset.latitude : snapshot.village.latitude;
  const activeLon = selectedAsset ? selectedAsset.longitude : snapshot.village.longitude;

  return (
    <div className="space-y-4">
      {/* Architectural Workstation Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between border-b border-hairline pb-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-olive">
            SPATIAL WORKSTATION · WGS84 {activeLat.toFixed(4)}°N {activeLon.toFixed(4)}°E · ELEV +42.4m ASL
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-ink">
            3D Digital Twin — {snapshot.village.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] text-ink-muted">
          <span>SCALE 1:500</span>
          <span aria-hidden="true">·</span>
          <span>
            {navigationMode === 'walkthrough'
              ? 'WASD MOVE · DRAG LOOK · ESC EXIT'
              : 'L-DRAG ORBIT · R-DRAG PAN · SCROLL ZOOM'}
          </span>
        </div>
      </div>

      {/* Crisp Segmented Category Filter Rail */}
      <div className="flex flex-wrap items-center gap-1 pb-0.5">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-ink-muted pr-1.5 shrink-0">
          <Filter className="h-3.5 w-3.5 text-olive" /> Sector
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
              className={`rounded-[2px] px-2 py-1 text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 border ${
                active
                  ? 'bg-forest text-warmwhite border-forest dark:bg-signal-fill dark:text-forest dark:border-signal-fill font-medium'
                  : 'bg-surface border-hairline text-ink-secondary hover:border-hairline-strong hover:text-ink'
              }`}
            >
              {cat.label} <span className="opacity-70">[{count}]</span>
            </button>
          );
        })}
      </div>

      {/* Geospatial 3D Viewport Frame */}
      <div
        data-testid="village-3d-viewport"
        data-visualization-mode={visualizationMode}
        data-navigation-mode={navigationMode}
        data-lighting-mode={lightingMode}
        data-category-filter={activeCategoryFilter}
        data-selected-asset={selectedAsset?.code ?? 'none'}
        data-water-level-pct={waterLevelPct}
        data-water-simulated={waterShortageSimulated ? 'true' : 'false'}
        className="relative h-[650px] w-full overflow-hidden rounded-[2px] border border-hairline-strong/50 bg-[#E4E1D5]"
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
            waterShortageSimulated={waterShortageSimulated}
            waterLevelPct={waterLevelPct}
            cameraRequest={cameraRequest}
            onSelectAssetCode={handleSelectAssetCode}
            onHoverAssetCode={setHoveredAssetCode}
            onWebglError={setWebglError}
          />
        </div>

        {webglError && (
          <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-surface p-6 text-center">
            <AlertTriangle className="h-8 w-8 text-signal mb-3" />
            <p className="text-sm font-medium text-ink">{webglError}</p>
          </div>
        )}

        {/* Top-Left Survey Mode Legend (Solid Surface, Zero Backdrop-Blur) */}
        <div className="pointer-events-none absolute top-3.5 left-3.5 z-10 max-w-[calc(100%-27rem)] rounded-[2px] bg-surface border border-hairline-strong/40 px-3 py-1.5 text-xs text-ink shadow-sm">
          {modeLegendText}
        </div>

        {/* Top-Right Workstation Instrument Controls */}
        <div className="absolute top-3.5 right-3.5 z-10 flex items-center gap-1.5">
          <button
            type="button"
            data-testid="btn-3d-outage-toggle"
            onClick={() => onToggleOutage(!outageSimulated)}
            className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1.5 text-[11px] font-mono font-medium transition-colors whitespace-nowrap shadow-sm ${
              outageSimulated
                ? 'bg-critical border-critical text-warmwhite'
                : 'bg-surface border-hairline-strong/40 text-ink hover:border-signal-fill'
            }`}
          >
            <PowerOff className="h-3.5 w-3.5" />
            {outageSimulated ? 'Restore Grid' : 'Test Outage'}
          </button>

          <button
            type="button"
            data-testid="btn-walkthrough-toggle"
            onClick={handleToggleWalkthrough}
            className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1.5 text-[11px] font-mono font-medium transition-colors whitespace-nowrap shadow-sm ${
              navigationMode === 'walkthrough'
                ? 'bg-signal-fill border-signal-fill text-forest font-semibold'
                : 'bg-surface border-hairline-strong/40 text-ink hover:border-signal-fill'
            }`}
          >
            {navigationMode === 'walkthrough' ? (
              <>
                <Compass className="h-3.5 w-3.5" /> Exit Walk
              </>
            ) : (
              <>
                <Footprints className="h-3.5 w-3.5 text-olive" /> Walkthrough
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="btn-lighting-toggle"
            onClick={() => setLightingMode((m) => (m === 'day' ? 'dusk' : 'day'))}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-surface border border-hairline-strong/40 px-2.5 py-1.5 text-[11px] font-mono font-medium text-ink hover:border-hairline-strong shadow-sm whitespace-nowrap"
          >
            {lightingMode === 'day' ? (
              <>
                <Moon className="h-3.5 w-3.5 text-blueprint" /> Dusk
              </>
            ) : (
              <>
                <Sun className="h-3.5 w-3.5 text-signal-fill" /> Day
              </>
            )}
          </button>

          <button
            type="button"
            data-testid="btn-reset-camera"
            onClick={handleResetCamera}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-surface border border-hairline-strong/40 px-2.5 py-1.5 text-[11px] font-mono font-medium text-ink hover:border-hairline-strong shadow-sm whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5 text-olive" /> Reset
          </button>
        </div>

        {/* Top-Right Below Buttons: Geospatial Datum & Scale Reticle */}
        <div className="pointer-events-none hidden md:flex flex-col items-end gap-1 absolute top-14 right-3.5 z-10 rounded-[2px] bg-surface/95 border border-hairline px-2.5 py-2 font-mono text-[10px] text-ink-muted">
          <div className="flex items-center gap-2 text-ink">
            <span>N 000°</span>
            <span aria-hidden="true">|</span>
            <span>ELEV +42.4m</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span>0</span>
            <span className="inline-flex h-1.5 w-14 border-x border-b border-ink-secondary">
              <span className="w-1/2 bg-ink-secondary h-full" />
            </span>
            <span>50m</span>
          </div>
        </div>

        {/* Street-Level Walkthrough Telemetry Banner */}
        {navigationMode === 'walkthrough' && (
          <div
            data-testid="walkthrough-hud-banner"
            className="pointer-events-none absolute top-14 left-3.5 z-10 rounded-[2px] bg-surface border border-signal-fill px-3 py-1.5 text-xs text-ink shadow-sm"
          >
            <span className="font-mono font-semibold text-signal">STREET SURVEY MODE</span> ·{' '}
            <span className="font-mono text-ink">W A S D</span> / Arrows move · Drag to look · Esc exits
          </div>
        )}

        {/* Technical Database-Connected Building Inspector Panel */}
        {selectedAsset && (
          <div
            data-testid="asset-inspector-card"
            className="absolute top-14 left-3.5 z-10 w-[356px] max-w-[calc(100%-2rem)] max-h-[calc(100%-13.5rem)] overflow-y-auto rounded-[2px] bg-surface border border-hairline-strong p-4 shadow-xl"
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-hairline">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-signal">
                  <span>DB #{selectedAsset.id}</span>
                  <span aria-hidden="true">·</span>
                  <span data-testid="inspector-asset-code" className="font-semibold">
                    {selectedAsset.code}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="text-ink-muted">v{selectedAsset.version}</span>
                </div>
                <h2 className="mt-0.5 font-display text-base font-bold text-ink leading-snug">
                  {selectedAsset.name}
                </h2>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] font-mono text-ink-muted">
                  <MapPin className="h-3 w-3 shrink-0 text-olive" />
                  <span className="truncate">{selectedZoneName}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedAssetCode(null)}
                aria-label="Close asset inspector"
                className="rounded-[2px] p-1 text-ink-muted hover:bg-surface-alt hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Condition + Status Ledger Row */}
            <div className="mt-3 flex items-center justify-between border border-hairline bg-surface-alt px-3 py-2 text-xs">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                  Condition{' '}
                </span>
                <span
                  data-testid="inspector-condition"
                  className={`font-mono font-semibold ${
                    selectedAsset.condition === 'Critical'
                      ? 'text-critical'
                      : selectedAsset.condition === 'Moderate'
                        ? 'text-signal'
                        : selectedAsset.condition === 'Optimal'
                          ? 'text-ok'
                          : 'text-blueprint'
                  }`}
                >
                  {selectedAsset.condition} ({selectedAsset.conditionScore}/100)
                </span>
              </div>
              <span data-testid="inspector-status" className="font-mono text-[11px] text-ink-secondary">
                {selectedAsset.status}
              </span>
            </div>

            {/* Authoritative Utility Status Grid */}
            <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
              <div className="border border-hairline bg-surface-alt px-2.5 py-1.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                  Water Supply
                </p>
                <p
                  data-testid="inspector-water-status"
                  className={`mt-0.5 font-mono text-xs font-semibold ${
                    selectedAsset.waterStatus === 'Disconnected' ||
                    selectedAsset.waterStatus === 'Shortage'
                      ? 'text-critical'
                      : selectedAsset.waterStatus === 'Low Pressure'
                        ? 'text-signal'
                        : 'text-ok'
                  }`}
                >
                  {selectedAsset.waterStatus}
                </p>
              </div>
              <div className="border border-hairline bg-surface-alt px-2.5 py-1.5">
                <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                  Electricity
                </p>
                <p
                  data-testid="inspector-electricity-status"
                  className={`mt-0.5 font-mono text-xs font-semibold ${
                    selectedAsset.electricityStatus === 'Outage'
                      ? 'text-critical'
                      : selectedAsset.electricityStatus === 'Voltage Drop'
                        ? 'text-signal'
                        : 'text-ok'
                  }`}
                >
                  {selectedAsset.electricityStatus}
                </p>
              </div>
            </div>

            {/* Related Active Alerts */}
            {relatedAlerts.length > 0 && (
              <div
                data-testid="inspector-related-alerts"
                className="mt-2.5 border border-critical/60 bg-critical/10 px-2.5 py-2 space-y-1"
              >
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-critical">
                  Active Alerts ({relatedAlerts.length})
                </p>
                {relatedAlerts.slice(0, 3).map((alert) => (
                  <p key={alert.id} className="text-[11px] text-ink leading-snug">
                    · {alert.title}
                  </p>
                ))}
              </div>
            )}

            {/* Domain Telemetry Matrix */}
            <div className="mt-3 grid grid-cols-2 gap-px bg-hairline border border-hairline text-xs">
              {selectedMetrics.map((metric) => (
                <div key={metric.label} className="bg-surface px-2.5 py-2">
                  <p className="font-mono text-[10px] text-ink-muted">{metric.label}</p>
                  <p
                    className={`mt-0.5 font-mono text-xs font-medium tabular-nums ${
                      metric.tone === 'critical'
                        ? 'text-critical'
                        : metric.tone === 'warn'
                          ? 'text-signal'
                          : metric.tone === 'good'
                            ? 'text-ok'
                            : metric.tone === 'accent'
                              ? 'text-blueprint'
                              : 'text-ink'
                    }`}
                  >
                    {metric.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Quick Live SQLite Status Sync Control */}
            <div className="mt-3 border border-hairline bg-surface-alt p-2.5 space-y-2">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                Live SQLite Authority Override
              </p>
              <div className="grid grid-cols-2 gap-1.5">
                <div className="space-y-0.5">
                  <span className="block font-mono text-[9px] uppercase tracking-wider text-ink-muted">
                    Condition
                  </span>
                  <select
                    aria-label="Update condition"
                    value={editCondition}
                    onChange={(e) => setEditCondition(e.target.value as ConditionLevel)}
                    className="w-full rounded-[2px] bg-surface border border-hairline px-2 py-1 text-[11px] font-mono text-ink focus:border-signal-fill focus:outline-none"
                  >
                    <option value="Optimal">Optimal</option>
                    <option value="Good">Good</option>
                    <option value="Moderate">Moderate</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
                <div className="space-y-0.5">
                  <span className="block font-mono text-[9px] uppercase tracking-wider text-ink-muted">
                    Status
                  </span>
                  <select
                    aria-label="Update operational status"
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as ProjectStatus)}
                    className="w-full rounded-[2px] bg-surface border border-hairline px-2 py-1 text-[11px] font-mono text-ink focus:border-signal-fill focus:outline-none"
                  >
                    <option value="Operational">Operational</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Planned">Planned</option>
                    <option value="Maintenance Required">Maintenance Req.</option>
                  </select>
                </div>
                <div className="space-y-0.5">
                  <span className="block font-mono text-[9px] uppercase tracking-wider text-ink-muted">
                    Water
                  </span>
                  <select
                    aria-label="Update water status"
                    data-testid="inspector-edit-water"
                    value={editWaterStatus}
                    onChange={(e) => setEditWaterStatus(e.target.value as WaterSupplyStatus)}
                    className="w-full rounded-[2px] bg-surface border border-hairline px-2 py-1 text-[11px] font-mono text-ink focus:border-signal-fill focus:outline-none"
                  >
                    <option value="Available">Available</option>
                    <option value="Low Pressure">Low Pressure</option>
                    <option value="Shortage">Shortage</option>
                    <option value="Disconnected">Disconnected</option>
                  </select>
                </div>
                <div className="space-y-0.5">
                  <span className="block font-mono text-[9px] uppercase tracking-wider text-ink-muted">
                    Power
                  </span>
                  <select
                    aria-label="Update electricity status"
                    data-testid="inspector-edit-electricity"
                    value={editElectricityStatus}
                    onChange={(e) =>
                      setEditElectricityStatus(e.target.value as ElectricitySupplyStatus)
                    }
                    className="w-full rounded-[2px] bg-surface border border-hairline px-2 py-1 text-[11px] font-mono text-ink focus:border-signal-fill focus:outline-none"
                  >
                    <option value="Connected">Connected</option>
                    <option value="Solar Backup">Solar Backup</option>
                    <option value="Voltage Drop">Voltage Drop</option>
                    <option value="Outage">Outage</option>
                  </select>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="btn-3d-quick-save"
                  disabled={savingQuickEdit}
                  onClick={handleSaveQuickStatus}
                  className="inline-flex items-center gap-1 rounded-[2px] bg-signal-fill hover:opacity-90 px-2.5 py-1 text-xs font-mono font-semibold text-forest disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" /> {savingQuickEdit ? 'Syncing...' : 'Save to DB'}
                </button>
                {quickSavedMsg && (
                  <span className="font-mono text-[10px] text-ok">{quickSavedMsg}</span>
                )}
              </div>
            </div>

            <p className="mt-2.5 text-xs text-ink-secondary leading-relaxed">
              {selectedAsset.notes || 'Operational inspection logged.'}
            </p>

            <div className="mt-3 pt-2 border-t border-hairline flex items-center justify-between text-[11px] font-mono">
              <span className="text-ink-muted">
                {selectedAsset.latitude.toFixed(4)}°N, {selectedAsset.longitude.toFixed(4)}°E
              </span>
              <button
                type="button"
                onClick={onEditInRegistry}
                className="font-medium text-signal hover:underline whitespace-nowrap"
              >
                Open Registry →
              </button>
            </div>
          </div>
        )}

        {/* Collapsible Neo-Industrial Bottom Command Dock */}
        <div className="absolute bottom-3.5 left-1/2 z-10 -translate-x-1/2 w-[min(1060px,calc(100%-2rem))] flex flex-col items-center">
          <button
            type="button"
            onClick={() => setDockOpen((v) => !v)}
            className="mb-1 inline-flex items-center gap-1.5 rounded-[2px] bg-surface border border-hairline-strong/40 px-3 py-0.5 text-[10px] font-mono uppercase tracking-wider text-ink-muted hover:text-ink"
          >
            {dockOpen ? (
              <>
                <ChevronDown className="h-3 w-3" /> Hide Instrument Dock (H)
              </>
            ) : (
              <>
                <ChevronUp className="h-3 w-3" /> Show Instrument Dock (H)
              </>
            )}
          </button>

          {dockOpen && (
            <div className="w-full rounded-[2px] bg-surface border border-hairline-strong/50 px-3 py-2 shadow-xl space-y-2">
              {/* Row 1: 5 Twin Layers + DB Asset Picker */}
              <div className="flex items-center justify-between gap-2 overflow-x-auto">
                <div className="flex items-center gap-1 shrink-0">
                  <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-wider text-ink-muted pr-1.5">
                    Layer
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
                        className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1 text-xs font-mono transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-forest text-warmwhite border-forest dark:bg-signal-fill dark:text-forest dark:border-signal-fill font-semibold'
                            : 'bg-surface-alt border-hairline text-ink-secondary hover:border-hairline-strong hover:text-ink'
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
                  data-testid="select-3d-asset"
                  value={selectedAssetCode ?? ''}
                  onChange={(e) => {
                    const code = e.target.value;
                    if (code) {
                      handleSelectAssetCode(code);
                    } else {
                      setSelectedAssetCode(null);
                    }
                  }}
                  className="rounded-[2px] bg-surface-alt border border-hairline px-2.5 py-1 text-xs font-mono text-ink max-w-[220px] focus:border-signal-fill focus:outline-none shrink-0"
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

              {/* Row 2: Quick Landmark Focus Coordinates */}
              <div className="flex items-center justify-between gap-2 border-t border-hairline pt-2 overflow-x-auto">
                <div className="flex items-center gap-1 shrink-0">
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-ink-muted pr-1.5 whitespace-nowrap">
                    <Building2 className="h-3 w-3 text-olive" /> Focus
                  </span>
                  {QUICK_LANDMARKS.map((lm) => {
                    const isSelected = selectedAssetCode === lm.code;
                    return (
                      <button
                        key={lm.code}
                        type="button"
                        data-testid={`focus-btn-${lm.code}`}
                        onClick={() => handleSelectAssetCode(lm.code)}
                        className={`rounded-[2px] border px-2 py-0.5 text-[11px] font-mono transition-colors whitespace-nowrap shrink-0 ${
                          isSelected
                            ? 'bg-signal-fill/15 text-signal border-signal-fill font-medium'
                            : 'bg-surface-alt border-hairline text-ink-secondary hover:border-hairline-strong hover:text-ink'
                        }`}
                      >
                        {lm.label}
                      </button>
                    );
                  })}
                </div>

                <span className="hidden lg:inline font-mono text-[10px] text-ink-muted whitespace-nowrap shrink-0">
                  {snapshot.village.totalHouseholds.toLocaleString()} HOMES · {esrReservePct}% ESR
                </span>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
