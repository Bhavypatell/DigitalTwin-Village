import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, FileOutput, Menu, Moon, RefreshCw, Sun, Wifi, WifiOff, X } from 'lucide-react';
import { useVillageStore } from './store/villageStore';
import { useTheme } from './lib/theme';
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
  const { isDark, toggleTheme } = useTheme();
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
  }, []);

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

  return (
    <div className="min-h-screen bg-canvas text-ink flex">
      <SidebarNav
        activeSection={activeSection}
        onSelect={setActiveSection}
        criticalCount={criticalCount}
        openAlertsCount={openAlertsCount}
        villageName={snapshot?.village.name ?? 'Sundarpur Model Village'}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        collapsed={railCollapsed}
        onToggleCollapse={() => setRailCollapsed((c) => !c)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Architectural Top Command Strip */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-hairline bg-surface px-4 sm:px-7 h-12">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-[2px] p-1.5 text-ink-secondary hover:bg-surface-alt hover:text-ink"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-xs truncate">
              <span className="font-mono text-[11px] font-medium text-olive tracking-wider uppercase shrink-0">
                {activeNavMeta?.code ?? '01'}
              </span>
              <span className="font-display text-sm font-semibold text-ink truncate">
                {activeNavMeta?.label ?? 'Overview'}
              </span>
              <span className="hidden md:inline text-hairline" aria-hidden="true">
                /
              </span>
              <span className="hidden md:inline font-mono text-[11px] text-ink-muted truncate">
                {snapshot?.village.name ?? 'Sundarpur Model Village'}
                {snapshot ? ` · ${snapshot.village.district}, ${snapshot.village.state}` : ''}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Live SSE Synchronization Status */}
            <div
              data-testid="sync-connection-status"
              data-connection-state={connectionStatus}
              data-sync-version={syncVersion}
              className={`inline-flex items-center gap-1.5 rounded-[2px] border px-2 py-1 text-[11px] font-mono whitespace-nowrap ${
                connectionStatus === 'Connected'
                  ? 'border-hairline bg-surface-alt text-ok'
                  : connectionStatus === 'Reconnecting'
                    ? 'border-signal-fill/60 bg-signal-fill/10 text-signal'
                    : 'border-critical/60 bg-critical/10 text-critical'
              }`}
              title={`Real-time SQLite sync (${connectionStatus}, v${syncVersion})`}
            >
              {connectionStatus === 'Offline' ? (
                <WifiOff className="h-3 w-3" />
              ) : (
                <Wifi className="h-3 w-3" />
              )}
              <span>{connectionStatus}</span>
              <span className="opacity-70">v{syncVersion}</span>
            </div>

            {openAlertsCount > 0 && (
              <button
                type="button"
                data-testid="header-alerts-btn"
                onClick={() => setActiveSection('dashboard')}
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-signal-fill/50 bg-signal-fill/10 hover:bg-signal-fill/20 px-2.5 py-1 text-[11px] font-mono font-medium text-signal transition-colors whitespace-nowrap"
              >
                <Bell className="h-3 w-3" />
                <span>{openAlertsCount} Alerts</span>
              </button>
            )}

            <button
              type="button"
              data-testid="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to Light Limestone Mode' : 'Switch to Dark Forest Mode'}
              title={isDark ? 'Switch to Light Limestone Mode' : 'Switch to Dark Forest Mode'}
              className="inline-flex items-center gap-1.5 rounded-[2px] border border-hairline bg-surface-alt hover:border-hairline-strong px-2.5 py-1 text-[11px] font-mono text-ink transition-colors whitespace-nowrap"
            >
              {isDark ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-signal-fill" />
                  <span className="hidden sm:inline">Light</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-olive" />
                  <span className="hidden sm:inline">Dark</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('reports')}
              className="inline-flex items-center gap-1.5 rounded-[2px] bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest hover:opacity-90 px-3 py-1 text-[11px] font-mono font-medium transition-opacity whitespace-nowrap"
            >
              <FileOutput className="h-3 w-3" />
              <span className="hidden sm:inline">Export Report</span>
            </button>
          </div>
        </header>

        {/* Non-blocking sync mutation error banner */}
        {mutationError && (
          <div
            data-testid="sync-error-banner"
            className="mx-4 sm:mx-7 mt-4 rounded-[2px] border border-critical bg-critical/10 px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-critical"
          >
            <span className="font-mono">{mutationError}</span>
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

        {/* Main Workspace Canvas */}
        <main className="flex-1 w-full max-w-[1480px] mx-auto px-4 sm:px-7 py-6 sm:py-7">
          {loading ? (
            <div className="space-y-5">
              <div className="h-28 rounded-[2px] border border-hairline bg-surface" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div key={idx} className="h-24 rounded-[2px] border border-hairline bg-surface" />
                ))}
              </div>
              <div className="h-72 rounded-[2px] border border-hairline bg-surface" />
            </div>
          ) : error || !snapshot ? (
            <div className="rounded-[2px] bg-surface border border-critical/50 p-8 text-center space-y-4 max-w-lg mx-auto mt-12">
              <p className="font-display text-base font-semibold text-ink">
                Unable to load DigitalTwin Village data
              </p>
              <p className="text-sm text-ink-muted font-mono">{error}</p>
              <button
                type="button"
                onClick={() => void refreshSnapshot(true)}
                className="inline-flex items-center gap-2 rounded-[2px] bg-signal-fill px-4 py-2 text-xs font-mono font-semibold text-forest hover:opacity-90"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Retry Connection
              </button>
            </div>
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <DashboardView
                  snapshot={snapshot}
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
