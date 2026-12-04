import { useCallback, useEffect, useState } from 'react';
import { Menu, RefreshCw } from 'lucide-react';
import {
  askVillageAssistant,
  createBudgetItem,
  createInfrastructure,
  deleteBudgetItem,
  deleteInfrastructure,
  deleteSimulationScenario,
  fetchVillageSnapshot,
  saveSimulationScenario,
  updateInfrastructure,
  updateVillageProfile,
  type BudgetPayload,
  type InfrastructurePayload,
} from './lib/api';
import { NAV_ITEMS, SidebarNav } from './components/SidebarNav';
import { DashboardView } from './components/DashboardView';
import { Village3DView } from './components/Village3DView';
import { GeoMapView } from './components/GeoMapView';
import { WaterSimulatorView } from './components/WaterSimulatorView';
import { PopulationView } from './components/PopulationView';
import { InfrastructureView } from './components/InfrastructureView';
import { BudgetView } from './components/BudgetView';
import { AIAssistantView } from './components/AIAssistantView';
import { ReportsView } from './components/ReportsView';
import type { NavSection, VillageSnapshot, WaterSimulationInput } from './lib/types';

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [snapshot, setSnapshot] = useState<VillageSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [focus3DAssetId, setFocus3DAssetId] = useState<number | null>(null);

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

  const handleCreateInfra = async (payload: InfrastructurePayload) => {
    const res = await createInfrastructure(payload);
    setSnapshot(res.snapshot);
  };

  const handleUpdateInfra = async (id: number, payload: Partial<InfrastructurePayload>) => {
    const res = await updateInfrastructure(id, payload);
    setSnapshot(res.snapshot);
  };

  const handleDeleteInfra = async (id: number) => {
    const res = await deleteInfrastructure(id);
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

  const handleAskAI = async (payload: {
    prompt: string;
    mode: 'auto' | 'rule-based';
    waterSimulation: WaterSimulationInput;
  }) => {
    const res = await askVillageAssistant(payload);
    setSnapshot(res.snapshot);
    return { fallbackReason: res.fallbackReason };
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeSection);
  const criticalCount =
    snapshot?.infrastructure.filter(
      (a) => a.condition === 'Critical' || a.priority === 'Urgent',
    ).length ?? 0;

  return (
    <div className="min-h-screen bg-[#08101E] text-slate-100 flex">
      <SidebarNav
        activeSection={activeSection}
        onSelect={setActiveSection}
        criticalCount={criticalCount}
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
                {activeNavMeta?.label ?? 'Dashboard'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-slate-400 whitespace-nowrap">
              Demonstration Dataset · SQLite Synced
            </span>
            <button
              type="button"
              onClick={() => setActiveSection('reports')}
              className="rounded-lg bg-[#111F35] border border-slate-700/90 hover:border-cyan-400/60 px-3.5 py-1.5 text-xs font-medium text-cyan-200 transition-colors whitespace-nowrap"
            >
              Export PDF Report
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {loading ? (
            <div className="space-y-6 animate-pulse">
              <div className="h-10 w-72 rounded-lg bg-slate-800/70" />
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
                className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-400"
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
                />
              )}

              {activeSection === 'village3d' && (
                <Village3DView
                  assets={snapshot.infrastructure}
                  villageName={snapshot.village.name}
                  initialFocusAssetId={focus3DAssetId}
                  onClearInitialFocus={() => setFocus3DAssetId(null)}
                  onEditInRegistry={() => setActiveSection('infrastructure')}
                />
              )}

              {activeSection === 'geomap' && (
                <GeoMapView
                  snapshot={snapshot}
                  onInspectIn3D={handleInspectAssetIn3D}
                />
              )}

              {activeSection === 'water' && (
                <WaterSimulatorView
                  snapshot={snapshot}
                  simInput={waterSimInput}
                  onChangeSimInput={setWaterSimInput}
                  onApplyToBaseline={handleApplyWaterBaseline}
                  onSaveScenario={handleSaveScenario}
                  onDeleteScenario={handleDeleteScenario}
                />
              )}

              {activeSection === 'population' && (
                <PopulationView
                  snapshot={snapshot}
                  onUpdateGrowthRate={handleUpdateGrowthRate}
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

              {activeSection === 'budget' && (
                <BudgetView
                  snapshot={snapshot}
                  onAddBudgetItem={handleAddBudget}
                  onDeleteBudgetItem={handleDeleteBudget}
                />
              )}

              {activeSection === 'assistant' && (
                <AIAssistantView
                  snapshot={snapshot}
                  activeWaterSim={waterSimInput}
                  onAsk={handleAskAI}
                />
              )}

              {activeSection === 'reports' && (
                <ReportsView
                  snapshot={snapshot}
                  activeWaterSim={waterSimInput}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
