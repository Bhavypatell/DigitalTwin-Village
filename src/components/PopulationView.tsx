import { useState } from 'react';
import { CheckCircle2, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { runPopulationProjection } from '../lib/simulation';
import type { VillageSnapshot } from '../lib/types';

interface PopulationViewProps {
  snapshot: VillageSnapshot;
  onUpdateGrowthRate: (growthRatePct: number, population: number, households: number) => Promise<void>;
}

export function PopulationView({ snapshot, onUpdateGrowthRate }: PopulationViewProps) {
  const { village, populationRecords } = snapshot;
  const [currentPop, setCurrentPop] = useState(village.totalPopulation);
  const [currentHH, setCurrentHH] = useState(village.totalHouseholds);
  const [growthRate, setGrowthRate] = useState(village.annualGrowthRatePct);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const projection = runPopulationProjection(
    currentPop,
    currentHH,
    growthRate,
    village.perCapitaWaterLiters,
    2026,
  );

  // Merge historical demonstration records (pre-2026) with live 2026-2046 compound curve
  const combinedChart = [
    ...populationRecords
      .filter((r) => r.year < 2026)
      .map((r) => ({
        year: String(r.year),
        historical: r.population,
        projected: null as number | null,
        households: r.households,
      })),
    ...projection.series.map((pt, idx) => ({
      year: String(pt.year),
      historical: idx === 0 ? pt.population : (null as number | null),
      projected: pt.population,
      households: pt.households,
    })),
  ];

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice(null);
    try {
      await onUpdateGrowthRate(growthRate, currentPop, currentHH);
      setSavedNotice('Updated demographic baseline and annual growth rate in SQLite.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-slate-800/80 pb-6">
        <div>
          <p className="text-xs font-medium text-cyan-300/90">
            Compound Demographic Growth Model · P(t) = P₀ × (1 + r)ᵗ
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-white">
            Population Prediction Engine
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Forecast 5-year, 10-year, and 20-year resident counts, new household formation, and
            downstream daily water demand for {village.name}.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors whitespace-nowrap"
        >
          <CheckCircle2 className="h-4 w-4" />
          {saving ? 'Saving...' : 'Save Growth Parameters'}
        </button>
      </section>

      {savedNotice && (
        <div className="rounded-lg bg-teal-500/10 border border-teal-500/30 px-4 py-3 text-xs text-teal-200">
          {savedNotice}
        </div>
      )}

      {/* Horizon Milestone Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5">
          <p className="text-xs text-slate-400">Current Baseline (2026)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-white tabular-nums">
            {projection.currentPopulation.toLocaleString('en-IN')}
          </p>
          <p className="mt-1.5 text-xs text-slate-400">
            {projection.currentHouseholds.toLocaleString('en-IN')} households ·{' '}
            {projection.avgHouseholdSize} persons/HH
          </p>
        </div>

        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5">
          <p className="text-xs text-slate-400">5-Year Forecast (2031)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-cyan-300 tabular-nums">
            {projection.year5Population.toLocaleString('en-IN')}
          </p>
          <p className="mt-1.5 text-xs text-slate-400">
            +{(projection.year5Population - projection.currentPopulation).toLocaleString('en-IN')}{' '}
            residents · {projection.year5Households.toLocaleString('en-IN')} HH
          </p>
        </div>

        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5">
          <p className="text-xs text-slate-400">10-Year Forecast (2036)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-cyan-300 tabular-nums">
            {projection.year10Population.toLocaleString('en-IN')}
          </p>
          <p className="mt-1.5 text-xs text-slate-400">
            +{(projection.year10Population - projection.currentPopulation).toLocaleString('en-IN')}{' '}
            residents · {projection.year10Households.toLocaleString('en-IN')} HH
          </p>
        </div>

        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5">
          <p className="text-xs text-slate-400">20-Year Forecast (2046)</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-teal-300 tabular-nums">
            {projection.year20Population.toLocaleString('en-IN')}
          </p>
          <p className="mt-1.5 text-xs text-slate-400">
            +{(projection.year20Population - projection.currentPopulation).toLocaleString('en-IN')}{' '}
            residents · {projection.year20Households.toLocaleString('en-IN')} HH
          </p>
        </div>
      </section>

      {/* Parameter Sliders + Growth Curve */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-4 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold text-white">Growth Assumptions</h2>
            <TrendingUp className="h-4 w-4 text-cyan-400" aria-hidden="true" />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="pop-current" className="text-slate-300 font-medium">
                Current Population
              </label>
              <span className="font-mono text-cyan-300 tabular-nums">
                {currentPop.toLocaleString('en-IN')}
              </span>
            </div>
            <input
              id="pop-current"
              type="range"
              min={1000}
              max={20000}
              step={50}
              value={currentPop}
              onChange={(e) => setCurrentPop(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="pop-hh" className="text-slate-300 font-medium">
                Current Households
              </label>
              <span className="font-mono text-cyan-300 tabular-nums">
                {currentHH.toLocaleString('en-IN')}
              </span>
            </div>
            <input
              id="pop-hh"
              type="range"
              min={200}
              max={5000}
              step={10}
              value={currentHH}
              onChange={(e) => setCurrentHH(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="pop-rate" className="text-slate-300 font-medium">
                Annual Growth Rate (%)
              </label>
              <span className="font-mono text-teal-300 tabular-nums">
                {growthRate.toFixed(2)}% / yr
              </span>
            </div>
            <input
              id="pop-rate"
              type="range"
              min={0.2}
              max={5.0}
              step={0.05}
              value={growthRate}
              onChange={(e) => setGrowthRate(Number(e.target.value))}
              className="w-full accent-cyan-400"
            />
          </div>

          <div className="pt-4 border-t border-slate-800/80 text-xs text-slate-400 space-y-2">
            <p className="font-medium text-slate-200">Infrastructure Scaling Impact</p>
            <p className="leading-relaxed">
              Over 20 years, {village.name} will add approximately{' '}
              <span className="font-mono text-white tabular-nums">
                {(projection.year20Households - projection.currentHouseholds).toLocaleString(
                  'en-IN',
                )}
              </span>{' '}
              new households, increasing net daily drinking water demand from{' '}
              <span className="font-mono text-cyan-300 tabular-nums">
                {((projection.currentPopulation * village.perCapitaWaterLiters) / 1000).toFixed(1)}{' '}
                kL/d
              </span>{' '}
              to{' '}
              <span className="font-mono text-teal-300 tabular-nums">
                {((projection.year20Population * village.perCapitaWaterLiters) / 1000).toFixed(1)}{' '}
                kL/d
              </span>
              .
            </p>
          </div>
        </div>

        <div className="xl:col-span-8 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6">
          <h2 className="font-display text-lg font-semibold text-white mb-1">
            Historical & 20-Year Projected Population Curve
          </h2>
          <p className="text-xs text-slate-400 mb-5">
            Demonstration census series (2016–2026) joined with exponential projection (2026–2046)
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={combinedChart}
                margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="projPopGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="histPopGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#64748b" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#64748b" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1526',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="historical"
                  name="Historical (Demo)"
                  stroke="#94a3b8"
                  strokeWidth={2}
                  fill="url(#histPopGrad)"
                  connectNulls={false}
                />
                <Area
                  type="monotone"
                  dataKey="projected"
                  name="Projected Population"
                  stroke="#22d3ee"
                  strokeWidth={2.5}
                  fill="url(#projPopGrad)"
                  connectNulls={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Projection Schedule Table */}
      <section className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 overflow-x-auto">
        <h2 className="font-display text-lg font-semibold text-white mb-4">
          Biennial Projection Schedule
        </h2>
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-xs text-slate-400">
              <th className="py-2.5 pr-4 font-medium">Year</th>
              <th className="py-2.5 px-3 font-medium">Horizon</th>
              <th className="py-2.5 px-3 font-medium text-right">Projected Population</th>
              <th className="py-2.5 px-3 font-medium text-right">Estimated Households</th>
              <th className="py-2.5 pl-3 font-medium text-right">Net Water Demand (L/day)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70 font-mono text-xs tabular-nums">
            {projection.series.map((row) => (
              <tr key={row.year} className="hover:bg-slate-800/35">
                <td className="py-2.5 pr-4 text-white font-semibold">{row.year}</td>
                <td className="py-2.5 px-3 font-sans text-slate-400">
                  {row.yearsAhead === 0 ? 'Current Baseline' : `+${row.yearsAhead} years`}
                </td>
                <td className="py-2.5 px-3 text-right text-cyan-300">
                  {row.population.toLocaleString('en-IN')}
                </td>
                <td className="py-2.5 px-3 text-right text-slate-200">
                  {row.households.toLocaleString('en-IN')}
                </td>
                <td className="py-2.5 pl-3 text-right text-teal-300">
                  {row.projectedWaterDemandLpd.toLocaleString('en-IN')} L
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
