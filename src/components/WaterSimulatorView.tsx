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
import { useTheme } from '../lib/theme';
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
  const { chartPalette } = useTheme();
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
      ? 'text-critical'
      : result.stressCategory === 'Stressed'
        ? 'text-warning'
        : result.stressCategory === 'Watch'
          ? 'text-blueprint'
          : 'text-arch-green';

  const activeSim = snapshot.activeWaterSimulation;
  const grossKl = (simInput.availableSupplyLpd / 1000).toFixed(0);
  const lossKl = (result.lossVolumeLpd / 1000).toFixed(1);
  const effKl = (result.effectiveSupplyLpd / 1000).toFixed(1);
  const demandKl = (result.netDailyDemandLpd / 1000).toFixed(1);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between border-b border-hairline pb-5">
        <div className="min-w-0">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
            Hydrological Systems · ESR &amp; Distribution Network
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
            Water Intelligence
          </h1>
          <p className="mt-1 max-w-xl text-sm text-ink-secondary">
            Monitor overhead tank storage, daily water supply and demand, leakage losses, and ward
            water availability.
          </p>
        </div>
        <div className="flex flex-wrap xl:flex-nowrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="btn-run-water-shortage"
            onClick={handleRunShortageSimulation}
            disabled={runningSim}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-burgundy hover:bg-burgundy-hover px-3.5 py-2 text-xs font-medium text-surface disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {runningSim ? 'Running...' : 'Simulate Water Shortage'}
          </button>
          <button
            type="button"
            data-testid="btn-run-current-sim"
            onClick={handleRunCustomSimulation}
            disabled={runningSim}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-ink hover:bg-ink-secondary px-3.5 py-2 text-xs font-medium text-surface disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            Run Simulation
          </button>
          <button
            type="button"
            onClick={resetToVillage}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-surface border border-hairline hover:bg-stone px-3 py-2 text-xs font-medium text-ink transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5 text-ink-muted" /> Reset
          </button>
          <button
            type="button"
            onClick={handleApplyBaseline}
            disabled={applying}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-surface border border-arch-green/50 px-3 py-2 text-xs font-medium text-arch-green hover:bg-arch-green/8 disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {applying ? 'Applying...' : 'Save as Baseline'}
          </button>
        </div>
      </section>

      {activeSim && (() => {
        const simOut = activeSim.outputs as WaterSimulationResult;
        return (
          <div
            data-testid="active-water-sim-banner"
            className="rounded-[2px] bg-burgundy/8 border border-burgundy/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          >
            <div className="text-xs text-ink">
              <span className="font-mono uppercase text-[11px] font-semibold text-burgundy mr-2">
                Active Simulation
              </span>
              <span className="tabular-nums">
                {activeSim.label} — {simOut.waterAvailabilityPct}% availability ·{' '}
                {(simOut.dailyShortageLpd / 1000).toFixed(1)} kL/day shortfall
              </span>
            </div>
            <button
              type="button"
              data-testid="btn-clear-sim"
              onClick={handleClearSimulation}
              disabled={runningSim}
              className="inline-flex items-center gap-1 rounded-[2px] bg-surface border border-burgundy/50 px-3 py-1.5 text-xs font-medium text-burgundy hover:bg-burgundy/10 whitespace-nowrap shrink-0"
            >
              <X className="h-3.5 w-3.5" /> Clear Simulation
            </button>
          </div>
        );
      })()}

      {feedback && (
        <div className="rounded-[2px] bg-arch-green/10 border border-arch-green/35 px-4 py-2.5 text-xs font-medium text-arch-green">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-[2px] bg-critical/8 border border-critical/40 px-4 py-2.5 text-xs font-medium text-critical">
          {errorMsg}
        </div>
      )}

      {/* Architectural Water Supply Flow Schematic */}
      <section className="rounded-[2px] bg-surface border border-hairline p-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 pb-3.5 mb-5 border-b border-hairline">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
              Schematic 01 — Hydraulic Balance
            </p>
            <h2 className="font-display text-lg font-semibold text-ink">
              Water Supply &amp; Distribution Flow
            </h2>
          </div>
          <span className={`font-mono text-xs font-semibold tabular-nums ${statusTone}`}>
            {result.stressCategory.toUpperCase()} · {result.waterAvailabilityPct}% COVERAGE
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 920 156"
            className="w-full min-w-[680px] h-auto"
            role="img"
            aria-label="Village water supply flow diagram"
          >
            <line x1="175" y1="62" x2="255" y2="62" stroke={chartPalette.blueprint} strokeWidth="2" />
            <line x1="445" y1="62" x2="535" y2="62" stroke={chartPalette.blueprint} strokeWidth="2" />
            <line x1="725" y1="62" x2="775" y2="62" stroke={chartPalette.accent} strokeWidth="2" />
            <path
              d="M 490 62 L 490 124 L 535 124"
              fill="none"
              stroke={chartPalette.critical}
              strokeWidth="1.75"
              strokeDasharray="5 4"
            />

            {/* Node 1: Gross Supply */}
            <rect x="8" y="22" width="167" height="80" rx="2" fill={chartPalette.surfaceAlt} stroke={chartPalette.borderStrong} strokeWidth="1" />
            <text x="20" y="42" fill={chartPalette.inkMuted} fontSize="10" fontWeight="500" fontFamily="IBM Plex Mono, monospace">
              GROSS SUPPLY
            </text>
            <text x="20" y="68" fill={chartPalette.ink} fontSize="19" fontWeight="600" fontFamily="Manrope, sans-serif">
              {grossKl} kL/d
            </text>
            <text x="20" y="88" fill={chartPalette.inkSecondary} fontSize="10.5" fontFamily="IBM Plex Mono, monospace">
              {snapshot.waterResources.length} Active Sources
            </text>

            {/* Node 2: Treatment + Tank */}
            <rect x="255" y="22" width="190" height="80" rx="2" fill={chartPalette.surface} stroke={chartPalette.blueprint} strokeWidth="1.3" />
            <text x="267" y="42" fill={chartPalette.blueprint} fontSize="10" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
              TREATMENT &amp; ESR TANK
            </text>
            <text x="267" y="68" fill={chartPalette.ink} fontSize="19" fontWeight="600" fontFamily="Manrope, sans-serif">
              {storageStats.storageFillPct}% Full
            </text>
            <text x="267" y="88" fill={chartPalette.inkSecondary} fontSize="10.5" fontFamily="IBM Plex Mono, monospace">
              {(storageStats.currentStorageLiters / 1000).toFixed(0)}/{(storageStats.capacityLiters / 1000).toFixed(0)} kL · {storageStats.reserveHours}h
            </text>

            {/* Node 3: Effective Delivery */}
            <rect x="535" y="22" width="190" height="80" rx="2" fill={chartPalette.surface} stroke={chartPalette.accent} strokeWidth="1.3" />
            <text x="547" y="42" fill={chartPalette.accent} fontSize="10" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
              EFFECTIVE DELIVERY
            </text>
            <text x="547" y="68" fill={chartPalette.ink} fontSize="19" fontWeight="600" fontFamily="Manrope, sans-serif">
              {effKl} kL/d
            </text>
            <text x="547" y="88" fill={chartPalette.inkSecondary} fontSize="10.5" fontFamily="IBM Plex Mono, monospace">
              vs {demandKl} kL/d demand
            </text>

            {/* Node 4: Village Wards */}
            <rect x="775" y="22" width="136" height="80" rx="2" fill={chartPalette.surfaceAlt} stroke={chartPalette.borderStrong} strokeWidth="1" />
            <text x="786" y="42" fill={chartPalette.inkMuted} fontSize="10" fontWeight="500" fontFamily="IBM Plex Mono, monospace">
              VILLAGE WARDS
            </text>
            <text
              x="786"
              y="68"
              fill={result.dailyShortageLpd > 0 ? chartPalette.critical : chartPalette.ok}
              fontSize="17"
              fontWeight="600"
              fontFamily="Manrope, sans-serif"
            >
              {result.dailyShortageLpd > 0 ? `-${(result.dailyShortageLpd / 1000).toFixed(1)} kL` : 'Balanced'}
            </text>
            <text x="786" y="88" fill={chartPalette.inkSecondary} fontSize="10.5" fontFamily="IBM Plex Mono, monospace">
              {simInput.population.toLocaleString('en-IN')} pop.
            </text>

            {/* Branch: Leakage Loss */}
            <rect x="535" y="108" width="248" height="36" rx="2" fill={chartPalette.surface} stroke={chartPalette.critical} strokeWidth="1.1" strokeDasharray="4 3" />
            <text x="548" y="130" fill={chartPalette.critical} fontSize="10.5" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
              LOSS: {lossKl} kL/d ({simInput.distributionLossPct.toFixed(1)}%)
            </text>
          </svg>
        </div>
      </section>

      {/* Main Split: Controls + Forecast Chart */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 rounded-[2px] bg-surface border border-hairline p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-hairline pb-3.5">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                Model Inputs
              </p>
              <h2 className="font-display text-lg font-semibold text-ink">
                Water Supply Parameters
              </h2>
            </div>
            <Sliders className="h-4 w-4 text-blueprint" aria-hidden="true" />
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="sim-population" className="text-ink-secondary font-medium">
                  Village Population
                </label>
                <span className="font-mono font-semibold text-ink tabular-nums">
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
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="sim-lpcd" className="text-ink-secondary font-medium">
                  Per-Person Daily Use (LPCD)
                </label>
                <span className="font-mono font-semibold text-blueprint tabular-nums">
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
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="sim-supply" className="text-ink-secondary font-medium">
                  Available Gross Supply (L/day)
                </label>
                <span className="font-mono font-semibold text-blueprint tabular-nums">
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
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="sim-loss" className="text-ink-secondary font-medium">
                  Distribution &amp; Leakage Loss (%)
                </label>
                <span className="font-mono font-semibold text-burgundy tabular-nums">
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
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="sim-growth" className="text-ink-secondary font-medium">
                  Annual Population Growth (%)
                </label>
                <span className="font-mono font-semibold text-ink tabular-nums">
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
                className="w-full"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-hairline space-y-1.5">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.12em] font-semibold text-ink">
              Water Balance Equation
            </h3>
            <div className="space-y-1 font-mono text-[11px] text-ink-muted leading-relaxed tabular-nums">
              <p>
                Demand: {result.inputs.population.toLocaleString('en-IN')} ×{' '}
                {result.inputs.consumptionPerPersonLpd} L ={' '}
                <span className="text-ink font-medium">
                  {result.netDailyDemandLpd.toLocaleString('en-IN')} L/d
                </span>
              </p>
              <p>
                Supply: {result.inputs.availableSupplyLpd.toLocaleString('en-IN')} ×{' '}
                {(1 - result.inputs.distributionLossPct / 100).toFixed(3)} ={' '}
                <span className="text-ink font-medium">
                  {result.effectiveSupplyLpd.toLocaleString('en-IN')} L/d
                </span>
              </p>
              <p>
                Coverage:{' '}
                <span className="text-blueprint font-semibold">{result.waterAvailabilityPct}%</span>
              </p>
            </div>
          </div>
        </div>

        <div className="xl:col-span-7 space-y-6">
          {/* Hairline-ruled 4-cell Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-hairline border border-hairline rounded-[2px]">
            <div className="bg-surface p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                Daily Demand
              </p>
              <p className="mt-1.5 font-display text-2xl font-semibold text-ink tabular-nums">
                {demandKl} kL
              </p>
              <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
                Gross {(result.grossRequiredSupplyLpd / 1000).toFixed(1)} kL
              </p>
            </div>
            <div className="bg-surface p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                Daily Shortage
              </p>
              <p
                className={`mt-1.5 font-display text-2xl font-semibold tabular-nums ${
                  result.dailyShortageLpd > 0 ? 'text-critical' : 'text-arch-green'
                }`}
              >
                {result.dailyShortageLpd > 0
                  ? `${(result.dailyShortageLpd / 1000).toFixed(1)} kL`
                  : '0.0 kL'}
              </p>
              <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
                {result.dailySurplusLpd > 0
                  ? `Surplus ${(result.dailySurplusLpd / 1000).toFixed(1)} kL`
                  : `Loss ${lossKl} kL`}
              </p>
            </div>
            <div className="bg-surface p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                Availability
              </p>
              <p className={`mt-1.5 font-display text-2xl font-semibold tabular-nums ${statusTone}`}>
                {result.waterAvailabilityPct}%
              </p>
              <p className="mt-1 text-xs text-ink-muted">{result.stressCategory}</p>
            </div>
            <div className="bg-surface p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                20-Year Need
              </p>
              <p className="mt-1.5 font-display text-2xl font-semibold text-blueprint tabular-nums">
                {(result.forecasts[3].requiredGrossLpd / 1000).toFixed(1)} kL
              </p>
              <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
                Pop {result.forecasts[3].projectedPopulation.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="rounded-[2px] bg-surface border border-hairline p-6">
            <div className="border-b border-hairline pb-3.5 mb-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                Fig. 01 — Multi-Decade Forecast
              </p>
              <h2 className="font-display text-lg font-semibold text-ink">
                Future Water Requirement Trajectory (kL/day)
              </h2>
            </div>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="2 3" stroke={chartPalette.grid} vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke={chartPalette.axisText}
                    fontSize={11}
                    tickLine={false}
                    style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                  />
                  <YAxis
                    stroke={chartPalette.axisText}
                    fontSize={11}
                    width={58}
                    tickFormatter={(v) => `${v} kL`}
                    tickLine={false}
                    style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: chartPalette.tooltipBg,
                      border: `1px solid ${chartPalette.tooltipBorder}`,
                      borderRadius: '2px',
                      fontSize: '12px',
                      color: chartPalette.tooltipText,
                      boxShadow: 'none',
                    }}
                  />
                  <Bar
                    dataKey="netDemandKl"
                    name="Net Demand (kL/d)"
                    fill={chartPalette.blueprint}
                    radius={[1, 1, 0, 0]}
                    barSize={22}
                  />
                  <Bar
                    dataKey="grossRequiredKl"
                    name="Gross Required incl. Loss (kL/d)"
                    fill={chartPalette.archGreen}
                    radius={[1, 1, 0, 0]}
                    barSize={22}
                  />
                  <Line
                    type="monotone"
                    dataKey="effectiveSupplyKl"
                    name="Effective Supply (kL/d)"
                    stroke={chartPalette.burgundy}
                    strokeWidth={2}
                    dot={{ r: 3.5, fill: chartPalette.burgundy }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-[2px] bg-surface border border-hairline p-5">
            <h2 className="font-display text-base font-semibold text-ink mb-3 flex items-center gap-2">
              <Droplets className="h-4 w-4 text-blueprint" />
              Water Planning Recommendations
            </h2>
            <ul className="space-y-2 text-xs text-ink-secondary">
              {result.recommendations.map((rec, idx) => (
                <li key={idx} className="leading-relaxed">
                  <span className="font-mono font-semibold text-burgundy mr-2">
                    0{idx + 1}.
                  </span>
                  {rec}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Overhead Tank Storage + Ward Availability Table */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 rounded-[2px] bg-surface border border-hairline p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-end justify-between gap-3 border-b border-hairline pb-3.5">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                  ESR Telemetry
                </p>
                <h2 className="font-display text-lg font-semibold text-ink">
                  Overhead Water Tank Storage
                </h2>
              </div>
              <span
                className={`font-mono text-sm font-semibold tabular-nums ${
                  storageStats.storageFillPct < 35
                    ? 'text-critical'
                    : storageStats.storageFillPct < 55
                      ? 'text-warning'
                      : 'text-blueprint'
                }`}
              >
                {storageStats.storageFillPct}% FULL
              </span>
            </div>

            <div className="grid grid-cols-12 gap-4 items-center">
              <div className="col-span-5 flex items-center justify-center">
                <div className="flex items-stretch gap-2 h-44">
                  <div className="flex flex-col justify-between font-mono text-[10px] text-ink-muted text-right py-0.5 tabular-nums">
                    <span>100%</span>
                    <span>75%</span>
                    <span className="text-warning font-medium">50%</span>
                    <span>25%</span>
                    <span>0%</span>
                  </div>
                  <div className="relative w-20 rounded-[2px] border border-hairline-strong bg-stone overflow-hidden flex flex-col justify-end">
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-1/2 border-t border-dashed border-warning z-10"
                    />
                    <div
                      className={`w-full transition-all duration-300 ${
                        storageStats.storageFillPct < 35
                          ? 'bg-critical/85'
                          : storageStats.storageFillPct < 55
                            ? 'bg-warning/85'
                            : 'bg-blueprint/85'
                      }`}
                      style={{ height: `${Math.min(100, storageStats.storageFillPct)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="col-span-7 grid grid-cols-1 gap-px bg-hairline border border-hairline text-xs">
                <div className="bg-surface p-2.5">
                  <p className="font-mono text-[10px] uppercase text-ink-muted">Current Volume</p>
                  <p className="mt-0.5 font-display text-lg font-semibold text-ink tabular-nums">
                    {(storageStats.currentStorageLiters / 1000).toFixed(1)} kL
                  </p>
                </div>
                <div className="bg-surface p-2.5">
                  <p className="font-mono text-[10px] uppercase text-ink-muted">Tank Capacity</p>
                  <p className="mt-0.5 font-display text-lg font-semibold text-blueprint tabular-nums">
                    {(storageStats.capacityLiters / 1000).toFixed(0)} kL
                  </p>
                </div>
                <div className="bg-surface p-2.5">
                  <p className="font-mono text-[10px] uppercase text-ink-muted">Reserve Duration</p>
                  <p className="mt-0.5 font-display text-lg font-semibold text-arch-green tabular-nums">
                    {storageStats.reserveHours} hrs
                  </p>
                </div>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="sim-tank-level" className="text-ink-secondary font-medium">
                  Adjust Current Tank Level (L)
                </label>
                <span className="font-mono font-semibold text-blueprint tabular-nums">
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
                className="w-full"
              />
              <p className="mt-1.5 font-mono text-[11px] text-ink-muted tabular-nums">
                Avg delivery:{' '}
                <span className="text-ink font-medium">{storageStats.litersPerHouseholdDay} L/home/d</span>{' '}
                · {storageStats.isLowStorage ? 'LOW RESERVE (<50%)' : 'HEALTHY RESERVE'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveStorage}
            disabled={savingStorage}
            className="w-full inline-flex items-center justify-center gap-2 rounded-[2px] bg-ink hover:bg-ink-secondary text-surface px-4 py-2 text-xs font-medium disabled:opacity-60 transition-colors"
          >
            <Save className="h-3.5 w-3.5" />
            {savingStorage ? 'Saving Tank Level...' : 'Save Tank Level'}
          </button>
        </div>

        <div className="xl:col-span-7 rounded-[2px] bg-surface border border-hairline p-6 overflow-x-auto">
          <div className="flex items-end justify-between border-b border-hairline pb-3.5 mb-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                Ward Distribution Schedule
              </p>
              <h2 className="font-display text-lg font-semibold text-ink">
                Household Water Availability by Ward
              </h2>
            </div>
            <span className="font-mono text-[11px] text-ink-muted tabular-nums">
              {wardBreakdown.length} WARDS
            </span>
          </div>

          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-hairline font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                <th className="py-2.5 pr-3 font-medium">Ward</th>
                <th className="py-2.5 px-2.5 font-medium text-right">Households</th>
                <th className="py-2.5 px-2.5 font-medium text-right">Piped %</th>
                <th className="py-2.5 px-2.5 font-medium text-right">L/Home/Day</th>
                <th className="py-2.5 px-2.5 font-medium text-right">Shortfall</th>
                <th className="py-2.5 pl-2.5 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline text-xs">
              {wardBreakdown.map((w) => {
                const deficitLpd = Math.max(0, w.estimatedDailyDemandLpd - w.estimatedSupplyLpd);
                const metPct =
                  w.estimatedDailyDemandLpd > 0
                    ? Math.round((w.estimatedSupplyLpd / w.estimatedDailyDemandLpd) * 100)
                    : 100;
                return (
                  <tr key={w.wardName} className="hover:bg-stone/40">
                    <td className="py-3 pr-3">
                      <p className="font-medium text-ink">{w.wardName}</p>
                      <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                        {w.pipedWaterConnected.toLocaleString('en-IN')} piped · {metPct}% met
                      </p>
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-ink-secondary">
                      {w.householdCount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums font-medium text-blueprint">
                      {w.pipedCoveragePct}%
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-ink">
                      {w.litersPerHouseholdDay} L
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-critical">
                      {deficitLpd > 0 ? `${(deficitLpd / 1000).toFixed(1)} kL` : '0.0 kL'}
                    </td>
                    <td className="py-3 pl-2.5 text-right font-semibold">
                      <span
                        className={
                          w.shortageRisk === 'Deficit'
                            ? 'text-critical'
                            : w.shortageRisk === 'Watch'
                              ? 'text-warning'
                              : 'text-arch-green'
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
          className="xl:col-span-4 rounded-[2px] bg-surface border border-hairline p-6 space-y-4"
        >
          <div className="border-b border-hairline pb-3">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
              Archive Run
            </p>
            <h2 className="font-display text-lg font-semibold text-ink">Save Water Scenario</h2>
          </div>
          <div>
            <label htmlFor="scen-name" className="block text-xs font-medium text-ink-secondary mb-1">
              Scenario Name
            </label>
            <input
              id="scen-name"
              type="text"
              required
              placeholder="e.g., Phase 2 Leakage Repair & Check Dam"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-sm text-ink placeholder-ink-muted focus:border-ink focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="scen-capex" className="block text-xs font-medium text-ink-secondary mb-1">
              Estimated Cost (INR)
            </label>
            <input
              id="scen-capex"
              type="number"
              min={0}
              step={50000}
              value={scenarioCapex}
              onChange={(e) => setScenarioCapex(e.target.value)}
              className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-sm font-mono tabular-nums text-ink focus:border-ink focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="scen-desc" className="block text-xs font-medium text-ink-secondary mb-1">
              Notes
            </label>
            <textarea
              id="scen-desc"
              rows={2}
              placeholder="Describe supply improvements or leakage repairs..."
              value={scenarioDesc}
              onChange={(e) => setScenarioDesc(e.target.value)}
              className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-sm text-ink placeholder-ink-muted focus:border-ink focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 rounded-[2px] bg-burgundy hover:bg-burgundy-hover px-4 py-2 text-xs font-medium text-surface disabled:opacity-60 transition-colors"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Scenario'}
          </button>
        </form>

        <div className="xl:col-span-8 rounded-[2px] bg-surface border border-hairline p-6 overflow-x-auto">
          <div className="flex items-end justify-between border-b border-hairline pb-3.5 mb-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                Persisted Ledger
              </p>
              <h2 className="font-display text-lg font-semibold text-ink">Saved Water Scenarios</h2>
            </div>
            <span className="font-mono text-[11px] text-ink-muted tabular-nums">
              {snapshot.scenarios.length} SAVED
            </span>
          </div>
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-hairline font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                <th className="py-2.5 pr-4 font-medium">Scenario</th>
                <th className="py-2.5 px-3 font-medium text-right">Supply</th>
                <th className="py-2.5 px-3 font-medium text-right">Loss</th>
                <th className="py-2.5 px-3 font-medium text-right">Shortfall</th>
                <th className="py-2.5 px-3 font-medium text-right">Avail.</th>
                <th className="py-2.5 px-3 font-medium text-right">Est. Cost</th>
                <th className="py-2.5 pl-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {snapshot.scenarios.map((s) => (
                <tr key={s.id} className="hover:bg-stone/40">
                  <td className="py-3 pr-4">
                    <p className="font-medium text-ink">{s.name}</p>
                    <p className="text-xs text-ink-muted line-clamp-1">{s.description}</p>
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-ink-secondary">
                    {(s.availableSupplyLpd / 1000).toFixed(0)} kL
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-ink-secondary">
                    {s.distributionLossPct}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-critical">
                    {s.dailyShortageLpd > 0
                      ? `${(s.dailyShortageLpd / 1000).toFixed(1)} kL`
                      : '0.0 kL'}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-blueprint font-semibold">
                    {s.availabilityPct}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums text-ink">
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
                        className="text-xs font-medium text-burgundy hover:underline"
                      >
                        Load
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteScenario(s.id)}
                        aria-label={`Delete scenario ${s.name}`}
                        className="p-1 text-ink-muted hover:text-critical"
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
