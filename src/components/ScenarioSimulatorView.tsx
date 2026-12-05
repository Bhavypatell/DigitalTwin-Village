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
      {/* Editorial Masthead */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
            Scenario Laboratory · Comparative Stress Testing
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
            Simulations
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
            Model population growth, water supply expansion, solar capacity, and development
            budgets against your current village baseline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setInputs(defaultInputs);
              setSavedOk(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-surface border border-hairline hover:bg-stone hover:border-hairline-strong px-3.5 py-2 text-xs font-medium text-ink transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5 text-ink-muted" /> Reset Preset
          </button>
          <button
            type="button"
            onClick={handleAnalyzeWithAI}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-burgundy hover:bg-burgundy-hover text-surface px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Bot className="h-3.5 w-3.5" /> Analyze with AI Assistant
          </button>
        </div>
      </section>

      {/* Main Split: 6 Interactive Inputs + Live Outputs & Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-[2px] bg-surface border border-hairline p-6 space-y-5">
          <div className="flex items-end justify-between border-b border-hairline pb-3.5">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                Control Variables
              </p>
              <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-burgundy" />
                Scenario Parameters
              </h2>
            </div>
            <span className="font-mono text-[10px] uppercase text-ink-muted">6 Factors</span>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <div className="flex justify-between gap-2 mb-1.5">
                <label htmlFor="sim-pop-growth" className="text-ink-secondary font-medium">
                  Population Growth (%)
                </label>
                <span className="font-mono font-semibold text-burgundy tabular-nums">
                  +{inputs.populationGrowthPct}% ({result.projected.population.toLocaleString()})
                </span>
              </div>
              <input
                id="sim-pop-growth"
                type="range"
                data-testid="whatif-pop-slider"
                min={0}
                max={50}
                step={1}
                value={inputs.populationGrowthPct}
                onChange={(e) => handlePopulationGrowthChange(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between gap-2 mb-1.5">
                <label htmlFor="sim-households" className="text-ink-secondary font-medium">
                  Number of Households
                </label>
                <span className="font-mono font-semibold text-ink tabular-nums">
                  {inputs.householdCount.toLocaleString()}
                </span>
              </div>
              <input
                id="sim-households"
                type="range"
                min={900}
                max={2000}
                step={10}
                value={inputs.householdCount}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, householdCount: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between gap-2 mb-1.5">
                <label htmlFor="sim-water-cap" className="text-ink-secondary font-medium">
                  Water Supply Capacity (L/day)
                </label>
                <span className="font-mono font-semibold text-blueprint tabular-nums">
                  {inputs.waterSupplyCapacityLpd.toLocaleString()} L/d
                </span>
              </div>
              <input
                id="sim-water-cap"
                type="range"
                min={250000}
                max={800000}
                step={10000}
                value={inputs.waterSupplyCapacityLpd}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, waterSupplyCapacityLpd: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between gap-2 mb-1.5">
                <label htmlFor="sim-grid-elec" className="text-ink-secondary font-medium">
                  Grid Electricity Supply (kWh/day)
                </label>
                <span className="font-mono font-semibold text-blueprint tabular-nums">
                  {inputs.electricityGenerationKwh.toLocaleString()} kWh/d
                </span>
              </div>
              <input
                id="sim-grid-elec"
                type="range"
                min={800}
                max={4500}
                step={50}
                value={inputs.electricityGenerationKwh}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, electricityGenerationKwh: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between gap-2 mb-1.5">
                <label htmlFor="sim-solar" className="text-ink-secondary font-medium">
                  Solar Installations (kW)
                </label>
                <span className="font-mono font-semibold text-arch-green tabular-nums">
                  {inputs.solarPanelCapacityKw} kW (~
                  {result.projected.solarGenerationKwh.toLocaleString()} kWh/d)
                </span>
              </div>
              <input
                id="sim-solar"
                type="range"
                min={100}
                max={900}
                step={10}
                value={inputs.solarPanelCapacityKw}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, solarPanelCapacityKw: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between gap-2 mb-1.5">
                <label htmlFor="sim-budget" className="text-ink-secondary font-medium">
                  Development Budget (INR)
                </label>
                <span className="font-mono font-semibold text-ink tabular-nums">
                  {formatINR(inputs.developmentBudgetInr)}
                </span>
              </div>
              <input
                id="sim-budget"
                type="range"
                min={2000000}
                max={35000000}
                step={500000}
                value={inputs.developmentBudgetInr}
                onChange={(e) =>
                  setInputs((p) => ({ ...p, developmentBudgetInr: Number(e.target.value) }))
                }
                className="w-full"
              />
            </div>
          </div>

          <div className="border-t border-hairline pt-4 space-y-2.5">
            <label
              htmlFor="scenario-name-input"
              className="block font-mono text-[10px] uppercase tracking-[0.12em] text-ink-muted"
            >
              Archive Scenario to SQLite
            </label>
            <input
              id="scenario-name-input"
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Scenario label..."
              className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-sm text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveToDb}
                className="inline-flex items-center gap-1.5 rounded-[2px] bg-ink hover:bg-ink-secondary text-surface px-4 py-2 text-xs font-medium disabled:opacity-50 transition-colors"
              >
                <Save className="h-3.5 w-3.5" />{' '}
                {saving ? 'Saving...' : 'Save Scenario'}
              </button>
              {savedOk && (
                <span className="font-mono text-[11px] font-medium text-arch-green inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Saved
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Right: Hairline Output Ledger + Comparison Chart */}
        <div className="lg:col-span-7 space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-hairline border border-hairline rounded-[2px]">
            <div className="bg-surface p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                Projected Water Demand
              </p>
              <p className="mt-2 font-display text-3xl font-semibold text-ink tabular-nums">
                {result.projected.waterDemandLpd.toLocaleString()}{' '}
                <span className="font-mono text-xs font-normal text-ink-muted">L/day</span>
              </p>
              <p
                className={`mt-1.5 font-mono text-[11px] font-medium tabular-nums ${
                  result.projected.waterShortageLpd > 0 ? 'text-critical' : 'text-arch-green'
                }`}
              >
                {result.projected.waterShortageLpd > 0
                  ? `SHORTAGE -${result.projected.waterShortageLpd.toLocaleString()} L/d (${result.projected.waterAvailabilityPct}%)`
                  : `COVERED (${result.projected.waterAvailabilityPct}% availability)`}
              </p>
            </div>

            <div className="bg-surface p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                Projected Electricity Demand
              </p>
              <p className="mt-2 font-display text-3xl font-semibold text-ink tabular-nums">
                {result.projected.electricityDemandKwh.toLocaleString()}{' '}
                <span className="font-mono text-xs font-normal text-ink-muted">kWh/day</span>
              </p>
              <p
                className={`mt-1.5 font-mono text-[11px] font-medium tabular-nums ${
                  result.projected.electricityShortageKwh > 0 ? 'text-critical' : 'text-arch-green'
                }`}
              >
                {result.projected.electricityShortageKwh > 0
                  ? `SHORTAGE -${result.projected.electricityShortageKwh.toLocaleString()} kWh/d`
                  : `COVERED (${result.projected.renewableSharePct}% solar share)`}
              </p>
            </div>

            <div className="bg-surface p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                Estimated Development Cost
              </p>
              <p className="mt-2 font-display text-3xl font-semibold text-ink tabular-nums">
                {formatINR(result.financials.estimatedExpensesInr)}
              </p>
              <p className="mt-1.5 text-xs text-ink-muted">
                Capital outlay required for infrastructure expansion
              </p>
            </div>

            <div className="bg-surface p-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                Budget Balance
              </p>
              <p
                className={`mt-2 font-display text-3xl font-semibold tabular-nums ${
                  result.financials.isOverBudget ? 'text-critical' : 'text-arch-green'
                }`}
              >
                {result.financials.isOverBudget
                  ? `-${formatINR(Math.abs(result.financials.remainingBudgetInr))}`
                  : `+${formatINR(result.financials.remainingBudgetInr)}`}
              </p>
              <p className="mt-1.5 text-xs text-ink-muted">
                {result.financials.isOverBudget
                  ? 'Over budget — phase capital works'
                  : 'Within allocated development budget'}
              </p>
            </div>
          </div>

          <section className="rounded-[2px] bg-surface border border-hairline p-6">
            <div className="border-b border-hairline pb-3.5 mb-5">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                Fig. 01 — Baseline Comparison
              </p>
              <h2 className="font-display text-lg font-semibold text-ink">
                Current Baseline vs. Projected Scenario
              </h2>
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
                  <CartesianGrid strokeDasharray="2 3" stroke={chartPalette.grid} vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    stroke={chartPalette.axisText}
                    tick={{ fill: chartPalette.axisText, fontSize: 11 }}
                    tickLine={false}
                    interval={0}
                  />
                  <YAxis
                    stroke={chartPalette.axisText}
                    tick={{ fill: chartPalette.axisText, fontSize: 11 }}
                    tickLine={false}
                    style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: chartPalette.tooltipBg,
                      borderColor: chartPalette.tooltipBorder,
                      color: chartPalette.tooltipText,
                      borderRadius: '2px',
                      fontSize: '12px',
                      boxShadow: 'none',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', color: chartPalette.axisText }} />
                  <Bar
                    dataKey="current"
                    name="Current Village"
                    fill={chartPalette.blueprint}
                    radius={[1, 1, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="scenario"
                    name="Projected Scenario"
                    fill={chartPalette.archGreen}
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
        <section className="lg:col-span-7 rounded-[2px] bg-surface border border-hairline p-6">
          <div className="border-b border-hairline pb-3.5 mb-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
              Capacity Expansion Schedule
            </p>
            <h2 className="font-display text-lg font-semibold text-ink">
              Estimated Infrastructure Additions Needed
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-px bg-hairline border border-hairline text-xs">
            {[
              { label: 'New 100kL Water Tanks', val: result.infrastructureRequirements.extraWaterTanks },
              { label: 'New 250kVA Transformers', val: result.infrastructureRequirements.extraTransformers },
              { label: 'New School Classrooms', val: result.infrastructureRequirements.extraClassrooms },
              { label: 'New PHC Hospital Beds', val: result.infrastructureRequirements.extraHealthBeds },
              { label: 'New Composting Units', val: result.infrastructureRequirements.extraCompostUnits },
              { label: 'Added Solar Capacity', val: `${result.infrastructureRequirements.extraSolarKw} kW` },
            ].map((item) => (
              <div key={item.label} className="bg-surface p-4">
                <p className="text-ink-secondary">{item.label}</p>
                <p className="mt-1.5 font-display text-2xl font-semibold text-ink tabular-nums">
                  +{item.val}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-[2px] bg-surface border border-hairline p-6 space-y-4">
          <div className="border-b border-hairline pb-3.5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
              Engineering Evaluation
            </p>
            <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
              {result.financials.isOverBudget && (
                <AlertTriangle className="h-4 w-4 text-critical" />
              )}
              Scenario Assessment
            </h2>
          </div>

          <div className="space-y-2.5 text-sm text-ink-secondary">
            {result.summaryNotes.map((note, idx) => (
              <p key={idx} className="leading-relaxed flex gap-2.5">
                <span className="font-mono text-xs font-semibold text-burgundy shrink-0 mt-0.5 tabular-nums">
                  0{idx + 1}.
                </span>
                <span>{note}</span>
              </p>
            ))}
          </div>

          {result.financials.breakdown.length > 0 && (
            <div className="border-t border-hairline pt-3.5 space-y-1 text-xs">
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] font-semibold text-ink mb-2">
                Estimated Cost Breakdown
              </p>
              {result.financials.breakdown.map((b) => (
                <div
                  key={b.label}
                  className="flex justify-between py-1.5 border-b border-hairline last:border-b-0"
                >
                  <span className="text-ink-secondary">{b.label}</span>
                  <span className="font-mono font-medium text-ink tabular-nums">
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
