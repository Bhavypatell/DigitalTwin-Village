import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  RotateCcw,
  Save,
  SlidersHorizontal,
} from 'lucide-react';
import { formatINR, runWhatIfScenario } from '../lib/simulation';
import { useTheme } from '../lib/theme';
import type { VillageSnapshot, WaterSimulationInput, WhatIfScenarioInput } from '../lib/types';

interface ScenarioSimulatorViewProps {
  snapshot: VillageSnapshot;
  onSaveScenario: (payload: {
    name: string;
    description: string;
    estimatedCapexInr: number;
    input: WaterSimulationInput;
  }) => Promise<void>;
  onSendToAI: (prompt: string) => void;
}

export function ScenarioSimulatorView({
  snapshot,
  onSaveScenario,
  onSendToAI,
}: ScenarioSimulatorViewProps) {
  const { village } = snapshot;
  const { chartPalette } = useTheme();
  const baseSolarKw = Math.round(village.solarGenerationKwh / 4.6);

  const defaultInputs: WhatIfScenarioInput = {
    populationGrowthPct: 15,
    waterSupplyCapacityLpd: village.dailyWaterSupplyLiters + 55000,
    electricityGenerationKwh: village.gridSupplyKwh || 1840,
    householdCount: Math.round(village.totalHouseholds * 1.15),
    solarPanelCapacityKw: baseSolarKw + 120,
    developmentBudgetInr: village.allocatedBudgetInr || 11000000,
  };

  const [inputs, setInputs] = useState<WhatIfScenarioInput>(defaultInputs);
  const [scenarioName, setScenarioName] = useState('2035 Smart Growth (+15% Pop)');
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);

  const result = useMemo(
    () => runWhatIfScenario(snapshot, inputs),
    [snapshot, inputs],
  );

  const handlePopulationGrowthChange = (pct: number) => {
    setInputs((prev) => ({
      ...prev,
      populationGrowthPct: pct,
      householdCount: Math.round(village.totalHouseholds * (1 + pct / 100)),
    }));
    setSavedOk(false);
  };

  const handleSaveToDb = async () => {
    setSaving(true);
    setSavedOk(false);
    try {
      await onSaveScenario({
        name: scenarioName.trim() || `What-If (+${inputs.populationGrowthPct}% Pop)`,
        description: `What-If Simulator: +${inputs.populationGrowthPct}% pop, ${inputs.waterSupplyCapacityLpd.toLocaleString()} L/d water, ${inputs.solarPanelCapacityKw} kW solar, budget ${formatINR(inputs.developmentBudgetInr)}.`,
        estimatedCapexInr: result.financials.estimatedExpensesInr,
        input: {
          population: result.projected.population,
          consumptionPerPersonLpd: village.perCapitaWaterLiters,
          availableSupplyLpd: inputs.waterSupplyCapacityLpd,
          distributionLossPct: village.distributionLossPct,
          annualGrowthRatePct: village.annualGrowthRatePct,
        },
      });
      setSavedOk(true);
    } finally {
      setSaving(false);
    }
  };

  const handleAnalyzeWithAI = () => {
    const prompt = `Analyze our What-If Scenario: population increases by ${inputs.populationGrowthPct}% (${result.projected.population.toLocaleString()} residents, ${inputs.householdCount.toLocaleString()} households), water supply capacity ${inputs.waterSupplyCapacityLpd.toLocaleString()} L/day, solar ${inputs.solarPanelCapacityKw} kW, development budget ${formatINR(inputs.developmentBudgetInr)}. What shortages and infrastructure priorities should we address first?`;
    onSendToAI(prompt);
  };

  return (
    <div className="space-y-6">
      {/* Header Band */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-olive">
            MODULE 10 // POLICY &amp; INFRASTRUCTURE STRESS-TESTING ENGINE
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
            What-If Scenario Simulator
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-ink-secondary">
            Stress-test demographic expansion, hydraulic supply capacity, solar microgrid scaling,
            and fiscal headroom against live SQLite baseline telemetry.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setInputs(defaultInputs);
              setSavedOk(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-surface border border-hairline hover:border-hairline-strong px-3 py-2 text-xs font-medium text-ink transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5 text-olive" /> Reset Preset
          </button>
          <button
            type="button"
            onClick={handleAnalyzeWithAI}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest hover:opacity-90 px-3.5 py-2 text-xs font-semibold transition-opacity"
          >
            <Bot className="h-3.5 w-3.5" /> Analyze Scenario with AI
          </button>
        </div>
      </section>

      {/* Main Split: 6 Interactive Inputs + Live Outputs & Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: 6 What-If Control Sliders */}
        <section className="lg:col-span-5 rounded-[2px] bg-surface border border-hairline p-5 space-y-5">
          <div className="flex items-center justify-between border-b border-hairline pb-3">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-signal" />
              <h2 className="font-display text-base font-semibold text-ink">
                Scenario Parameters
              </h2>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
              6 CONTROLS
            </span>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <div className="flex justify-between gap-2 mb-1.5">
                <span className="text-ink-secondary font-medium">Population Growth Shock (%)</span>
                <span className="font-mono text-signal font-semibold tabular-nums">
                  +{inputs.populationGrowthPct}% ({result.projected.population.toLocaleString()} pop)
                </span>
              </div>
              <input
                type="range"
                data-testid="whatif-pop-slider"
                min={0}
                max={50}
                step={1}
                value={inputs.populationGrowthPct}
                onChange={(e) => handlePopulationGrowthChange(Number(e.target.value))}
                className="w-full accent-[#D87943]"
              />
            </div>

            <div>
              <div className="flex justify-between gap-2 mb-1.5">
                <span className="text-ink-secondary font-medium">Number of Households</span>
                <span className="font-mono text-ink font-semibold tabular-nums">
                  {inputs.householdCount.toLocaleString()}
                </span>
              </div>
              <input
                type="range"
                min={900}
                max={2000}
                step={10}
                value={inputs.householdCount}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, householdCount: Number(e.target.value) }))
                }
                className="w-full accent-[#687354]"
              />
            </div>

            <div>
              <div className="flex justify-between gap-2 mb-1.5">
                <span className="text-ink-secondary font-medium">Water Supply Capacity (L/day)</span>
                <span className="font-mono text-blueprint font-semibold tabular-nums">
                  {inputs.waterSupplyCapacityLpd.toLocaleString()} L/d
                </span>
              </div>
              <input
                type="range"
                min={250000}
                max={800000}
                step={10000}
                value={inputs.waterSupplyCapacityLpd}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, waterSupplyCapacityLpd: Number(e.target.value) }))
                }
                className="w-full accent-[#647F91]"
              />
            </div>

            <div>
              <div className="flex justify-between gap-2 mb-1.5">
                <span className="text-ink-secondary font-medium">Grid Electricity Supply (kWh/day)</span>
                <span className="font-mono text-signal font-semibold tabular-nums">
                  {inputs.electricityGenerationKwh.toLocaleString()} kWh/d
                </span>
              </div>
              <input
                type="range"
                min={800}
                max={4500}
                step={50}
                value={inputs.electricityGenerationKwh}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, electricityGenerationKwh: Number(e.target.value) }))
                }
                className="w-full accent-[#D87943]"
              />
            </div>

            <div>
              <div className="flex justify-between gap-2 mb-1.5">
                <span className="text-ink-secondary font-medium">Solar Panel Installations (kW)</span>
                <span className="font-mono text-ok font-semibold tabular-nums">
                  {inputs.solarPanelCapacityKw} kW (~
                  {result.projected.solarGenerationKwh.toLocaleString()} kWh/d)
                </span>
              </div>
              <input
                type="range"
                min={100}
                max={900}
                step={10}
                value={inputs.solarPanelCapacityKw}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, solarPanelCapacityKw: Number(e.target.value) }))
                }
                className="w-full accent-[#687354]"
              />
            </div>

            <div>
              <div className="flex justify-between gap-2 mb-1.5">
                <span className="text-ink-secondary font-medium">Development Budget (INR)</span>
                <span className="font-mono text-ink font-semibold tabular-nums">
                  {formatINR(inputs.developmentBudgetInr)}
                </span>
              </div>
              <input
                type="range"
                min={2000000}
                max={35000000}
                step={500000}
                value={inputs.developmentBudgetInr}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, developmentBudgetInr: Number(e.target.value) }))
                }
                className="w-full accent-[#687354]"
              />
            </div>
          </div>

          {/* Save Scenario to SQLite */}
          <div className="border-t border-hairline pt-4 space-y-2.5">
            <label
              htmlFor="scenario-name-input"
              className="block font-mono text-[10px] uppercase tracking-[0.12em] text-olive"
            >
              ARCHIVE SCENARIO RECORD
            </label>
            <input
              id="scenario-name-input"
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Scenario label..."
              className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-xs text-ink placeholder:text-ink-muted focus:border-signal focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveToDb}
                className="inline-flex items-center gap-1.5 rounded-[2px] bg-surface-alt hover:bg-surface-hover border border-hairline-strong px-3.5 py-2 text-xs font-medium text-ink disabled:opacity-50 transition-colors"
              >
                <Save className="h-3.5 w-3.5 text-signal" />{' '}
                {saving ? 'Saving...' : 'Save Scenario to SQLite'}
              </button>
              {savedOk && (
                <span className="font-mono text-[11px] text-ok inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> SAVED
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Right: Auto-Calculated Outputs + Current vs Future Comparison Chart */}
        <div className="lg:col-span-7 space-y-6">
          {/* Ruled 2x2 Output Engineering Ledger */}
          <div className="border border-hairline bg-hairline grid grid-cols-1 sm:grid-cols-2 gap-px rounded-[2px] overflow-hidden">
            <div className="bg-surface p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
                FUTURE WATER DEMAND &amp; BALANCE
              </p>
              <p className="mt-1.5 font-display text-2xl font-semibold text-ink tabular-nums">
                {result.projected.waterDemandLpd.toLocaleString()}{' '}
                <span className="text-xs font-mono font-normal text-ink-muted">L/day</span>
              </p>
              <p
                className={`mt-1.5 font-mono text-[11px] font-medium ${
                  result.projected.waterShortageLpd > 0 ? 'text-critical' : 'text-ok'
                }`}
              >
                {result.projected.waterShortageLpd > 0
                  ? `SHORTAGE -${result.projected.waterShortageLpd.toLocaleString()} L/d (${result.projected.waterAvailabilityPct}%)`
                  : `COVERED (${result.projected.waterAvailabilityPct}% availability)`}
              </p>
            </div>

            <div className="bg-surface p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
                FUTURE ELECTRICITY DEMAND &amp; BALANCE
              </p>
              <p className="mt-1.5 font-display text-2xl font-semibold text-ink tabular-nums">
                {result.projected.electricityDemandKwh.toLocaleString()}{' '}
                <span className="text-xs font-mono font-normal text-ink-muted">kWh/day</span>
              </p>
              <p
                className={`mt-1.5 font-mono text-[11px] font-medium ${
                  result.projected.electricityShortageKwh > 0 ? 'text-critical' : 'text-ok'
                }`}
              >
                {result.projected.electricityShortageKwh > 0
                  ? `SHORTAGE -${result.projected.electricityShortageKwh.toLocaleString()} kWh/d`
                  : `COVERED (${result.projected.renewableSharePct}% solar share)`}
              </p>
            </div>

            <div className="bg-surface p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
                ESTIMATED DEVELOPMENT EXPENSES
              </p>
              <p className="mt-1.5 font-display text-2xl font-semibold text-ink tabular-nums">
                {formatINR(result.financials.estimatedExpensesInr)}
              </p>
              <p className="mt-1.5 text-xs text-ink-muted">
                Illustrative CAPEX for required infrastructure expansion
              </p>
            </div>

            <div className="bg-surface p-4">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
                REMAINING BUDGET / OVERRUN
              </p>
              <p
                className={`mt-1.5 font-display text-2xl font-semibold tabular-nums ${
                  result.financials.isOverBudget ? 'text-critical' : 'text-ok'
                }`}
              >
                {result.financials.isOverBudget
                  ? `-${formatINR(Math.abs(result.financials.remainingBudgetInr))}`
                  : `+${formatINR(result.financials.remainingBudgetInr)}`}
              </p>
              <p className="mt-1.5 text-xs text-ink-muted">
                {result.financials.isOverBudget
                  ? 'Budget Overrun — Phase Capex'
                  : 'Within Allocated Budget'}
              </p>
            </div>
          </div>

          {/* Current Village vs Future Scenario Chart */}
          <section className="rounded-[2px] bg-surface border border-hairline p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline pb-3 mb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-ink">
                  Current Village vs. Future Scenario Comparison
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  Side-by-side baseline telemetry against projected What-If demands &amp; capacities.
                </p>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
                NORMALIZED METRICS
              </span>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={result.comparisonSeries.map((pt) => ({
                    ...pt,
                    shortLabel: pt.metric
                      .replace('Water Demand (kL/d)', 'Water Demand')
                      .replace('Water Supply (kL/d)', 'Water Supply')
                      .replace('Elec Demand (100 kWh)', 'Elec Demand')
                      .replace('Elec Supply (100 kWh)', 'Elec Supply')
                      .replace('Solar Output (100 kWh)', 'Solar Output'),
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} />
                  <XAxis
                    dataKey="shortLabel"
                    stroke={chartPalette.axisText}
                    tick={{ fill: chartPalette.axisText, fontSize: 11 }}
                    interval={0}
                  />
                  <YAxis
                    stroke={chartPalette.axisText}
                    tick={{ fill: chartPalette.axisText, fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: chartPalette.tooltipBg,
                      borderColor: chartPalette.tooltipBorder,
                      color: chartPalette.tooltipText,
                      borderRadius: '2px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px', color: chartPalette.axisText }} />
                  <Bar
                    dataKey="current"
                    name="Current Village"
                    fill={chartPalette.blueprint}
                    radius={[1, 1, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="scenario"
                    name="Future Scenario"
                    fill={chartPalette.signal}
                    radius={[1, 1, 0, 0]}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </div>

      {/* Infrastructure Requirements & Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-[2px] bg-surface border border-hairline p-5">
          <div className="flex items-baseline justify-between border-b border-hairline pb-3 mb-4">
            <h2 className="font-display text-base font-semibold text-ink">
              Auto-Calculated Infrastructure Expansion Requirements
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
              CAPACITY DELTA
            </span>
          </div>
          <div className="border border-hairline bg-hairline grid grid-cols-2 sm:grid-cols-3 gap-px rounded-[2px] overflow-hidden text-xs">
            {[
              { label: 'New 100kL Water Tanks', val: result.infrastructureRequirements.extraWaterTanks },
              { label: 'New 250kVA Transformers', val: result.infrastructureRequirements.extraTransformers },
              { label: 'New School Classrooms', val: result.infrastructureRequirements.extraClassrooms },
              { label: 'New PHC Hospital Beds', val: result.infrastructureRequirements.extraHealthBeds },
              { label: 'New Composting Units', val: result.infrastructureRequirements.extraCompostUnits },
              { label: 'Added Solar PV Capacity', val: `${result.infrastructureRequirements.extraSolarKw} kW` },
            ].map((item) => (
              <div key={item.label} className="bg-surface-alt p-3.5">
                <p className="text-ink-secondary">{item.label}</p>
                <p className="mt-1.5 font-mono text-lg font-semibold text-signal tabular-nums">
                  +{item.val}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-[2px] bg-surface border border-hairline p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-hairline pb-3">
            <h2 className="font-display text-base font-semibold text-ink flex items-center gap-2">
              {result.financials.isOverBudget && (
                <AlertTriangle className="h-4 w-4 text-critical" />
              )}
              Scenario Assessment Notes
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
              DIAGNOSTICS
            </span>
          </div>

          <div className="space-y-2 text-xs text-ink-secondary">
            {result.summaryNotes.map((note, idx) => (
              <p key={idx} className="leading-relaxed flex gap-2">
                <span className="font-mono text-olive shrink-0">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <span>{note}</span>
              </p>
            ))}
          </div>

          {result.financials.breakdown.length > 0 && (
            <div className="border-t border-hairline pt-3 space-y-1.5 text-xs">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
                ESTIMATED CAPEX BREAKDOWN
              </p>
              {result.financials.breakdown.map((b) => (
                <div
                  key={b.label}
                  className="flex justify-between py-1 border-b border-hairline last:border-b-0"
                >
                  <span className="text-ink-secondary">{b.label}</span>
                  <span className="font-mono text-ink tabular-nums">
                    {formatINR(b.costInr)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
