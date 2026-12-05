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
import { AlertTriangle, Box, Plus, Recycle } from 'lucide-react';
import { runWasteAnalysis } from '../lib/simulation';
import { useTheme } from '../lib/theme';
import type { VillageSnapshot, WasteRecord } from '../lib/types';

interface WasteManagementViewProps {
  snapshot: VillageSnapshot;
  onCreateWasteRecord: (payload: {
    wardName: string;
    dailyWasteKg: number;
    wetCompostKg: number;
    dryRecycledKg: number;
    collectionCoveragePct: number;
    segregationScore: number;
  }) => Promise<void>;
  onUpdateWasteRecord: (
    id: number,
    payload: Partial<
      Pick<
        WasteRecord,
        'dailyWasteKg' | 'wetCompostKg' | 'dryRecycledKg' | 'collectionCoveragePct' | 'segregationScore' | 'status'
      >
    >,
  ) => Promise<void>;
  onInspectIn3D: (assetId: number) => void;
}

export function WasteManagementView({
  snapshot,
  onCreateWasteRecord,
  onUpdateWasteRecord,
  onInspectIn3D,
}: WasteManagementViewProps) {
  const { chartPalette } = useTheme();
  const { village, wasteRecords, infrastructure } = snapshot;
  const analysis = useMemo(
    () => runWasteAnalysis(village, wasteRecords),
    [village, wasteRecords],
  );
  const wasteAsset = infrastructure.find((a) => a.code === 'WASTE-001' || a.code === 'WST-01');

  const [wardName, setWardName] = useState('');
  const [dailyWasteKg, setDailyWasteKg] = useState(320);
  const [wetCompostKg, setWetCompostKg] = useState(165);
  const [dryRecycledKg, setDryRecycledKg] = useState(95);
  const [coveragePct, setCoveragePct] = useState(90);
  const [segregationScore, setSegregationScore] = useState(80);
  const [submitting, setSubmitting] = useState(false);
  const [improvingId, setImprovingId] = useState<number | null>(null);

  const handleAddRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wardName.trim()) return;
    setSubmitting(true);
    try {
      await onCreateWasteRecord({
        wardName: wardName.trim(),
        dailyWasteKg,
        wetCompostKg,
        dryRecycledKg,
        collectionCoveragePct: coveragePct,
        segregationScore,
      });
      setWardName('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleImproveWard = async (rec: WasteRecord) => {
    setImprovingId(rec.id);
    try {
      const nextWet = Math.round(rec.dailyWasteKg * 0.52);
      const nextDry = Math.round(rec.dailyWasteKg * 0.28);
      await onUpdateWasteRecord(rec.id, {
        wetCompostKg: nextWet,
        dryRecycledKg: nextDry,
        collectionCoveragePct: Math.min(98, rec.collectionCoveragePct + 12),
        segregationScore: Math.min(92, rec.segregationScore + 18),
        status: 'Optimal',
      });
    } finally {
      setImprovingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
            Sanitation &amp; Circular Recovery · Ward Material Streams
            {village.isDemoData ? ' · Demo Dataset' : ''}
          </p>
          <h1 className="font-serif text-3xl sm:text-[34px] font-normal text-ink tracking-tight">
            Waste Management
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Track daily village waste collection, organic composting, dry recycling, and ward
            segregation scores.
          </p>
        </div>
        {wasteAsset && (
          <button
            type="button"
            onClick={() => onInspectIn3D(wasteAsset.id)}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-surface border border-hairline hover:bg-stone hover:border-hairline-strong px-3.5 py-2 text-xs font-medium text-ink transition-colors self-start sm:self-auto whitespace-nowrap shrink-0"
          >
            <Box className="h-3.5 w-3.5 text-arch-green" /> Inspect Composting Center in 3D
          </button>
        )}
      </div>

      {analysis.excessiveWasteAlert && (
        <div className="rounded-[2px] bg-warning/10 border border-warning/45 px-4 py-3 flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 text-warning shrink-0 mt-0.5" />
          <div className="text-xs text-ink">
            <p className="font-semibold text-ink">
              Attention needed in {analysis.overloadedWards.join(', ') || 'village waste collection'}
            </p>
            <p className="text-ink-secondary mt-0.5">{analysis.recommendations[0]}</p>
          </div>
        </div>
      )}

      {/* Hairline-ruled 4-Cell Waste Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-hairline border border-hairline rounded-[2px]">
        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            Daily Generation
          </p>
          <p className="mt-2 font-display text-3xl font-semibold text-ink tabular-nums">
            {analysis.totalDailyWasteKg.toLocaleString()}{' '}
            <span className="font-mono text-xs font-normal text-ink-muted">kg/d</span>
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
            {analysis.perCapitaWasteKg} kg per resident daily
          </p>
        </div>

        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            Resource Diversion Rate
          </p>
          <p className="mt-2 font-display text-3xl font-semibold text-arch-green tabular-nums">
            {analysis.diversionRatePct}%
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
            {analysis.wetCompostKg} kg compost · {analysis.dryRecycledKg} kg recycled
          </p>
        </div>

        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            Landfill Residual
          </p>
          <p className="mt-2 font-display text-3xl font-semibold text-burgundy tabular-nums">
            {analysis.landfillKg.toLocaleString()}{' '}
            <span className="font-mono text-xs font-normal text-ink-muted">kg/d</span>
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
            Coverage {analysis.avgCollectionCoveragePct}%
          </p>
        </div>

        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            Sanitation Performance
          </p>
          <p className="mt-2 font-display text-3xl font-semibold text-blueprint tabular-nums">
            {analysis.performanceScore}
            <span className="font-mono text-sm font-normal text-ink-muted">/100</span>
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {analysis.excessiveWasteAlert ? 'Action Required' : 'On Target'}
          </p>
        </div>
      </div>

      {/* Chart + Add Ward Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-[2px] bg-surface border border-hairline p-6">
          <div className="border-b border-hairline pb-3.5 mb-5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
              Fig. 01 — Material Recovery Streams
            </p>
            <h2 className="font-display text-lg font-semibold text-ink">
              Ward-Wise Waste Streams (kg/day)
            </h2>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={wasteRecords}>
                <CartesianGrid strokeDasharray="2 3" stroke={chartPalette.grid} vertical={false} />
                <XAxis
                  dataKey="wardName"
                  stroke={chartPalette.axisText}
                  fontSize={11}
                  tickLine={false}
                  tickFormatter={(v: string) => v.split('—')[0].trim()}
                  style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                />
                <YAxis
                  stroke={chartPalette.axisText}
                  fontSize={11}
                  unit=" kg"
                  tickLine={false}
                  style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: chartPalette.tooltipBg,
                    borderColor: chartPalette.tooltipBorder,
                    borderRadius: '2px',
                    fontSize: '12px',
                    color: chartPalette.tooltipText,
                    boxShadow: 'none',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="wetCompostKg" name="Wet Compost (kg)" stackId="a" fill={chartPalette.archGreen} />
                <Bar dataKey="dryRecycledKg" name="Dry Recycled (kg)" stackId="a" fill={chartPalette.blueprint} />
                <Bar dataKey="landfillKg" name="Landfill Residual (kg)" stackId="a" fill={chartPalette.burgundy} radius={[1, 1, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-[2px] bg-surface border border-hairline p-6">
          <div className="border-b border-hairline pb-3.5 mb-4">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
              Field Collection Entry
            </p>
            <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
              <Plus className="h-4 w-4 text-burgundy" /> Log Ward Waste Stream
            </h2>
          </div>
          <form onSubmit={handleAddRecord} className="space-y-3.5 text-sm">
            <div>
              <label htmlFor="waste-ward-name" className="block text-xs font-medium text-ink-secondary mb-1">
                Zone or Ward Name
              </label>
              <input
                id="waste-ward-name"
                type="text"
                required
                placeholder="e.g. Ward 5 — Market Yard"
                value={wardName}
                onChange={(e) => setWardName(e.target.value)}
                className="w-full rounded-[2px] bg-stone/40 border border-hairline px-3 py-2 text-sm text-ink placeholder-ink-muted focus:border-ink focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label htmlFor="waste-total" className="block text-xs font-medium text-ink-secondary mb-1">
                  Total (kg/d)
                </label>
                <input
                  id="waste-total"
                  type="number"
                  min={20}
                  max={3000}
                  value={dailyWasteKg}
                  onChange={(e) => setDailyWasteKg(Number(e.target.value))}
                  className="w-full rounded-[2px] bg-stone/40 border border-hairline px-2.5 py-2 text-xs font-mono tabular-nums text-ink focus:border-ink focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="waste-compost" className="block text-xs font-medium text-ink-secondary mb-1">
                  Compost
                </label>
                <input
                  id="waste-compost"
                  type="number"
                  min={0}
                  max={dailyWasteKg}
                  value={wetCompostKg}
                  onChange={(e) => setWetCompostKg(Number(e.target.value))}
                  className="w-full rounded-[2px] bg-stone/40 border border-hairline px-2.5 py-2 text-xs font-mono tabular-nums text-ink focus:border-ink focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="waste-recycled" className="block text-xs font-medium text-ink-secondary mb-1">
                  Recycled
                </label>
                <input
                  id="waste-recycled"
                  type="number"
                  min={0}
                  max={dailyWasteKg}
                  value={dryRecycledKg}
                  onChange={(e) => setDryRecycledKg(Number(e.target.value))}
                  className="w-full rounded-[2px] bg-stone/40 border border-hairline px-2.5 py-2 text-xs font-mono tabular-nums text-ink focus:border-ink focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="waste-coverage" className="block text-xs font-medium text-ink-secondary mb-1">
                  Collection Coverage (%)
                </label>
                <input
                  id="waste-coverage"
                  type="number"
                  min={10}
                  max={100}
                  value={coveragePct}
                  onChange={(e) => setCoveragePct(Number(e.target.value))}
                  className="w-full rounded-[2px] bg-stone/40 border border-hairline px-2.5 py-2 text-xs font-mono tabular-nums text-ink focus:border-ink focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="waste-segregation" className="block text-xs font-medium text-ink-secondary mb-1">
                  Segregation Score
                </label>
                <input
                  id="waste-segregation"
                  type="number"
                  min={0}
                  max={100}
                  value={segregationScore}
                  onChange={(e) => setSegregationScore(Number(e.target.value))}
                  className="w-full rounded-[2px] bg-stone/40 border border-hairline px-2.5 py-2 text-xs font-mono tabular-nums text-ink focus:border-ink focus:outline-none"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-[2px] bg-burgundy hover:bg-burgundy-hover text-surface px-4 py-2 text-xs font-medium disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Saving...' : 'Add Ward Waste Record'}
            </button>
          </form>
        </section>
      </div>

      {/* Ward Registry Table */}
      <section className="rounded-[2px] bg-surface border border-hairline p-6">
        <div className="border-b border-hairline pb-3.5 mb-4">
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
            Sanitation Register
          </p>
          <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
            <Recycle className="h-4 w-4 text-arch-green" /> Ward Collection &amp; Segregation Registry
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-hairline font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                <th className="py-2.5 pr-4 font-medium">Ward</th>
                <th className="py-2.5 pr-4 font-medium text-right">Total (kg/d)</th>
                <th className="py-2.5 pr-4 font-medium text-right">Compost</th>
                <th className="py-2.5 pr-4 font-medium text-right">Recycled</th>
                <th className="py-2.5 pr-4 font-medium text-right">Landfill</th>
                <th className="py-2.5 pr-4 font-medium text-right">Segregation</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline tabular-nums">
              {wasteRecords.map((rec) => (
                <tr key={rec.id} className="hover:bg-stone/35 transition-colors">
                  <td className="py-3 pr-4 font-medium text-ink">{rec.wardName}</td>
                  <td className="py-3 pr-4 text-right font-mono text-ink">{rec.dailyWasteKg}</td>
                  <td className="py-3 pr-4 text-right font-mono text-arch-green font-medium">
                    {rec.wetCompostKg}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-blueprint font-medium">
                    {rec.dryRecycledKg}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-burgundy font-medium">
                    {rec.landfillKg}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono text-ink">
                    {rec.segregationScore}/100
                  </td>
                  <td className="py-3 pr-4 font-medium">
                    <span
                      className={
                        rec.status === 'Overloaded'
                          ? 'text-critical'
                          : rec.status === 'Attention Needed'
                            ? 'text-warning'
                            : 'text-arch-green'
                      }
                    >
                      {rec.status}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    {rec.status !== 'Optimal' ? (
                      <button
                        type="button"
                        disabled={improvingId === rec.id}
                        onClick={() => handleImproveWard(rec)}
                        className="rounded-[2px] bg-arch-green/12 border border-arch-green/35 hover:bg-arch-green/20 px-3 py-1 text-xs font-medium text-arch-green disabled:opacity-50 transition-colors"
                      >
                        Deploy Twin-Bin
                      </button>
                    ) : (
                      <span className="font-mono text-[11px] text-ink-muted">Compliant</span>
                    )}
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
