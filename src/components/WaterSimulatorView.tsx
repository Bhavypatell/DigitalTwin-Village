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
        ? 'text-signal'
        : result.stressCategory === 'Watch'
          ? 'text-blueprint'
          : 'text-ok';

  const activeSim = snapshot.activeWaterSimulation;
  const grossKl = (simInput.availableSupplyLpd / 1000).toFixed(0);
  const lossKl = (result.lossVolumeLpd / 1000).toFixed(1);
  const effKl = (result.effectiveSupplyLpd / 1000).toFixed(1);
  const demandKl = (result.netDailyDemandLpd / 1000).toFixed(1);

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-olive">
            HYDRAULIC INSTRUMENTATION · REAL-TIME BACKEND SYNC (SSE)
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-ink">
            Water Management Station
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">
            Monitor elevated storage reserves, hydraulic flow balance, distribution leakage, and
            ward-level delivery while broadcasting live stress runs across the 3D Twin.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="btn-run-water-shortage"
            onClick={handleRunShortageSimulation}
            disabled={runningSim}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-critical px-3.5 py-2 text-xs font-mono font-semibold text-warmwhite hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap"
          >
            <AlertTriangle className="h-3.5 w-3.5" />
            {runningSim ? 'Running...' : 'Run Water Shortage Simulation'}
          </button>
          <button
            type="button"
            data-testid="btn-run-current-sim"
            onClick={handleRunCustomSimulation}
            disabled={runningSim}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest px-3.5 py-2 text-xs font-mono font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap"
          >
            <Play className="h-3.5 w-3.5" />
            Broadcast Sliders
          </button>
          <button
            type="button"
            onClick={resetToVillage}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-surface border border-hairline hover:border-hairline-strong px-3 py-2 text-xs font-mono text-ink transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5 text-olive" /> Reset
          </button>
          <button
            type="button"
            onClick={handleApplyBaseline}
            disabled={applying}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-blueprint-fill/15 border border-blueprint-fill/50 px-3 py-2 text-xs font-mono font-semibold text-blueprint hover:bg-blueprint-fill/25 disabled:opacity-60 transition-colors whitespace-nowrap"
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
            className="rounded-[2px] bg-critical/10 border border-critical px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
          >
            <div className="text-xs text-ink">
              <span className="font-mono font-semibold text-critical mr-2">SIMULATED STATE ACTIVE</span>
              <span className="font-mono">
                {activeSim.label}: {simOut.waterAvailabilityPct}% availability ·{' '}
                {(simOut.dailyShortageLpd / 1000).toFixed(1)} kL/d deficit
              </span>
            </div>
            <button
              type="button"
              data-testid="btn-clear-sim"
              onClick={handleClearSimulation}
              disabled={runningSim}
              className="inline-flex items-center gap-1 rounded-[2px] bg-surface border border-critical px-3 py-1 text-xs font-mono font-medium text-critical hover:bg-critical/15 whitespace-nowrap shrink-0"
            >
              <X className="h-3.5 w-3.5" /> Clear Simulation
            </button>
          </div>
        );
      })()}

      {feedback && (
        <div className="rounded-[2px] bg-ok/10 border border-ok/40 px-4 py-2.5 text-xs font-mono text-ok">
          {feedback}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-[2px] bg-critical/10 border border-critical/50 px-4 py-2.5 text-xs font-mono text-critical">
          {errorMsg}
        </div>
      )}

      {/* Hydraulic Flow Schematic Instrument */}
      <section className="rounded-[2px] bg-surface border border-hairline p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 mb-4 border-b border-hairline">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-olive">
              HYDRAULIC MASS BALANCE SCHEMATIC
            </p>
            <h2 className="font-display text-base font-bold text-ink">
              Source Extraction → ESR Distribution → Leakage &amp; Ward Delivery
            </h2>
          </div>
          <span className={`font-mono text-xs font-semibold ${statusTone}`}>
            {result.stressCategory.toUpperCase()} · {result.waterAvailabilityPct}% COVERAGE
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 920 156"
            className="w-full min-w-[680px] h-auto"
            role="img"
            aria-label="Village water supply hydraulic flow diagram"
          >
            {/* Connecting pipes */}
            <line x1="175" y1="62" x2="255" y2="62" stroke={chartPalette.blueprint} strokeWidth="3" />
            <line x1="445" y1="62" x2="535" y2="62" stroke={chartPalette.blueprint} strokeWidth="3" />
            <line x1="725" y1="62" x2="775" y2="62" stroke={chartPalette.olive} strokeWidth="3" />
            {/* Leakage branch down */}
            <path
              d="M 490 62 L 490 124 L 535 124"
              fill="none"
              stroke={chartPalette.signal}
              strokeWidth="2.5"
              strokeDasharray="5 4"
            />

            {/* Node 1: Gross Extraction */}
            <rect x="8" y="22" width="167" height="80" fill="none" stroke={chartPalette.tooltipBorder} strokeWidth="1.2" />
            <text x="20" y="42" fill={chartPalette.axisText} fontSize="10" fontFamily="IBM Plex Mono, monospace">
              01 GROSS SUPPLY
            </text>
            <text x="20" y="68" fill={chartPalette.tooltipText} fontSize="19" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
              {grossKl} kL/d
            </text>
            <text x="20" y="88" fill={chartPalette.axisText} fontSize="10" fontFamily="IBM Plex Mono, monospace">
              {snapshot.waterResources.length} Active Sources
            </text>

            {/* Node 2: Treatment + ESR Tank */}
            <rect x="255" y="22" width="190" height="80" fill="none" stroke={chartPalette.blueprint} strokeWidth="1.5" />
            <text x="267" y="42" fill={chartPalette.blueprint} fontSize="10" fontFamily="IBM Plex Mono, monospace">
              02 TREATMENT + ESR
            </text>
            <text x="267" y="68" fill={chartPalette.tooltipText} fontSize="19" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
              {storageStats.storageFillPct}% FILL
            </text>
            <text x="267" y="88" fill={chartPalette.axisText} fontSize="10" fontFamily="IBM Plex Mono, monospace">
              {(storageStats.currentStorageLiters / 1000).toFixed(0)}/{(storageStats.capacityLiters / 1000).toFixed(0)} kL · {storageStats.reserveHours}h cover
            </text>

            {/* Node 3: Effective Delivery */}
            <rect x="535" y="22" width="190" height="80" fill="none" stroke={chartPalette.olive} strokeWidth="1.5" />
            <text x="547" y="42" fill={chartPalette.olive} fontSize="10" fontFamily="IBM Plex Mono, monospace">
              03 EFFECTIVE DELIVERY
            </text>
            <text x="547" y="68" fill={chartPalette.tooltipText} fontSize="19" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
              {effKl} kL/d
            </text>
            <text x="547" y="88" fill={chartPalette.axisText} fontSize="10" fontFamily="IBM Plex Mono, monospace">
              vs {demandKl} kL/d Demand
            </text>

            {/* Node 4: 4 Wards */}
            <rect x="775" y="22" width="136" height="80" fill="none" stroke={chartPalette.tooltipBorder} strokeWidth="1.2" />
            <text x="786" y="42" fill={chartPalette.axisText} fontSize="10" fontFamily="IBM Plex Mono, monospace">
              04 WARDS
            </text>
            <text x="786" y="68" fill={result.dailyShortageLpd > 0 ? chartPalette.critical : chartPalette.ok} fontSize="18" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
              {result.dailyShortageLpd > 0 ? `-${(result.dailyShortageLpd / 1000).toFixed(1)} kL` : 'NOMINAL'}
            </text>
            <text x="786" y="88" fill={chartPalette.axisText} fontSize="10" fontFamily="IBM Plex Mono, monospace">
              {simInput.population.toLocaleString('en-IN')} pop
            </text>

            {/* Branch: NRW Leakage Loss */}
            <rect x="535" y="108" width="215" height="38" fill="none" stroke={chartPalette.signal} strokeWidth="1.2" strokeDasharray="4 3" />
            <text x="547" y="131" fill={chartPalette.signal} fontSize="11" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
              NRW LEAKAGE: {lossKl} kL/d ({simInput.distributionLossPct.toFixed(1)}%)
            </text>
          </svg>
        </div>
      </section>

      {/* Main Split: Calibration Sliders + Forecast Chart */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 rounded-[2px] bg-surface border border-hairline p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-hairline pb-3">
            <h2 className="font-display text-base font-bold text-ink">Hydrological Controls</h2>
            <Sliders className="h-4 w-4 text-olive" aria-hidden="true" />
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
                  Per-Capita Consumption (LPCD)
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
                <span className="font-mono font-semibold text-signal tabular-nums">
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

          <div className="pt-4 border-t border-hairline space-y-2">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
              Deterministic Equations
            </h3>
            <div className="space-y-1 font-mono text-[11px] text-ink-muted leading-relaxed">
              <p>
                Demand = {result.inputs.population.toLocaleString('en-IN')} ×{' '}
                {result.inputs.consumptionPerPersonLpd} ={' '}
                <span className="text-ink font-medium">
                  {result.netDailyDemandLpd.toLocaleString('en-IN')} L/d
                </span>
              </p>
              <p>
                Effective = {result.inputs.availableSupplyLpd.toLocaleString('en-IN')} ×{' '}
                {(1 - result.inputs.distributionLossPct / 100).toFixed(3)} ={' '}
                <span className="text-ink font-medium">
                  {result.effectiveSupplyLpd.toLocaleString('en-IN')} L/d
                </span>
              </p>
              <p>
                Availability ={' '}
                <span className="text-blueprint font-semibold">{result.waterAvailabilityPct}%</span>
              </p>
            </div>
          </div>
        </div>

        <div className="xl:col-span-7 space-y-5">
          {/* Ruled 4-Cell Summary Strip */}
          <div className="rounded-[2px] border border-hairline bg-hairline grid grid-cols-2 sm:grid-cols-4 gap-px">
            <div className="bg-surface p-4">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Daily Demand</p>
              <p className="mt-1.5 font-mono text-xl font-semibold text-ink tabular-nums">
                {demandKl} kL
              </p>
              <p className="mt-1 font-mono text-[10px] text-ink-muted">
                Gross {(result.grossRequiredSupplyLpd / 1000).toFixed(1)} kL
              </p>
            </div>
            <div className="bg-surface p-4">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Daily Shortage</p>
              <p
                className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${
                  result.dailyShortageLpd > 0 ? 'text-critical' : 'text-ok'
                }`}
              >
                {result.dailyShortageLpd > 0
                  ? `${(result.dailyShortageLpd / 1000).toFixed(1)} kL`
                  : '0.0 kL'}
              </p>
              <p className="mt-1 font-mono text-[10px] text-ink-muted">
                {result.dailySurplusLpd > 0
                  ? `Surplus ${(result.dailySurplusLpd / 1000).toFixed(1)} kL`
                  : `Loss ${lossKl} kL`}
              </p>
            </div>
            <div className="bg-surface p-4">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Availability</p>
              <p className={`mt-1.5 font-mono text-xl font-semibold tabular-nums ${statusTone}`}>
                {result.waterAvailabilityPct}%
              </p>
              <p className="mt-1 font-mono text-[10px] text-ink-muted">{result.stressCategory}</p>
            </div>
            <div className="bg-surface p-4">
              <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">20-Yr Need</p>
              <p className="mt-1.5 font-mono text-xl font-semibold text-blueprint tabular-nums">
                {(result.forecasts[3].requiredGrossLpd / 1000).toFixed(1)} kL
              </p>
              <p className="mt-1 font-mono text-[10px] text-ink-muted">
                Pop {result.forecasts[3].projectedPopulation.toLocaleString('en-IN')}
              </p>
            </div>
          </div>

          <div className="rounded-[2px] bg-surface border border-hairline p-6">
            <h2 className="font-display text-base font-bold text-ink mb-1">
              Future Water Requirement Trajectory (kL/day)
            </h2>
            <p className="text-xs text-ink-muted mb-4">
              Net household demand &amp; gross extraction required vs. fixed effective supply
            </p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} />
                  <XAxis dataKey="label" stroke={chartPalette.axisText} fontSize={11} />
                  <YAxis stroke={chartPalette.axisText} fontSize={11} unit=" kL" />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: chartPalette.tooltipBg,
                      border: `1px solid ${chartPalette.tooltipBorder}`,
                      borderRadius: '2px',
                      fontSize: '12px',
                      color: chartPalette.tooltipText,
                    }}
                  />
                  <Bar
                    dataKey="netDemandKl"
                    name="Net Demand (kL/d)"
                    fill={chartPalette.blueprint}
                    radius={[2, 2, 0, 0]}
                    barSize={24}
                  />
                  <Bar
                    dataKey="grossRequiredKl"
                    name="Gross Required incl. Loss (kL/d)"
                    fill={chartPalette.olive}
                    radius={[2, 2, 0, 0]}
                    barSize={24}
                  />
                  <Line
                    type="monotone"
                    dataKey="effectiveSupplyKl"
                    name="Current Effective Supply (kL/d)"
                    stroke={chartPalette.signal}
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: chartPalette.signal }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-[2px] bg-surface border border-hairline p-5">
            <h2 className="font-display text-sm font-bold text-ink mb-3 flex items-center gap-2 uppercase tracking-wide">
              <Droplets className="h-4 w-4 text-blueprint" />
              Calculated Engineering Recommendations
            </h2>
            <ul className="space-y-2 text-xs text-ink-secondary">
              {result.recommendations.map((rec, idx) => (
                <li key={idx} className="leading-relaxed">
                  <span className="font-mono font-semibold text-signal mr-2">0{idx + 1}.</span>
                  {rec}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Graduated Vertical ESR Tank Gauge + Ward Table */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-5 rounded-[2px] bg-surface border border-hairline p-6 flex flex-col justify-between gap-5">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-hairline pb-3">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
                  OVERHEAD RESERVOIR GAUGE
                </p>
                <h2 className="font-display text-base font-bold text-ink">
                  Elevated Water Tank Storage (ESR)
                </h2>
              </div>
              <span
                className={`font-mono text-sm font-bold tabular-nums ${
                  storageStats.storageFillPct < 35
                    ? 'text-critical'
                    : storageStats.storageFillPct < 55
                      ? 'text-signal'
                      : 'text-blueprint'
                }`}
              >
                {storageStats.storageFillPct}% FULL
              </span>
            </div>

            {/* Calibrated Vertical Tank Instrument + Telemetry Specs */}
            <div className="grid grid-cols-12 gap-4 items-center">
              <div className="col-span-5 flex items-center justify-center">
                <div className="flex items-stretch gap-2 h-44">
                  <div className="flex flex-col justify-between font-mono text-[9px] text-ink-muted text-right py-0.5">
                    <span>100%</span>
                    <span>75%</span>
                    <span className="text-signal">50%</span>
                    <span>25%</span>
                    <span>0%</span>
                  </div>
                  <div className="relative w-20 border border-hairline-strong bg-surface-alt overflow-hidden flex flex-col justify-end">
                    {/* 50% Alert Datum Line */}
                    <div
                      aria-hidden="true"
                      className="absolute inset-x-0 bottom-1/2 border-t border-dashed border-signal-fill z-10"
                    />
                    <div
                      className={`w-full transition-all duration-300 ${
                        storageStats.storageFillPct < 35
                          ? 'bg-critical/80'
                          : storageStats.storageFillPct < 55
                            ? 'bg-signal-fill/80'
                            : 'bg-blueprint-fill/85'
                      }`}
                      style={{ height: `${Math.min(100, storageStats.storageFillPct)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="col-span-7 space-y-2.5 text-xs">
                <div className="border border-hairline bg-surface-alt p-2.5">
                  <p className="font-mono text-[10px] uppercase text-ink-muted">Current Volume</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-ink tabular-nums">
                    {(storageStats.currentStorageLiters / 1000).toFixed(1)} kL
                  </p>
                </div>
                <div className="border border-hairline bg-surface-alt p-2.5">
                  <p className="font-mono text-[10px] uppercase text-ink-muted">Tank Capacity</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-blueprint tabular-nums">
                    {(storageStats.capacityLiters / 1000).toFixed(0)} kL
                  </p>
                </div>
                <div className="border border-hairline bg-surface-alt p-2.5">
                  <p className="font-mono text-[10px] uppercase text-ink-muted">Reserve Autonomy</p>
                  <p className="mt-0.5 font-mono text-base font-semibold text-ok tabular-nums">
                    {storageStats.reserveHours} hrs
                  </p>
                </div>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <label htmlFor="sim-tank-level" className="text-ink-secondary font-medium">
                  Simulate Current ESR Volume (L)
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
              <p className="mt-1.5 font-mono text-[11px] text-ink-muted">
                Avg delivery: <span className="text-ink">{storageStats.litersPerHouseholdDay} L/HH/d</span> ·{' '}
                {storageStats.isLowStorage ? 'Low Reserve Alert (<50%)' : 'Healthy Margin'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveStorage}
            disabled={savingStorage}
            className="w-full inline-flex items-center justify-center gap-2 rounded-[2px] bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest px-4 py-2 text-xs font-mono font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity"
          >
            <Save className="h-3.5 w-3.5" />
            {savingStorage ? 'Syncing Tank Telemetry...' : 'Save Tank Level to SQLite'}
          </button>
        </div>

        <div className="xl:col-span-7 rounded-[2px] bg-surface border border-hairline p-6 overflow-x-auto">
          <div className="flex items-center justify-between border-b border-hairline pb-3 mb-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
                DISTRIBUTION LEDGER
              </p>
              <h2 className="font-display text-base font-bold text-ink">
                Household Water Availability by Ward
              </h2>
            </div>
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              {wardBreakdown.length} wards tracked
            </span>
          </div>

          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-hairline font-mono text-[11px] uppercase text-ink-muted">
                <th className="py-2.5 pr-3 font-medium">Ward / Cluster</th>
                <th className="py-2.5 px-2.5 font-medium text-right">Homes</th>
                <th className="py-2.5 px-2.5 font-medium text-right">Piped %</th>
                <th className="py-2.5 px-2.5 font-medium text-right">L/HH/d</th>
                <th className="py-2.5 px-2.5 font-medium text-right">Deficit</th>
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
                  <tr key={w.wardName} className="hover:bg-surface-alt">
                    <td className="py-3 pr-3">
                      <p className="font-semibold text-ink">{w.wardName}</p>
                      <p className="font-mono text-[10px] text-ink-muted">
                        {w.pipedWaterConnected.toLocaleString('en-IN')} piped · {metPct}% met
                      </p>
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-ink-secondary">
                      {w.householdCount.toLocaleString('en-IN')}
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-blueprint">
                      {w.pipedCoveragePct}%
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-ink">
                      {w.litersPerHouseholdDay} L
                    </td>
                    <td className="py-3 px-2.5 text-right font-mono tabular-nums text-critical">
                      {deficitLpd > 0 ? `${(deficitLpd / 1000).toFixed(1)} kL` : '0.0 kL'}
                    </td>
                    <td className="py-3 pl-2.5 text-right font-mono font-semibold">
                      <span
                        className={
                          w.shortageRisk === 'Deficit'
                            ? 'text-critical'
                            : w.shortageRisk === 'Watch'
                              ? 'text-signal'
                              : 'text-ok'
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
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <form
          onSubmit={handleSave}
          className="xl:col-span-4 rounded-[2px] bg-surface border border-hairline p-6 space-y-4"
        >
          <h2 className="font-display text-base font-bold text-ink border-b border-hairline pb-3">
            Save Simulation Scenario
          </h2>
          <div>
            <label htmlFor="scen-name" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
              Scenario Name
            </label>
            <input
              id="scen-name"
              type="text"
              required
              placeholder="e.g., Phase 2 Leakage + Check Dam"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-sm text-ink placeholder-ink-muted focus:border-signal-fill focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="scen-capex" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
              Estimated CAPEX (INR)
            </label>
            <input
              id="scen-capex"
              type="number"
              min={0}
              step={50000}
              value={scenarioCapex}
              onChange={(e) => setScenarioCapex(e.target.value)}
              className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-sm font-mono text-ink focus:border-signal-fill focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="scen-desc" className="block font-mono text-[11px] uppercase text-ink-muted mb-1">
              Intervention Notes
            </label>
            <textarea
              id="scen-desc"
              rows={2}
              placeholder="Describe supply additions or loss reduction works..."
              value={scenarioDesc}
              onChange={(e) => setScenarioDesc(e.target.value)}
              className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-sm text-ink placeholder-ink-muted focus:border-signal-fill focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="w-full inline-flex items-center justify-center gap-2 rounded-[2px] bg-signal-fill px-4 py-2 text-xs font-mono font-semibold text-forest hover:opacity-90 disabled:opacity-60 transition-opacity"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Save Scenario to SQLite'}
          </button>
        </form>

        <div className="xl:col-span-8 rounded-[2px] bg-surface border border-hairline p-6 overflow-x-auto">
          <div className="flex items-center justify-between border-b border-hairline pb-3 mb-4">
            <h2 className="font-display text-base font-bold text-ink">
              Saved Water Scenarios
            </h2>
            <span className="text-xs text-ink-muted font-mono tabular-nums">
              {snapshot.scenarios.length} stored
            </span>
          </div>
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-hairline font-mono text-[11px] uppercase text-ink-muted">
                <th className="py-2.5 pr-4 font-medium">Scenario</th>
                <th className="py-2.5 px-3 font-medium text-right">Supply</th>
                <th className="py-2.5 px-3 font-medium text-right">Loss</th>
                <th className="py-2.5 px-3 font-medium text-right">Shortage</th>
                <th className="py-2.5 px-3 font-medium text-right">Avail.</th>
                <th className="py-2.5 px-3 font-medium text-right">Est. CAPEX</th>
                <th className="py-2.5 pl-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {snapshot.scenarios.map((s) => (
                <tr key={s.id} className="hover:bg-surface-alt">
                  <td className="py-3 pr-4">
                    <p className="font-semibold text-ink">{s.name}</p>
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
                        className="font-mono text-xs font-medium text-signal hover:underline"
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
