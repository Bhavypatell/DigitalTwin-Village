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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-teal-300/90">
            Interactive Policy &amp; Infrastructure Stress-Testing Engine
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-white">
            What-If Scenario Simulator
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setInputs(defaultInputs);
              setSavedOk(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A2E] border border-slate-700 hover:border-slate-500 px-3 py-2 text-xs font-medium text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Preset
          </button>
          <button
            type="button"
            onClick={handleAnalyzeWithAI}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 hover:bg-teal-400 px-3.5 py-2 text-xs font-semibold text-slate-950"
          >
            <Bot className="h-3.5 w-3.5" /> Analyze Scenario with AI
          </button>
        </div>
      </div>

      {/* Main Split: 6 Interactive Inputs + Live Outputs & Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: 6 What-If Control Sliders */}
        <section className="lg:col-span-5 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-teal-400" />
            <h2 className="font-display text-base font-semibold text-white">
              Scenario Parameters
            </h2>
          </div>

          <div className="space-y-4 text-xs">
            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300">Population Growth Shock (%)</span>
                <span className="font-mono text-teal-300">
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
                className="w-full accent-teal-400"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300">Number of Households</span>
                <span className="font-mono text-slate-200">{inputs.householdCount.toLocaleString()}</span>
              </div>
              <input
                type="range"
                min={900}
                max={2000}
                step={10}
                value={inputs.householdCount}
                onChange={(e) => setInputs((p) => ({ ...p, householdCount: Number(e.target.value) }))}
                className="w-full accent-teal-400"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300">Water Supply Capacity (L/day)</span>
                <span className="font-mono text-sky-300">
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
                className="w-full accent-sky-400"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300">Grid Electricity Supply (kWh/day)</span>
                <span className="font-mono text-amber-300">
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
                className="w-full accent-amber-400"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300">Solar Panel Installations (kW)</span>
                <span className="font-mono text-emerald-300">
                  {inputs.solarPanelCapacityKw} kW (~{result.projected.solarGenerationKwh.toLocaleString()} kWh/d)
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
                className="w-full accent-emerald-400"
              />
            </div>

            <div>
              <div className="flex justify-between mb-1">
                <span className="text-slate-300">Development Budget (INR)</span>
                <span className="font-mono text-white">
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
                className="w-full accent-teal-400"
              />
            </div>
          </div>

          {/* Save Scenario to SQLite */}
          <div className="border-t border-slate-800 pt-4 space-y-2.5">
            <input
              type="text"
              value={scenarioName}
              onChange={(e) => setScenarioName(e.target.value)}
              placeholder="Scenario label..."
              className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-xs text-slate-100 focus:border-teal-400 focus:outline-none"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleSaveToDb}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5 text-teal-400" /> {saving ? 'Saving...' : 'Save Scenario to SQLite'}
              </button>
              {savedOk && (
                <span className="text-xs text-emerald-300 inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Saved
                </span>
              )}
            </div>
          </div>
        </section>

        {/* Right: Auto-Calculated Outputs + Current vs Future Comparison Chart */}
        <div className="lg:col-span-7 space-y-6">
          {/* Output KPI Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
              <p className="text-xs text-slate-400">Future Water Demand &amp; Balance</p>
              <p className="mt-1 font-display text-xl font-semibold text-white tabular-nums">
                {result.projected.waterDemandLpd.toLocaleString()} L/day
              </p>
              <p
                className={`mt-1 text-xs font-medium ${
                  result.projected.waterShortageLpd > 0 ? 'text-rose-400' : 'text-emerald-300'
                }`}
              >
                {result.projected.waterShortageLpd > 0
                  ? `Shortage: -${result.projected.waterShortageLpd.toLocaleString()} L/d (${result.projected.waterAvailabilityPct}%)`
                  : `Covered (${result.projected.waterAvailabilityPct}% availability)`}
              </p>
            </div>

            <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
              <p className="text-xs text-slate-400">Future Electricity Demand &amp; Balance</p>
              <p className="mt-1 font-display text-xl font-semibold text-white tabular-nums">
                {result.projected.electricityDemandKwh.toLocaleString()} kWh/day
              </p>
              <p
                className={`mt-1 text-xs font-medium ${
                  result.projected.electricityShortageKwh > 0 ? 'text-rose-400' : 'text-emerald-300'
                }`}
              >
                {result.projected.electricityShortageKwh > 0
                  ? `Shortage: -${result.projected.electricityShortageKwh.toLocaleString()} kWh/d`
                  : `Covered (${result.projected.renewableSharePct}% solar share)`}
              </p>
            </div>

            <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
              <p className="text-xs text-slate-400">Estimated Development Expenses</p>
              <p className="mt-1 font-display text-xl font-semibold text-white tabular-nums">
                {formatINR(result.financials.estimatedExpensesInr)}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Illustrative CAPEX for required infrastructure expansion
              </p>
            </div>

            <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
              <p className="text-xs text-slate-400">Remaining Budget / Overrun</p>
              <p
                className={`mt-1 font-display text-xl font-semibold tabular-nums ${
                  result.financials.isOverBudget ? 'text-rose-400' : 'text-emerald-300'
                }`}
              >
                {result.financials.isOverBudget
                  ? `-${formatINR(Math.abs(result.financials.remainingBudgetInr))}`
                  : `+${formatINR(result.financials.remainingBudgetInr)}`}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {result.financials.isOverBudget ? 'Budget Overrun — Phase Capex' : 'Within Allocated Budget'}
              </p>
            </div>
          </div>

          {/* Current Village vs Future Scenario Chart */}
          <section className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5">
            <h2 className="font-display text-base font-semibold text-white">
              Current Village vs. Future Scenario Comparison
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 mb-4">
              Side-by-side comparison of baseline telemetry against projected What-If demands &amp; capacities.
            </p>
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
                  <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                  <XAxis dataKey="shortLabel" stroke="#94A3B8" fontSize={11} interval={0} />
                  <YAxis stroke="#94A3B8" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0A1324',
                      borderColor: '#334155',
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px' }} />
                  <Bar
                    dataKey="current"
                    name="Current Village"
                    fill="#64748B"
                    radius={[4, 4, 0, 0]}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="scenario"
                    name="Future Scenario"
                    fill="#14B8A6"
                    radius={[4, 4, 0, 0]}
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
        <section className="lg:col-span-7 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5">
          <h2 className="font-display text-base font-semibold text-white mb-3">
            Auto-Calculated Infrastructure Expansion Requirements
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
            {[
              { label: 'New 100kL Water Tanks', val: result.infrastructureRequirements.extraWaterTanks },
              { label: 'New 250kVA Transformers', val: result.infrastructureRequirements.extraTransformers },
              { label: 'New School Classrooms', val: result.infrastructureRequirements.extraClassrooms },
              { label: 'New PHC Hospital Beds', val: result.infrastructureRequirements.extraHealthBeds },
              { label: 'New Composting Units', val: result.infrastructureRequirements.extraCompostUnits },
              { label: 'Added Solar PV Capacity', val: `${result.infrastructureRequirements.extraSolarKw} kW` },
            ].map((item) => (
              <div key={item.label} className="rounded-lg bg-[#08101E] border border-slate-800 p-3">
                <p className="text-slate-400">{item.label}</p>
                <p className="mt-1 font-display text-lg font-semibold text-teal-300 tabular-nums">
                  +{item.val}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
            {result.financials.isOverBudget && <AlertTriangle className="h-4 w-4 text-rose-400" />}
            Scenario Assessment Notes
          </h2>
          <div className="space-y-2 text-xs text-slate-300">
            {result.summaryNotes.map((note, idx) => (
              <p key={idx} className="leading-relaxed">
                • {note}
              </p>
            ))}
          </div>
          {result.financials.breakdown.length > 0 && (
            <div className="border-t border-slate-800 pt-3 space-y-1.5 text-xs">
              <p className="text-slate-400 font-medium">Estimated CAPEX Breakdown</p>
              {result.financials.breakdown.map((b) => (
                <div key={b.label} className="flex justify-between">
                  <span className="text-slate-300">{b.label}</span>
                  <span className="font-mono text-slate-100">{formatINR(b.costInr)}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
