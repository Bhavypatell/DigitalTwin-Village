import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  Play,
  RotateCcw,
  Save,
  Sliders,
  Trash2,
  X,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  computeHouseholdWaterBreakdown,
  computeWaterStorageMetrics,
  formatInr,
  runWaterSimulation,
} from '../lib/simulation';
import type {
  VillageSnapshot,
  WaterSimulationInput,
  WaterSimulationResult,
} from '../lib/types';

interface WaterSimulatorViewProps {
  snapshot: VillageSnapshot;
  simInput: WaterSimulationInput;
  onChangeSimInput: (next: WaterSimulationInput) => void;
  onApplyToBaseline: (input: WaterSimulationInput) => Promise<void>;
  onRunBackendSimulation: (
    payload: WaterSimulationInput & { label?: string },
  ) => Promise<void>;
  onClearBackendSimulation: () => Promise<void>;
  onUpdateStorage: (payload: {
    waterStorageCapacityLiters: number;
    currentWaterStorageLiters: number;
  }) => Promise<void>;
  onSaveScenario: (payload: {
    name: string;
    description: string;
    estimatedCapexInr: number;
    input: WaterSimulationInput;
  }) => Promise<void>;
  onDeleteScenario: (id: number) => Promise<void>;
}

export function WaterSimulatorView({
  snapshot,
  simInput,
  onChangeSimInput,
  onApplyToBaseline,
  onRunBackendSimulation,
  onClearBackendSimulation,
  onUpdateStorage,
  onSaveScenario,
  onDeleteScenario,
}: WaterSimulatorViewProps) {
  const [scenarioName, setScenarioName] = useState('');
  const [scenarioDesc, setScenarioDesc] = useState('');
  const [scenarioCapex, setScenarioCapex] = useState('1850000');
  const [saving, setSaving] = useState(false);
  const [applying, setApplying] = useState(false);
  const [runningSim, setRunningSim] = useState(false);
  const [storageLiters, setStorageLiters] = useState(snapshot.village.currentWaterStorageLiters);
  const [savingStorage, setSavingStorage] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setStorageLiters(snapshot.village.currentWaterStorageLiters);
  }, [snapshot.village.currentWaterStorageLiters]);

  const result = runWaterSimulation(simInput, 2026);
  const storageStats = computeWaterStorageMetrics(
    { ...snapshot.village, currentWaterStorageLiters: storageLiters },
    result,
  );
  const wardBreakdown = computeHouseholdWaterBreakdown(
    snapshot.village,
    snapshot.households,
    result,
  );

  const handleSaveStorage = async () => {
    setSavingStorage(true);
    setFeedback(null);
    try {
      await onUpdateStorage({
        waterStorageCapacityLiters: snapshot.village.waterStorageCapacityLiters,
        currentWaterStorageLiters: storageLiters,
      });
      setFeedback('Live water tank storage level updated in SQLite & synced to Smart Alerts.');
    } finally {
      setSavingStorage(false);
    }
  };

  const chartData = result.forecasts.map((f) => ({
    label: f.horizonYears === 0 ? `${f.year} (Now)` : `${f.year} (+${f.horizonYears}y)`,
    netDemandKl: Number((f.netDemandLpd / 1000).toFixed(1)),
    effectiveSupplyKl: Number((f.effectiveSupplyLpd / 1000).toFixed(1)),
    grossRequiredKl: Number((f.requiredGrossLpd / 1000).toFixed(1)),
    availabilityPct: f.availabilityPct,
  }));

  const resetToVillage = () => {
    onChangeSimInput({
      population: snapshot.village.totalPopulation,
      consumptionPerPersonLpd: snapshot.village.perCapitaWaterLiters,
      availableSupplyLpd: snapshot.village.dailyWaterSupplyLiters,
      distributionLossPct: snapshot.village.distributionLossPct,
      annualGrowthRatePct: snapshot.village.annualGrowthRatePct,
    });
    setFeedback('Simulator reset to current SQLite village baseline.');
    setErrorMsg(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setFeedback(null);
    const trimmed = scenarioName.trim();
    if (!trimmed) {
      setErrorMsg('Enter a scenario name before saving.');
      return;
    }
    const capex = Number(scenarioCapex);
    if (!Number.isFinite(capex) || capex < 0) {
      setErrorMsg('Estimated CAPEX must be a valid non-negative INR figure.');
      return;
    }
    setSaving(true);
    try {
      await onSaveScenario({
        name: trimmed,
        description:
          scenarioDesc.trim() ||
          `${simInput.availableSupplyLpd.toLocaleString('en-IN')} L/day supply, ${simInput.distributionLossPct}% loss.`,
        estimatedCapexInr: Math.round(capex),
        input: simInput,
      });
      setScenarioName('');
      setScenarioDesc('');
      setFeedback(`Scenario "${trimmed}" persisted to SQLite database.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save scenario.');
    } finally {
      setSaving(false);
    }
  };

  const handleApplyBaseline = async () => {
    setApplying(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onApplyToBaseline(simInput);
      setFeedback('Village baseline water & demographic parameters updated in SQLite.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update baseline.');
    } finally {
      setApplying(false);
    }
  };

  const handleRunShortageSimulation = async () => {
    setRunningSim(true);
    setErrorMsg(null);
    setFeedback(null);
    const shortageInput: WaterSimulationInput = {
      population: simInput.population,
      consumptionPerPersonLpd: Math.max(simInput.consumptionPerPersonLpd, 75),
      availableSupplyLpd: Math.min(simInput.availableSupplyLpd, 245000),
      distributionLossPct: Math.max(simInput.distributionLossPct, 28),
      annualGrowthRatePct: simInput.annualGrowthRatePct,
    };
    try {
      onChangeSimInput(shortageInput);
      await onRunBackendSimulation({
        ...shortageInput,
        label: 'Severe Water Shortage Simulation',
      });
      setFeedback(
        'Water shortage simulation persisted in SQLite & broadcast to Dashboard, 3D Twin, and Smart Alerts.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to run simulation.');
    } finally {
      setRunningSim(false);
    }
  };

  const handleRunCustomSimulation = async () => {
    setRunningSim(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onRunBackendSimulation({
        ...simInput,
        label: 'Custom Water Simulation',
      });
      setFeedback(
        'Simulation executed on backend and synchronized across Dashboard, 3D Village, and Alerts.',
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to run simulation.');
    } finally {
      setRunningSim(false);
    }
  };

  const handleClearSimulation = async () => {
    setRunningSim(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await onClearBackendSimulation();
      resetToVillage();
      setFeedback('Active simulation cleared. All modules restored to Measured Baseline.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to clear simulation.');
    } finally {
      setRunningSim(false);
    }
  };

  const statusTone =
    result.stressCategory === 'Critical Deficit'
      ? 'text-rose-400'
      : result.stressCategory === 'Stressed'
        ? 'text-amber-300'
        : result.stressCategory === 'Watch'
          ? 'text-cyan-300'
          : 'text-teal-300';

  const activeSim = snapshot.activeWaterSimulation;

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-slate-800/80 pb-6">
        <div>
          <p className="text-xs font-medium text-cyan-300/90">
            Deterministic Hydrological Engine · Real-Time Backend Sync (SSE)
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-white">
            Water Management Simulator
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Run authoritative water shortage simulations across the 3D Digital Twin, Dashboard, and
            Smart Alerts while keeping Measured Baseline data distinct from Simulated runs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-testid="btn-run-water-shortage"
            onClick={handleRunShortageSimulation}
            disabled={runningSim}
            className="inline-flex items-center gap-2 rounded-lg bg-rose-500 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {runningSim ? 'Running...' : 'Run Water Shortage Simulation'}
          </button>
          <button
            type="button"
            data-testid="btn-run-current-sim"
            onClick={handleRunCustomSimulation}
            disabled={runningSim}
            className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            Broadcast Sliders
          </button>
          <button
            type="button"
            onClick={resetToVillage}
            className="inline-flex items-center gap-2 rounded-lg bg-[#111F35] border border-slate-700/80 px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/50 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Baseline
          </button>
          <button
            type="button"
            onClick={handleApplyBaseline}
            disabled={applying}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500/20 border border-cyan-500/40 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/30 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {applying ? 'Applying...' : 'Commit Baseline'}
          </button>
        </div>
      </section>

      {activeSim && (() => {
        const simOut = activeSim.outputs as WaterSimulationResult;
        return (
          <div
            data-testid="active-water-sim-banner"
            className="rounded-xl bg-rose-500/10 border border-rose-500/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          >
            <div className="text-xs text-rose-100">
              <span className="font-mono font-semibold text-rose-300 mr-2">SIMULATED STATE ACTIVE</span>
              <span>
                {activeSim.label}: {simOut.waterAvailabilityPct}% availability ·{' '}
                {(simOut.dailyShortageLpd / 1000).toFixed(1)} kL/day deficit (distinct from
                Measured Baseline)
              </span>
            </div>
            <button
              type="button"
              data-testid="btn-clear-sim"
              onClick={handleClearSimulation}
              disabled={runningSim}
              className="inline-flex items-center gap-1 rounded-md bg-slate-900 border border-rose-500/40 px-3 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/20 whitespace-nowrap shrink-0"
            >
              <X className="h-3.5 w-3.5" /> Clear Simulation
            </button>
          </div>
        );
      })()}

      {feedback && (
        <div className="rounded-lg bg-teal-500/10 border border-teal-500/30 px-4 py-3 text-xs text-teal-200">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      {/* Main Split: Inputs + Live Outputs */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Controls Column */}
        <div className="xl:col-span-5 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Simulation Inputs</h2>
            <Sliders className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="sim-population" className="text-slate-300 font-medium">
                  Village Population (residents)
                </label>
                <span className="font-mono text-cyan-300 tabular-nums">
                  {simInput.population.toLocaleString('en-IN')}
                </span>
              </div>
              <input
                id="sim-population"
                type="range"
                min={1000}
                max={20000}
                step={50}
                value={simInput.population}
                onChange={(e) =>
                  onChangeSimInput({ ...simInput, population: Number(e.target.value) })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="sim-lpcd" className="text-slate-300 font-medium">
                  Consumption per Person (LPCD)
                </label>
                <span className="font-mono text-cyan-300 tabular-nums">
                  {simInput.consumptionPerPersonLpd} L/day
                </span>
              </div>
              <input
                id="sim-lpcd"
                type="range"
                min={40}
                max={150}
                step={5}
                value={simInput.consumptionPerPersonLpd}
                onChange={(e) =>
                  onChangeSimInput({
                    ...simInput,
                    consumptionPerPersonLpd: Number(e.target.value),
                  })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="sim-supply" className="text-slate-300 font-medium">
                  Available Gross Water Supply (L/day)
                </label>
                <span className="font-mono text-cyan-300 tabular-nums">
                  {simInput.availableSupplyLpd.toLocaleString('en-IN')} L
                </span>
              </div>
              <input
                id="sim-supply"
                type="range"
                min={100000}
                max={1200000}
                step={5000}
                value={simInput.availableSupplyLpd}
                onChange={(e) =>
                  onChangeSimInput({
                    ...simInput,
                    availableSupplyLpd: Number(e.target.value),
                  })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="sim-loss" className="text-slate-300 font-medium">
                  Distribution & Leakage Loss (%)
                </label>
                <span className="font-mono text-amber-300 tabular-nums">
                  {simInput.distributionLossPct.toFixed(1)}%
                </span>
              </div>
              <input
                id="sim-loss"
                type="range"
                min={2}
                max={45}
                step={0.5}
                value={simInput.distributionLossPct}
                onChange={(e) =>
                  onChangeSimInput({
                    ...simInput,
                    distributionLossPct: Number(e.target.value),
                  })
                }
                className="w-full accent-cyan-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="sim-growth" className="text-slate-300 font-medium">
                  Future Annual Population Growth (%)
                </label>
                <span className="font-mono text-cyan-300 tabular-nums">
                  {simInput.annualGrowthRatePct.toFixed(2)}% / yr
                </span>
              </div>
              <input
                id="sim-growth"
                type="range"
                min={0.5}
                max={5.0}
                step={0.05}
                value={simInput.annualGrowthRatePct}
                onChange={(e) =>
                  onChangeSimInput({
                    ...simInput,
                    annualGrowthRatePct: Number(e.target.value),
                  })
                }
                className="w-full accent-cyan-400"
              />
            </div>
          </div>

          {/* Transparent Mathematical Formulas */}
          <div className="pt-4 border-t border-slate-800/80 space-y-2">
            <h3 className="text-xs font-semibold text-slate-300">
              Transparent Mathematical Formulas
            </h3>
            <div className="space-y-1.5 font-mono text-[11px] text-slate-400 leading-relaxed">
              <p>
                Net Demand = Pop × LPCD = {result.inputs.population.toLocaleString('en-IN')} ×{' '}
                {result.inputs.consumptionPerPersonLpd} ={' '}
                <span className="text-slate-100">
                  {result.netDailyDemandLpd.toLocaleString('en-IN')} L/d
                </span>
              </p>
              <p>
                Effective Supply = Supply × (1 − Loss) ={' '}
                {result.inputs.availableSupplyLpd.toLocaleString('en-IN')} ×{' '}
                {(1 - result.inputs.distributionLossPct / 100).toFixed(3)} ={' '}
                <span className="text-slate-100">
                  {result.effectiveSupplyLpd.toLocaleString('en-IN')} L/d
                </span>
              </p>
              <p>
                Availability = (Effective / Demand) × 100 ={' '}
                <span className="text-cyan-300">{result.waterAvailabilityPct}%</span>
              </p>
            </div>
          </div>
        </div>

        {/* Outputs & Chart Column */}
        <div className="xl:col-span-7 space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
              <p className="text-xs text-slate-400">Daily Demand</p>
              <p className="mt-1.5 font-mono text-xl font-semibold text-white tabular-nums">
                {(result.netDailyDemandLpd / 1000).toFixed(1)} kL
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Gross req {(result.grossRequiredSupplyLpd / 1000).toFixed(1)} kL
              </p>
            </div>
            <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
              <p className="text-xs text-slate-400">Daily Shortage</p>
              <p
                className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
                  result.dailyShortageLpd > 0 ? 'text-rose-400' : 'text-teal-300'
                }`}
              >
                {result.dailyShortageLpd > 0
                  ? `${(result.dailyShortageLpd / 1000).toFixed(1)} kL`
                  : '0.0 kL'}
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                {result.dailySurplusLpd > 0
                  ? `Surplus ${(result.dailySurplusLpd / 1000).toFixed(1)} kL/d`
                  : `Loss ${(result.lossVolumeLpd / 1000).toFixed(1)} kL/d`}
              </p>
            </div>
            <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
              <p className="text-xs text-slate-400">Availability</p>
              <p className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${statusTone}`}>
                {result.waterAvailabilityPct}%
              </p>
              <p className="mt-1 text-[11px] text-slate-400">{result.stressCategory}</p>
            </div>
            <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
              <p className="text-xs text-slate-400">20-Yr Gross Need</p>
              <p className="mt-1.5 font-mono text-xl font-semibold text-cyan-300 tabular-nums">
                {(result.forecasts[3].requiredGrossLpd / 1000).toFixed(1)} kL
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                Pop {result.forecasts[3].projectedPopulation.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6">
            <h2 className="font-display text-lg font-semibold text-white mb-1">
              Future Water Requirement Forecast (kL/day)
            </h2>
            <p className="text-xs text-slate-400 mb-4">
              Compares net household demand and gross extraction required against fixed effective
              delivery
            </p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                  <XAxis dataKey="label" stroke="#94a3b8" fontSize={12} />
                  <YAxis stroke="#94a3b8" fontSize={12} unit=" kL" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0b1526',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="netDemandKl"
                    name="Net Demand (kL/d)"
                    fill="#06b6d4"
                    radius={[4, 4, 0, 0]}
                    barSize={26}
                  />
                  <Bar
                    dataKey="grossRequiredKl"
                    name="Gross Required incl. Loss (kL/d)"
                    fill="#334155"
                    radius={[4, 4, 0, 0]}
                    barSize={26}
                  />
                  <Line
                    type="monotone"
                    dataKey="effectiveSupplyKl"
                    name="Current Effective Supply (kL/d)"
                    stroke="#14b8a6"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#14b8a6' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6">
            <h2 className="font-display text-base font-semibold text-white mb-3 flex items-center gap-2">
              <Droplets className="h-4 w-4 text-cyan-400" />
              Calculated Engineering Recommendations
            </h2>
            <ul className="space-y-2.5 text-sm text-slate-300">
              {result.recommendations.map((rec, idx) => (
                <li key={idx} className="leading-relaxed">
                  <span className="font-mono text-xs text-cyan-400 mr-2">0{idx + 1}.</span>
                  {rec}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Water Tank Storage Gauge & Household-Level Ward Water Availability */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Elevated Water Tank Storage (ESR)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Live reservoir reserve synced to Smart Alerts & 3D Tank telemetry
                </p>
              </div>
              <span
                className={`font-mono text-sm font-semibold tabular-nums ${
                  storageStats.storageFillPct < 35
                    ? 'text-rose-400'
                    : storageStats.storageFillPct < 55
                      ? 'text-amber-300'
                      : 'text-teal-300'
                }`}
              >
                {storageStats.storageFillPct}% Full
              </span>
            </div>

            <div className="h-3.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  storageStats.storageFillPct < 35
                    ? 'bg-rose-500'
                    : storageStats.storageFillPct < 55
                      ? 'bg-amber-400'
                      : 'bg-gradient-to-r from-cyan-500 to-teal-400'
                }`}
                style={{ width: `${Math.min(100, storageStats.storageFillPct)}%` }}
              />
            </div>

            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg bg-[#08101E] border border-slate-800 p-3">
                <p className="text-slate-400">Current Level</p>
                <p className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                  {(storageStats.currentStorageLiters / 1000).toFixed(1)} kL
                </p>
              </div>
              <div className="rounded-lg bg-[#08101E] border border-slate-800 p-3">
                <p className="text-slate-400">Tank Capacity</p>
                <p className="mt-1 font-mono text-sm font-semibold text-cyan-300 tabular-nums">
                  {(storageStats.capacityLiters / 1000).toFixed(0)} kL
                </p>
              </div>
              <div className="rounded-lg bg-[#08101E] border border-slate-800 p-3">
                <p className="text-slate-400">Reserve Cover</p>
                <p className="mt-1 font-mono text-sm font-semibold text-teal-300 tabular-nums">
                  {storageStats.reserveHours} hrs
                </p>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="sim-tank-level" className="text-slate-300 font-medium">
                  Simulate Current Tank Storage (Liters)
                </label>
                <span className="font-mono text-cyan-300 tabular-nums">
                  {storageLiters.toLocaleString('en-IN')} L
                </span>
              </div>
              <input
                id="sim-tank-level"
                type="range"
                min={10000}
                max={storageStats.capacityLiters}
                step={2500}
                value={storageLiters}
                onChange={(e) => setStorageLiters(Number(e.target.value))}
                className="w-full accent-cyan-400"
              />
              <p className="mt-1.5 text-[11px] text-slate-400">
                Avg delivery per household:{' '}
                <span className="font-mono text-slate-200 tabular-nums">
                  {storageStats.litersPerHouseholdDay} L/HH/day
                </span>{' '}
                {storageStats.isLowStorage
                  ? '· Low Reserve Alert Active (<50% fill)'
                  : '· Reserve Within Healthy Operating Margin'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveStorage}
            disabled={savingStorage}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#111F35] border border-cyan-500/40 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/15 disabled:opacity-60 transition-colors"
          >
            <Save className="h-3.5 w-3.5" />
            {savingStorage ? 'Syncing Tank Telemetry...' : 'Save Tank Level to SQLite'}
          </button>
        </div>

        <div className="xl:col-span-7 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 overflow-x-auto">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Household-Level Water Availability by Ward
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Per-ward piped access, daily household allocation, and localized deficit detection
              </p>
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {wardBreakdown.length} wards tracked
            </span>
          </div>

          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-2.5 pr-3 font-medium">Ward / Cluster</th>
                <th className="py-2.5 px-2.5 font-medium text-right">Households</th>
                <th className="py-2.5 px-2.5 font-medium text-right">Piped %</th>
                <th className="py-2.5 px-2.5 font-medium text-right">L / HH / Day</th>
                <th className="py-2.5 px-2.5 font-medium text-right">Ward Deficit</th>
                <th className="py-2.5 pl-2.5 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {wardBreakdown.map((w) => {
                const deficitLpd = Math.max(0, w.estimatedDailyDemandLpd - w.estimatedSupplyLpd);
                const metPct =
                  w.estimatedDailyDemandLpd > 0
                    ? Math.round((w.estimatedSupplyLpd / w.estimatedDailyDemandLpd) * 100)
                    : 100;
                return (
                  <tr key={w.wardName} className="hover:bg-slate-800/35">
                    <td className="py-3 pr-3">
                      <p className="font-medium text-white">{w.wardName}</p>
                      <p className="text-[11px] text-slate-400">
                        {w.pipedWaterConnected.toLocaleString('en-IN')} piped HH · {metPct}% met
                      </p>
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-slate-200">
                      {w.householdCount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-cyan-300">
                      {w.pipedCoveragePct}%
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-white">
                      {w.litersPerHouseholdDay} L
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-rose-300">
                      {deficitLpd > 0 ? `${(deficitLpd / 1000).toFixed(1)} kL` : '0.0 kL'}
                    </td>
                    <td className="py-3 pl-2.5 text-right font-medium">
                      <span
                        className={
                          w.shortageRisk === 'Deficit'
                            ? 'text-rose-400'
                            : w.shortageRisk === 'Watch'
                              ? 'text-amber-300'
                              : 'text-teal-300'
                        }
                      >
                        {w.shortageRisk}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Save Scenario + Saved Scenarios Table */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <form
          onSubmit={handleSave}
          className="xl:col-span-4 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-white">
            Save Simulation Scenario
          </h2>
          <p className="text-xs text-slate-400">
            Store this configuration in SQLite to compare against other plans in Budget & Reports.
          </p>
          <div>
            <label htmlFor="scen-name" className="block text-xs font-medium text-slate-300 mb-1">
              Scenario Name
            </label>
            <input
              id="scen-name"
              type="text"
              required
              placeholder="e.g., Phase 2 Leakage + Check Dam"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              className="w-full rounded-lg bg-[#08101E] border border-slate-700/80 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="scen-capex" className="block text-xs font-medium text-slate-300 mb-1">
              Estimated CAPEX (INR · Estimate)
            </label>
            <input
              id="scen-capex"
              type="number"
              min={0}
              step={50000}
              value={scenarioCapex}
              onChange={(e) => setScenarioCapex(e.target.value)}
              className="w-full rounded-lg bg-[#08101E] border border-slate-700/80 px-3 py-2 text-sm font-mono text-white focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="scen-desc" className="block text-xs font-medium text-slate-300 mb-1">
              Intervention Notes
            </label>
            <textarea
              id="scen-desc"
              rows={2}
              placeholder="Describe supply additions or loss reduction works..."
              value={scenarioDesc}
              onChange={(e) => setScenarioDesc(e.target.value)}
              className="w-full rounded-lg bg-[#08101E] border border-slate-700/80 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Scenario to Database'}
          </button>
        </form>

        <div className="xl:col-span-8 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 overflow-x-auto">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-white">
              Saved Water Scenarios
            </h2>
            <span className="text-xs text-slate-400 font-mono tabular-nums">
              {snapshot.scenarios.length} stored
            </span>
          </div>
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-800 text-xs text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Scenario</th>
                <th className="py-2.5 px-3 font-medium text-right">Supply</th>
                <th className="py-2.5 px-3 font-medium text-right">Loss</th>
                <th className="py-2.5 px-3 font-medium text-right">Shortage</th>
                <th className="py-2.5 px-3 font-medium text-right">Availability</th>
                <th className="py-2.5 px-3 font-medium text-right">Est. CAPEX</th>
                <th className="py-2.5 pl-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {snapshot.scenarios.map((s) => (
                <tr key={s.id} className="hover:bg-slate-800/35">
                  <td className="py-3 pr-4">
                    <p className="font-medium text-white">{s.name}</p>
                    <p className="text-xs text-slate-400 line-clamp-1">{s.description}</p>
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-200">
                    {(s.availableSupplyLpd / 1000).toFixed(0)} kL
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-300">
                    {s.distributionLossPct}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-rose-300">
                    {s.dailyShortageLpd > 0
                      ? `${(s.dailyShortageLpd / 1000).toFixed(1)} kL`
                      : '0.0 kL'}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-cyan-300">
                    {s.availabilityPct}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-slate-200">
                    {formatInr(s.estimatedCapexInr)}
                  </td>
                  <td className="py-3 pl-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeSimInput({
                            population: s.populationInput,
                            consumptionPerPersonLpd: s.consumptionPerPersonLpd,
                            availableSupplyLpd: s.availableSupplyLpd,
                            distributionLossPct: s.distributionLossPct,
                            annualGrowthRatePct: s.annualGrowthRatePct,
                          })
                        }
                        className="text-xs font-medium text-cyan-300 hover:text-cyan-200"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteScenario(s.id)}
                        aria-label={`Delete scenario ${s.name}`}
                        className="p-1 text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
