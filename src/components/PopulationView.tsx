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
import { useTheme } from '../lib/theme';
import type { VillageSnapshot } from '../lib/types';

interface PopulationViewProps {
  snapshot: VillageSnapshot;
  onUpdateGrowthRate: (growthRatePct: number, population: number, households: number) => Promise<void>;
}

export function PopulationView({ snapshot, onUpdateGrowthRate }: PopulationViewProps) {
  const { chartPalette } = useTheme();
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
    <div className="space-y-6">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
            Demographic Model · Actual Baseline vs. 2031–2046 Forecast
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink tracking-tight">
            Population &amp; Households
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
            Actual SQLite demographic baseline paired with 5-year, 10-year, and 20-year household
            expansion and water demand forecasts for {village.name}.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-[2px] bg-burgundy hover:bg-burgundy-hover text-surface px-4 py-2 text-xs font-medium disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {saving ? 'Saving...' : 'Save Growth Parameters'}
        </button>
      </section>

      {savedNotice && (
        <div className="rounded-[2px] bg-arch-green/10 border border-arch-green/35 px-4 py-3 text-xs text-arch-green font-medium">
          {savedNotice}
        </div>
      )}

      {/* Hairline-ruled 4-Horizon Demographic Ledger */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-px bg-hairline border border-hairline rounded-[2px]">
        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            Current Baseline (2026)
          </p>
          <p className="mt-2 font-display text-3xl font-semibold text-ink tabular-nums">
            {projection.currentPopulation.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
            {projection.currentHouseholds.toLocaleString('en-IN')} HH · {projection.avgHouseholdSize}/HH
          </p>
        </div>

        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            5-Year Horizon (2031)
          </p>
          <p className="mt-2 font-display text-3xl font-semibold text-blueprint tabular-nums">
            {projection.year5Population.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
            +{(projection.year5Population - projection.currentPopulation).toLocaleString('en-IN')} ·{' '}
            {projection.year5Households.toLocaleString('en-IN')} HH
          </p>
        </div>

        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            10-Year Horizon (2036)
          </p>
          <p className="mt-2 font-display text-3xl font-semibold text-arch-green tabular-nums">
            {projection.year10Population.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
            +{(projection.year10Population - projection.currentPopulation).toLocaleString('en-IN')} ·{' '}
            {projection.year10Households.toLocaleString('en-IN')} HH
          </p>
        </div>

        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            20-Year Horizon (2046)
          </p>
          <p className="mt-2 font-display text-3xl font-semibold text-burgundy tabular-nums">
            {projection.year20Population.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
            +{(projection.year20Population - projection.currentPopulation).toLocaleString('en-IN')} ·{' '}
            {projection.year20Households.toLocaleString('en-IN')} HH
          </p>
        </div>
      </section>

      {/* Parameter Sliders + Growth Curve */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-4 rounded-[2px] bg-surface border border-hairline p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-hairline pb-3.5">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                Model Calibration
              </p>
              <h2 className="font-display text-lg font-semibold text-ink">Growth Assumptions</h2>
            </div>
            <TrendingUp className="h-4 w-4 text-arch-green" aria-hidden="true" />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="pop-current" className="text-ink-secondary font-medium">
                Current Population
              </label>
              <span className="font-mono font-semibold text-ink tabular-nums">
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
              className="w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="pop-hh" className="text-ink-secondary font-medium">
                Current Households
              </label>
              <span className="font-mono font-semibold text-ink tabular-nums">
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
              className="w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="pop-rate" className="text-ink-secondary font-medium">
                Annual Growth Rate (%)
              </label>
              <span className="font-mono font-semibold text-burgundy tabular-nums">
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
              className="w-full"
            />
          </div>

          <div className="pt-4 border-t border-hairline text-xs text-ink-secondary space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.12em] font-semibold text-ink">
              Infrastructure Scaling Impact
            </p>
            <p className="leading-relaxed">
              Over 20 years, {village.name} is projected to add approximately{' '}
              <span className="font-mono font-semibold text-ink tabular-nums">
                {(projection.year20Households - projection.currentHouseholds).toLocaleString('en-IN')}
              </span>{' '}
              new households, raising daily drinking water demand from{' '}
              <span className="font-mono font-semibold text-blueprint tabular-nums">
                {((projection.currentPopulation * village.perCapitaWaterLiters) / 1000).toFixed(1)} kL/d
              </span>{' '}
              to{' '}
              <span className="font-mono font-semibold text-burgundy tabular-nums">
                {((projection.year20Population * village.perCapitaWaterLiters) / 1000).toFixed(1)} kL/d
              </span>
              .
            </p>
          </div>
        </div>

        <div className="xl:col-span-8 rounded-[2px] bg-surface border border-hairline p-6">
          <div className="border-b border-hairline pb-3.5 mb-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
              Fig. 01 — Census &amp; Compound Growth Curve
            </p>
            <h2 className="font-display text-lg font-semibold text-ink">
              Historical &amp; 20-Year Projected Population Curve
            </h2>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={combinedChart}
                margin={{ top: 10, right: 16, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="2 3" stroke={chartPalette.grid} vertical={false} />
                <XAxis
                  dataKey="year"
                  stroke={chartPalette.axisText}
                  fontSize={11}
                  tickLine={false}
                  style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                />
                <YAxis
                  stroke={chartPalette.axisText}
                  fontSize={11}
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
                <Area
                  type="monotone"
                  dataKey="historical"
                  name="Historical Census"
                  stroke={chartPalette.blueprint}
                  strokeWidth={2}
                  fill={chartPalette.blueprint}
                  fillOpacity={0.09}
                  connectNulls={false}
                />
                <Area
                  type="monotone"
                  dataKey="projected"
                  name="Projected Population"
                  stroke={chartPalette.burgundy}
                  strokeWidth={2}
                  fill={chartPalette.burgundy}
                  fillOpacity={0.09}
                  connectNulls={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Projection Schedule Table */}
      <section className="rounded-[2px] bg-surface border border-hairline p-6 overflow-x-auto">
        <div className="border-b border-hairline pb-3.5 mb-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
            Long-Range Census Schedule
          </p>
          <h2 className="font-display text-lg font-semibold text-ink">
            Biennial Projection Schedule
          </h2>
        </div>
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-hairline font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
              <th className="py-2.5 pr-4 font-medium">Year</th>
              <th className="py-2.5 px-3 font-medium">Horizon</th>
              <th className="py-2.5 px-3 font-medium text-right">Projected Population</th>
              <th className="py-2.5 px-3 font-medium text-right">Estimated Households</th>
              <th className="py-2.5 pl-3 font-medium text-right">Net Water Demand (L/d)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-hairline text-xs tabular-nums">
            {projection.series.map((row) => (
              <tr key={row.year} className="hover:bg-stone/35 transition-colors">
                <td className="py-2.5 pr-4 font-mono text-ink font-semibold">{row.year}</td>
                <td className="py-2.5 px-3 text-ink-muted">
                  {row.yearsAhead === 0 ? 'Current Baseline' : `+${row.yearsAhead} years`}
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-ink font-semibold">
                  {row.population.toLocaleString('en-IN')}
                </td>
                <td className="py-2.5 px-3 text-right font-mono text-ink-secondary">
                  {row.households.toLocaleString('en-IN')}
                </td>
                <td className="py-2.5 pl-3 text-right font-mono text-blueprint font-semibold">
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
