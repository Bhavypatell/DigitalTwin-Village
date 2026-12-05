import { useCallback, useEffect, useState } from 'react';
import { Bell, Menu, RefreshCw } from 'lucide-react';
import {
  askVillageAssistant,
  createBudgetItem,
  createInfrastructure,
  createWasteRecord,
  deleteBudgetItem,
  deleteInfrastructure,
  deleteSimulationScenario,
  fetchVillageSnapshot,
  resetDemoData,
  saveSimulationScenario,
  updateAlertStatus,
  updateInfrastructure,
  updateTransformer,
  updateVillageProfile,
  updateWasteRecord,
  type BudgetPayload,
  type InfrastructurePayload,
} from './lib/api';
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
import type {
  AlertStatus,
  ConditionLevel,
  NavSection,
  ProjectStatus,
  TransformerUnit,
  VillageProfile,
  VillageSnapshot,
  WasteRecord,
  WaterSimulationInput,
} from './lib/types';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [snapshot, setSnapshot] = useState<VillageSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [focus3DAssetId, setFocus3DAssetId] = useState<number | null>(null);
  const [pendingAiPrompt, setPendingAiPrompt] = useState<string | null>(null);

  const [waterSimInput, setWaterSimInput] = useState<WaterSimulationInput>({
    population: 4850,
    consumptionPerPersonLpd: 70,
    availableSupplyLpd: 365000,
    distributionLossPct: 19.5,
    annualGrowthRatePct: 1.85,
  });

  const loadSnapshot = useCallback(async (syncSimDefaults = false) => {
    setError(null);
    try {
      const data = await fetchVillageSnapshot();
      setSnapshot(data);
      if (syncSimDefaults) {
        setWaterSimInput({
          population: data.village.totalPopulation,
          consumptionPerPersonLpd: data.village.perCapitaWaterLiters,
          availableSupplyLpd: data.village.dailyWaterSupplyLiters,
          distributionLossPct: data.village.distributionLossPct,
          annualGrowthRatePct: data.village.annualGrowthRatePct,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to DigitalTwin server.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshot(true);
  }, [loadSnapshot]);

  const handleInspectAssetIn3D = useCallback((assetId: number) => {
    setFocus3DAssetId(assetId);
    setActiveSection('village3d');
  }, []);

  const handleApplyWaterBaseline = async (input: WaterSimulationInput) => {
    const updated = await updateVillageProfile({
      totalPopulation: input.population,
      perCapitaWaterLiters: input.consumptionPerPersonLpd,
      dailyWaterSupplyLiters: input.availableSupplyLpd,
      distributionLossPct: input.distributionLossPct,
      annualGrowthRatePct: input.annualGrowthRatePct,
    });
    setSnapshot(updated);
  };

  const handleUpdateStorage = async (payload: {
    waterStorageCapacityLiters: number;
    currentWaterStorageLiters: number;
  }) => {
    const updated = await updateVillageProfile(payload);
    setSnapshot(updated);
  };

  const handleSaveScenario = async (payload: {
    name: string;
    description: string;
    estimatedCapexInr: number;
    input: WaterSimulationInput;
  }) => {
    const res = await saveSimulationScenario({
      name: payload.name,
      description: payload.description,
      estimatedCapexInr: payload.estimatedCapexInr,
      ...payload.input,
    });
    setSnapshot(res.snapshot);
  };

  const handleDeleteScenario = async (id: number) => {
    const res = await deleteSimulationScenario(id);
    setSnapshot(res.snapshot);
  };

  const handleUpdateGrowthRate = async (
    growthRatePct: number,
    population: number,
    households: number,
  ) => {
    const updated = await updateVillageProfile({
      annualGrowthRatePct: growthRatePct,
      totalPopulation: population,
      totalHouseholds: households,
    });
    setSnapshot(updated);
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
    const updated = await updateVillageProfile(payload);
    setSnapshot(updated);
  };

  const handleToggleOutage = async (outageSimulated: boolean) => {
    const updated = await updateVillageProfile({ outageSimulated });
    setSnapshot(updated);
  };

  const handleUpdateTransformer = async (
    id: number,
    payload: Partial<Pick<TransformerUnit, 'loadPct' | 'temperatureC' | 'status' | 'condition'>>,
  ) => {
    const res = await updateTransformer(id, payload);
    setSnapshot(res.snapshot);
  };

  const handleCreateInfra = async (payload: InfrastructurePayload) => {
    const res = await createInfrastructure(payload);
    setSnapshot(res.snapshot);
  };

  const handleUpdateInfra = async (id: number, payload: Partial<InfrastructurePayload>) => {
    const res = await updateInfrastructure(id, payload);
    setSnapshot(res.snapshot);
  };

  const handleQuickUpdateAsset = async (
    id: number,
    payload: { condition: ConditionLevel; conditionScore: number; status: ProjectStatus },
  ) => {
    const res = await updateInfrastructure(id, payload);
    setSnapshot(res.snapshot);
  };

  const handleDeleteInfra = async (id: number) => {
    const res = await deleteInfrastructure(id);
    setSnapshot(res.snapshot);
  };

  const handleCreateWaste = async (payload: {
    wardName: string;
    dailyWasteKg: number;
    wetCompostKg: number;
    dryRecycledKg: number;
    collectionCoveragePct: number;
    segregationScore: number;
  }) => {
    const res = await createWasteRecord(payload);
    setSnapshot(res.snapshot);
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
    const res = await updateWasteRecord(id, payload);
    setSnapshot(res.snapshot);
  };

  const handleAddBudget = async (payload: BudgetPayload) => {
    const res = await createBudgetItem(payload);
    setSnapshot(res.snapshot);
  };

  const handleDeleteBudget = async (id: number) => {
    const res = await deleteBudgetItem(id);
    setSnapshot(res.snapshot);
  };

  const handleUpdateAlertStatus = async (id: number, status: AlertStatus) => {
    const res = await updateAlertStatus(id, status);
    setSnapshot(res.snapshot);
  };

  const handleAskAI = async (payload: {
    prompt: string;
    mode: 'auto' | 'rule-based';
    waterSimulation: WaterSimulationInput;
    reportMode?: boolean;
  }) => {
    const res = await askVillageAssistant(payload);
    setSnapshot(res.snapshot);
    return { fallbackReason: res.fallbackReason };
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
    const updated = await updateVillageProfile(payload);
    setSnapshot(updated);
  };

  const handleResetDemo = async () => {
    const res = await resetDemoData();
    setSnapshot(res.snapshot);
    setWaterSimInput({
      population: res.snapshot.village.totalPopulation,
      consumptionPerPersonLpd: res.snapshot.village.perCapitaWaterLiters,
      availableSupplyLpd: res.snapshot.village.dailyWaterSupplyLiters,
      distributionLossPct: res.snapshot.village.distributionLossPct,
      annualGrowthRatePct: res.snapshot.village.annualGrowthRatePct,
    });
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeSection);
  const criticalCount =
    snapshot?.infrastructure.filter(
      (a) => a.condition === 'Critical' || a.priority === 'Urgent',
    ).length ?? 0;
  const openAlertsCount =
    snapshot?.alerts.filter((a) => a.status !== 'Resolved').length ?? 0;

  return (
    <div className="min-h-screen bg-[#08101E] text-slate-100 flex">
      <SidebarNav
        activeSection={activeSection}
        onSelect={setActiveSection}
        criticalCount={criticalCount}
        openAlertsCount={openAlertsCount}
        villageName={snapshot?.village.name ?? 'Sundarpur Model Village'}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Contextual Top Bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-800/80 bg-[#08101E]/95 px-4 sm:px-8 h-14">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-md p-2 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-400 truncate">
              <span className="font-medium text-slate-300 truncate">
                {snapshot?.village.name ?? 'DIGITALTWIN VILLAGE'}
              </span>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-white truncate">
                {activeNavMeta?.label ?? 'Overview'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {openAlertsCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveSection('dashboard')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 hover:border-rose-400/60 px-3 py-1.5 text-xs font-medium text-rose-200 transition-colors whitespace-nowrap"
              >
                <Bell className="h-3.5 w-3.5 text-rose-400" />
                {openAlertsCount} Alerts
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveSection('reports')}
              className="rounded-lg bg-[#111F35] border border-slate-700/90 hover:border-teal-400/60 px-3.5 py-1.5 text-xs font-medium text-teal-200 transition-colors whitespace-nowrap"
            >
              Export PDF Report
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {loading ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-36 rounded-2xl bg-slate-800/60" />
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div key={idx} className="h-28 rounded-xl bg-slate-800/50" />
                ))}
              </div>
              <div className="h-72 rounded-xl bg-slate-800/40" />
            </div>
          ) : error || !snapshot ? (
            <div className="rounded-xl bg-[#0E1A2E] border border-rose-500/30 p-8 text-center space-y-4 max-w-lg mx-auto mt-12">
              <p className="text-base font-semibold text-white">
                Unable to load DigitalTwin Village data
              </p>
              <p className="text-sm text-slate-400">{error}</p>
              <button
                type="button"
                onClick={() => loadSnapshot(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-teal-400"
              >
                <RefreshCw className="h-4 w-4" /> Retry Connection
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
