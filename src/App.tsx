import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Menu,
  Monitor,
  Moon,
  RefreshCw,
  Search,
  Sun,
  User,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { useTheme, type ThemePreference } from './lib/theme';
import { useVillageStore } from './store/villageStore';
import { NAV_ITEMS, SidebarNav } from './components/SidebarNav';
import { DashboardView } from './components/DashboardView';
import { Village3DView } from './components/Village3DView';
import { GeoMapView } from './components/GeoMapView';
import { WaterSimulatorView } from './components/WaterSimulatorView';
import { PopulationView } from './components/PopulationView';
import { ElectricityView } from './components/ElectricityView';
import { InfrastructureView } from './components/InfrastructureView';
import { WasteManagementView } from './components/WasteManagementView';
import { BudgetView } from './components/BudgetView';
import { ScenarioSimulatorView } from './components/ScenarioSimulatorView';
import { AIAssistantView } from './components/AIAssistantView';
import { AlertsView } from './components/AlertsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import type { BudgetPayload, InfrastructurePayload } from './lib/api';
import type {
  AlertStatus,
  ConditionLevel,
  ElectricitySupplyStatus,
  NavSection,
  ProjectStatus,
  TransformerUnit,
  VillageProfile,
  WasteRecord,
  WaterSimulationInput,
  WaterSupplyStatus,
} from './lib/types';

export default function App() {
  const { preference, setTheme } = useTheme();
  const {
    snapshot,
    syncVersion,
    connectionStatus,
    loading,
    error,
    mutationError,
    clearMutationError,
    refreshSnapshot,
    fetchLatestAsset,
    updateVillage,
    createAsset,
    updateAsset,
    deleteAsset,
    runWaterSimulationOnBackend,
    clearActiveSimulation,
    saveScenario,
    deleteScenario,
    updateTransformerUnit,
    addWasteRecord,
    editWasteRecord,
    addBudget,
    removeBudget,
    setAlertStatus,
    askAI,
    resetDemo,
  } = useVillageStore();

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [focus3DAssetId, setFocus3DAssetId] = useState<number | null>(null);
  const [pendingAiPrompt, setPendingAiPrompt] = useState<string | null>(null);
  const [headerSearch, setHeaderSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  const [waterSimInput, setWaterSimInput] = useState<WaterSimulationInput>({
    population: 4850,
    consumptionPerPersonLpd: 70,
    availableSupplyLpd: 365000,
    distributionLossPct: 19.5,
    annualGrowthRatePct: 1.85,
  });

  const hydratedSimRef = useRef(false);
  useEffect(() => {
    if (!snapshot) return;
    if (snapshot.activeWaterSimulation) {
      setWaterSimInput(snapshot.activeWaterSimulation.inputs as WaterSimulationInput);
      hydratedSimRef.current = true;
    } else if (!hydratedSimRef.current) {
      setWaterSimInput({
        population: snapshot.village.totalPopulation,
        consumptionPerPersonLpd: snapshot.village.perCapitaWaterLiters,
        availableSupplyLpd: snapshot.village.dailyWaterSupplyLiters,
        distributionLossPct: snapshot.village.distributionLossPct,
        annualGrowthRatePct: snapshot.village.annualGrowthRatePct,
      });
      hydratedSimRef.current = true;
    }
  }, [snapshot]);

  const handleInspectAssetIn3D = useCallback((assetId: number) => {
    setFocus3DAssetId(assetId);
    setActiveSection('village3d');
    setSearchOpen(false);
    setHeaderSearch('');
  }, []);

  const searchResults = useMemo(() => {
    const q = headerSearch.trim().toLowerCase();
    if (!q || !snapshot) return [];
    return snapshot.infrastructure
      .filter(
        (asset) =>
          asset.name.toLowerCase().includes(q) ||
          asset.code.toLowerCase().includes(q) ||
          asset.category.toLowerCase().includes(q) ||
          asset.condition.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [headerSearch, snapshot]);

  const lastSyncTime = useMemo(() => {
    if (!snapshot) return '—';
    const latest = [
      snapshot.village.updatedAt,
      ...snapshot.infrastructure.map((a) => a.updatedAt),
      ...snapshot.alerts.map((a) => a.updatedAt),
    ]
      .filter(Boolean)
      .sort()
      .at(-1);
    if (!latest) return 'Live';
    const dt = new Date(latest);
    if (Number.isNaN(dt.getTime())) return 'Live';
    return dt.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }, [snapshot]);

  const handleApplyWaterBaseline = async (input: WaterSimulationInput) => {
    await updateVillage({
      totalPopulation: input.population,
      perCapitaWaterLiters: input.consumptionPerPersonLpd,
      dailyWaterSupplyLiters: input.availableSupplyLpd,
      distributionLossPct: input.distributionLossPct,
      annualGrowthRatePct: input.annualGrowthRatePct,
    });
  };

  const handleRunBackendWaterSim = async (
    payload: WaterSimulationInput & { label?: string },
  ) => {
    await runWaterSimulationOnBackend(payload);
  };

  const handleClearBackendWaterSim = async () => {
    const next = await clearActiveSimulation();
    setWaterSimInput({
      population: next.village.totalPopulation,
      consumptionPerPersonLpd: next.village.perCapitaWaterLiters,
      availableSupplyLpd: next.village.dailyWaterSupplyLiters,
      distributionLossPct: next.village.distributionLossPct,
      annualGrowthRatePct: next.village.annualGrowthRatePct,
    });
  };

  const handleUpdateStorage = async (payload: {
    waterStorageCapacityLiters: number;
    currentWaterStorageLiters: number;
  }) => {
    await updateVillage(payload);
  };

  const handleSaveScenario = async (payload: {
    name: string;
    description: string;
    estimatedCapexInr: number;
    input: WaterSimulationInput;
  }) => {
    await saveScenario({
      name: payload.name,
      description: payload.description,
      estimatedCapexInr: payload.estimatedCapexInr,
      ...payload.input,
    });
  };

  const handleDeleteScenario = async (id: number) => {
    await deleteScenario(id);
  };

  const handleUpdateGrowthRate = async (
    growthRatePct: number,
    population: number,
    households: number,
  ) => {
    const updated = await updateVillage({
      annualGrowthRatePct: growthRatePct,
      totalPopulation: population,
      totalHouseholds: households,
    });
    setWaterSimInput((prev) => ({
      ...prev,
      population: updated.village.totalPopulation,
      annualGrowthRatePct: updated.village.annualGrowthRatePct,
    }));
  };

  const handleUpdateVillageEnergy = async (payload: {
    dailyEnergyDemandKwh: number;
    solarGenerationKwh: number;
    gridSupplyKwh: number;
    outageSimulated: boolean;
  }) => {
    await updateVillage(payload);
  };

  const handleToggleOutage = async (outageSimulated: boolean) => {
    await updateVillage({ outageSimulated });
  };

  const handleUpdateTransformer = async (
    id: number,
    payload: Partial<Pick<TransformerUnit, 'loadPct' | 'temperatureC' | 'status' | 'condition'>>,
  ) => {
    await updateTransformerUnit(id, payload);
  };

  const handleCreateInfra = async (payload: InfrastructurePayload) => {
    await createAsset(payload);
  };

  const handleUpdateInfra = async (id: number, payload: Partial<InfrastructurePayload>) => {
    await updateAsset(id, payload);
  };

  const handleQuickUpdateAsset = async (
    id: number,
    payload: {
      condition: ConditionLevel;
      conditionScore: number;
      status: ProjectStatus;
      waterStatus?: WaterSupplyStatus;
      electricityStatus?: ElectricitySupplyStatus;
    },
  ) => {
    await updateAsset(id, payload);
  };

  const handleDeleteInfra = async (id: number) => {
    await deleteAsset(id);
  };

  const handleFetchLatestAssetFor3D = useCallback(
    async (idOrCode: number | string) => {
      const res = await fetchLatestAsset(idOrCode);
      return res?.asset ?? null;
    },
    [fetchLatestAsset],
  );

  const handleCreateWaste = async (payload: {
    wardName: string;
    dailyWasteKg: number;
    wetCompostKg: number;
    dryRecycledKg: number;
    collectionCoveragePct: number;
    segregationScore: number;
  }) => {
    await addWasteRecord(payload);
  };

  const handleUpdateWaste = async (
    id: number,
    payload: Partial<
      Pick<
        WasteRecord,
        | 'dailyWasteKg'
        | 'wetCompostKg'
        | 'dryRecycledKg'
        | 'collectionCoveragePct'
        | 'segregationScore'
        | 'status'
      >
    >,
  ) => {
    await editWasteRecord(id, payload);
  };

  const handleAddBudget = async (payload: BudgetPayload) => {
    await addBudget(payload);
  };

  const handleDeleteBudget = async (id: number) => {
    await removeBudget(id);
  };

  const handleUpdateAlertStatus = async (id: number, status: AlertStatus) => {
    await setAlertStatus(id, status);
  };

  const handleAskAI = async (payload: {
    prompt: string;
    mode: 'auto' | 'rule-based';
    waterSimulation: WaterSimulationInput;
    reportMode?: boolean;
  }) => {
    return askAI(payload);
  };

  const handleSendScenarioToAI = useCallback((promptText: string) => {
    setPendingAiPrompt(promptText);
    setActiveSection('assistant');
  }, []);

  const handleUpdateVillageSettings = async (
    payload: Partial<
      Pick<
        VillageProfile,
        | 'name'
        | 'district'
        | 'state'
        | 'waterStorageCapacityLiters'
        | 'allocatedBudgetInr'
        | 'gridSupplyKwh'
        | 'solarGenerationKwh'
        | 'dailyWasteKg'
      >
    >,
  ) => {
    await updateVillage(payload);
  };

  const handleResetDemo = async () => {
    const next = await resetDemo();
    setWaterSimInput({
      population: next.village.totalPopulation,
      consumptionPerPersonLpd: next.village.perCapitaWaterLiters,
      availableSupplyLpd: next.village.dailyWaterSupplyLiters,
      distributionLossPct: next.village.distributionLossPct,
      annualGrowthRatePct: next.village.annualGrowthRatePct,
    });
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeSection);
  const criticalCount =
    snapshot?.infrastructure.filter(
      (a) =>
        a.condition === 'Critical' ||
        a.priority === 'Urgent' ||
        a.waterStatus === 'Disconnected' ||
        a.waterStatus === 'Shortage' ||
        a.electricityStatus === 'Outage',
    ).length ?? 0;
  const openAlertsCount =
    snapshot?.alerts.filter((a) => a.status !== 'Resolved').length ?? 0;

  const themeOptions: Array<{
    id: ThemePreference;
    label: string;
    icon: typeof Sun;
  }> = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div className="min-h-screen bg-canvas text-ink flex">
      <SidebarNav
        activeSection={activeSection}
        onSelect={setActiveSection}
        criticalCount={criticalCount}
        openAlertsCount={openAlertsCount}
        villageName={snapshot?.village.name ?? 'Sundarpur Model Village'}
        villageLocation={
          snapshot ? `${snapshot.village.district}, ${snapshot.village.state}` : undefined
        }
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        collapsed={railCollapsed}
        onToggleCollapse={() => setRailCollapsed((c) => !c)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Swiss Editorial Top Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-2 sm:gap-4 border-b border-hairline bg-surface px-3 sm:px-8 h-16">
          {/* Left: Page Title, Village Name & Location */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-[2px] border border-hairline p-1.5 text-ink-secondary hover:bg-stone hover:text-ink"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-baseline gap-2.5 min-w-0">
                <p className="font-display text-sm sm:text-[15px] font-semibold text-ink leading-tight truncate">
                  {activeNavMeta?.label ?? 'Overview'}
                </p>
                {snapshot && (
                  <span className="hidden md:inline text-xs text-ink-muted truncate">
                    / {snapshot.village.name} · {snapshot.village.district}, {snapshot.village.state}
                  </span>
                )}
              </div>
              <p className="hidden xl:block text-[11px] text-ink-muted leading-tight mt-0.5 truncate max-w-lg">
                {activeNavMeta?.subtitle}
              </p>
            </div>
          </div>

          {/* Right: Quick Search, Sync Status + Time, Appearance Switcher, Alerts, Profile */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Quick Asset Search */}
            <div className="relative hidden md:block">
              <div className="relative flex items-center">
                <Search className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-muted" />
                <label htmlFor="header-asset-search" className="sr-only">
                  Search village infrastructure assets
                </label>
                <input
                  id="header-asset-search"
                  type="text"
                  value={headerSearch}
                  onFocus={() => setSearchOpen(true)}
                  onBlur={() => setTimeout(() => setSearchOpen(false), 180)}
                  onChange={(e) => {
                    setHeaderSearch(e.target.value);
                    setSearchOpen(true);
                  }}
                  placeholder="Search ID or asset..."
                  className="w-36 xl:w-44 rounded-[2px] border border-hairline bg-canvas/80 pl-8 pr-6 py-1.5 text-xs text-ink placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none transition-colors"
                />
                {headerSearch && (
                  <button
                    type="button"
                    aria-label="Clear search"
                    onClick={() => setHeaderSearch('')}
                    className="absolute right-2 text-ink-muted hover:text-ink"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
              {searchOpen && headerSearch.trim().length > 0 && (
                <div className="absolute right-0 mt-1.5 w-72 rounded-[2px] border border-hairline bg-surface shadow-sm z-40 divide-y divide-hairline">
                  {searchResults.length === 0 ? (
                    <p className="px-3 py-2.5 text-xs text-ink-muted">
                      No matching infrastructure records.
                    </p>
                  ) : (
                    searchResults.map((asset) => (
                      <button
                        key={asset.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleInspectAssetIn3D(asset.id);
                        }}
                        className="w-full text-left px-3 py-2 hover:bg-stone/70 transition-colors flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-medium text-ink truncate">{asset.name}</p>
                          <p className="font-mono text-[10px] text-ink-muted">
                            {asset.code} · {asset.category}
                          </p>
                        </div>
                        <span
                          className={`font-mono text-[10px] shrink-0 ${
                            asset.condition === 'Critical'
                              ? 'text-critical'
                              : asset.condition === 'Moderate'
                                ? 'text-warning'
                                : 'text-success'
                          }`}
                        >
                          {asset.condition}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            {/* Live Connection Status & Last Sync Time */}
            <div
              data-testid="sync-connection-status"
              data-connection-state={connectionStatus}
              data-sync-version={syncVersion}
              className={`hidden sm:inline-flex items-center gap-1.5 border border-hairline rounded-[2px] bg-canvas/70 px-2.5 py-1.5 font-mono text-[11px] whitespace-nowrap tabular-nums ${
                connectionStatus === 'Connected'
                  ? 'text-success'
                  : connectionStatus === 'Reconnecting'
                    ? 'text-warning'
                    : 'text-critical'
              }`}
              title={`Live SQLite sync (${connectionStatus}, rev ${syncVersion}, synced ${lastSyncTime})`}
            >
              {connectionStatus === 'Offline' ? (
                <WifiOff className="h-3.5 w-3.5" />
              ) : (
                <Wifi className="h-3.5 w-3.5" />
              )}
              <span className="hidden lg:inline">{connectionStatus}</span>
              <span className="hidden 2xl:inline text-ink-muted">· {lastSyncTime}</span>
            </div>

            {/* Light / Dark / System Appearance Control */}
            <div
              role="group"
              aria-label="Appearance theme"
              data-testid="theme-switcher"
              className="inline-flex items-center rounded-[2px] border border-hairline bg-canvas/70 p-0.5 shrink-0"
            >
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = preference === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`theme-btn-${opt.id}`}
                    aria-pressed={active}
                    aria-label={`${opt.label} appearance`}
                    title={`${opt.label} mode`}
                    onClick={() => setTheme(opt.id)}
                    className={`inline-flex items-center gap-1 rounded-[2px] px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-surface text-ink border border-hairline-strong'
                        : 'text-ink-muted hover:text-ink border border-transparent'
                    }`}
                  >
                    <Icon className="h-3 w-3 shrink-0" />
                    <span className="hidden xl:inline">{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Notifications / Alerts Trigger */}
            <button
              type="button"
              data-testid="header-alerts-btn"
              onClick={() => setActiveSection('alerts')}
              aria-label={`View alerts (${openAlertsCount} active)`}
              className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeSection === 'alerts'
                  ? 'border-accent bg-stone text-ink'
                  : 'border-hairline bg-surface hover:bg-stone text-ink'
              }`}
            >
              <Bell
                className={`h-3.5 w-3.5 ${
                  openAlertsCount > 0 ? 'text-critical' : 'text-ink-muted'
                }`}
              />
              <span className="font-mono text-[11px] tabular-nums">{openAlertsCount}</span>
              <span className="hidden sm:inline">Alerts</span>
            </button>

            {/* User Profile Menu */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((o) => !o)}
                aria-expanded={profileMenuOpen}
                aria-label="Planner profile"
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-hairline bg-surface hover:bg-stone px-2 py-1.5 text-xs text-ink transition-colors whitespace-nowrap"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-[2px] bg-ink text-surface font-mono text-[10px] font-medium">
                  GP
                </span>
                <User className="h-3.5 w-3.5 text-ink-muted hidden xl:inline" />
              </button>
              {profileMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-56 rounded-[2px] border border-hairline bg-surface p-3 shadow-sm z-40">
                  <p className="text-xs font-semibold text-ink">Gram Panchayat Planner</p>
                  <p className="font-mono text-[10px] text-ink-muted mt-0.5">
                    District Planning Office
                  </p>
                  <div className="mt-2.5 pt-2.5 border-t border-hairline flex flex-col gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setActiveSection('reports');
                      }}
                      className="text-left text-xs text-ink-secondary hover:text-accent"
                    >
                      Export Village Report
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setActiveSection('settings');
                      }}
                      className="text-left text-xs text-ink-secondary hover:text-accent"
                    >
                      Appearance &amp; Settings
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Non-blocking sync mutation error banner */}
        {mutationError && (
          <div
            data-testid="sync-error-banner"
            className="mx-4 sm:mx-8 mt-4 rounded-[2px] border border-critical/50 bg-critical/10 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-critical"
          >
            <span>{mutationError}</span>
            <button
              type="button"
              onClick={clearMutationError}
              aria-label="Dismiss error"
              className="rounded-[2px] p-1 hover:bg-critical/15"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {loading ? (
            <div className="space-y-5">
              <div className="h-28 border border-hairline bg-surface" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px bg-hairline border border-hairline">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div key={idx} className="h-24 bg-surface" />
                ))}
              </div>
              <div className="h-72 border border-hairline bg-surface" />
            </div>
          ) : error || !snapshot ? (
            <div className="border border-hairline bg-surface p-8 text-center space-y-4 max-w-lg mx-auto mt-12">
              <p className="font-display text-lg font-semibold text-ink">
                Unable to load village data
              </p>
              <p className="text-sm text-ink-muted">{error}</p>
              <button
                type="button"
                onClick={() => void refreshSnapshot(true)}
                className="inline-flex items-center gap-2 rounded-[2px] bg-accent px-4 py-2 text-xs font-medium text-accent-ink hover:bg-accent-hover"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry Connection
              </button>
            </div>
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <DashboardView
                  snapshot={snapshot}
                  connectionStatus={connectionStatus}
                  syncVersion={syncVersion}
                  onNavigate={setActiveSection}
                  onInspectAssetIn3D={handleInspectAssetIn3D}
                  onUpdateAlertStatus={handleUpdateAlertStatus}
                />
              )}

              {activeSection === 'village3d' && (
                <Village3DView
                  snapshot={snapshot}
                  activeWaterSim={waterSimInput}
                  initialFocusAssetId={focus3DAssetId}
                  onClearInitialFocus={() => setFocus3DAssetId(null)}
                  onEditInRegistry={() => setActiveSection('infrastructure')}
                  onFetchLatestAsset={handleFetchLatestAssetFor3D}
                  onQuickUpdateAsset={handleQuickUpdateAsset}
                  onToggleOutage={handleToggleOutage}
                />
              )}

              {activeSection === 'geomap' && (
                <GeoMapView
                  snapshot={snapshot}
                  onInspectIn3D={handleInspectAssetIn3D}
                />
              )}

              {activeSection === 'population' && (
                <PopulationView
                  snapshot={snapshot}
                  onUpdateGrowthRate={handleUpdateGrowthRate}
                />
              )}

              {activeSection === 'water' && (
                <WaterSimulatorView
                  snapshot={snapshot}
                  simInput={waterSimInput}
                  onChangeSimInput={setWaterSimInput}
                  onApplyToBaseline={handleApplyWaterBaseline}
                  onRunBackendSimulation={handleRunBackendWaterSim}
                  onClearBackendSimulation={handleClearBackendWaterSim}
                  onUpdateStorage={handleUpdateStorage}
                  onSaveScenario={handleSaveScenario}
                  onDeleteScenario={handleDeleteScenario}
                />
              )}

              {activeSection === 'electricity' && (
                <ElectricityView
                  snapshot={snapshot}
                  onUpdateVillageEnergy={handleUpdateVillageEnergy}
                  onUpdateTransformer={handleUpdateTransformer}
                  onInspectIn3D={handleInspectAssetIn3D}
                />
              )}

              {activeSection === 'infrastructure' && (
                <InfrastructureView
                  snapshot={snapshot}
                  onCreate={handleCreateInfra}
                  onUpdate={handleUpdateInfra}
                  onDelete={handleDeleteInfra}
                  onInspectIn3D={handleInspectAssetIn3D}
                />
              )}

              {activeSection === 'waste' && (
                <WasteManagementView
                  snapshot={snapshot}
                  onCreateWasteRecord={handleCreateWaste}
                  onUpdateWasteRecord={handleUpdateWaste}
                  onInspectIn3D={handleInspectAssetIn3D}
                />
              )}

              {activeSection === 'budget' && (
                <BudgetView
                  snapshot={snapshot}
                  onAddBudgetItem={handleAddBudget}
                  onDeleteBudgetItem={handleDeleteBudget}
                />
              )}

              {activeSection === 'simulator' && (
                <ScenarioSimulatorView
                  snapshot={snapshot}
                  onSaveScenario={handleSaveScenario}
                  onSendToAI={handleSendScenarioToAI}
                />
              )}

              {activeSection === 'assistant' && (
                <AIAssistantView
                  snapshot={snapshot}
                  activeWaterSim={waterSimInput}
                  initialPrompt={pendingAiPrompt}
                  onClearInitialPrompt={() => setPendingAiPrompt(null)}
                  onAsk={handleAskAI}
                />
              )}

              {activeSection === 'alerts' && (
                <AlertsView
                  snapshot={snapshot}
                  onUpdateAlertStatus={handleUpdateAlertStatus}
                  onInspectAssetIn3D={handleInspectAssetIn3D}
                />
              )}

              {activeSection === 'reports' && (
                <ReportsView
                  snapshot={snapshot}
                  activeWaterSim={waterSimInput}
                />
              )}

              {activeSection === 'settings' && (
                <SettingsView
                  snapshot={snapshot}
                  onUpdateVillageSettings={handleUpdateVillageSettings}
                  onResetDemoData={handleResetDemo}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
