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
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-olive">
            CIRCULAR RESOURCE RECOVERY · COMPOSTING &amp; MRF (SQLITE SYNCED)
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-ink">
            Waste Management Station
          </h1>
        </div>
        {wasteAsset && (
          <button
            type="button"
            onClick={() => onInspectIn3D(wasteAsset.id)}
            className="inline-flex items-center gap-1.5 rounded-[2px] bg-surface border border-hairline hover:border-hairline-strong px-3 py-2 text-xs font-mono text-ink self-start sm:self-auto"
          >
            <Box className="h-3.5 w-3.5 text-olive" /> Inspect Composting Center in 3D
          </button>
        )}
      </div>

      {analysis.excessiveWasteAlert && (
        <div className="rounded-[2px] bg-signal-fill/10 border border-signal-fill px-4 py-3 flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 text-signal shrink-0 mt-0.5" />
          <div className="text-xs text-ink">
            <p className="font-mono font-semibold text-signal">
              UNSEGREGATED LOAD FLAGGED ({analysis.overloadedWards.join(', ') || 'Village Average'})
            </p>
            <p className="text-ink-secondary mt-0.5">{analysis.recommendations[0]}</p>
          </div>
        </div>
      )}

      {/* Ruled 4-Cell Waste Ledger */}
      <div className="rounded-[2px] border border-hairline bg-hairline grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px">
        <div className="bg-surface p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Daily Generation</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-ink tabular-nums">
            {analysis.totalDailyWasteKg.toLocaleString()}{' '}
            <span className="text-xs font-normal text-ink-muted">kg/d</span>
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted">{analysis.perCapitaWasteKg} kg/person/d</p>
        </div>

        <div className="bg-surface p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Diversion Rate</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-ok tabular-nums">
            {analysis.diversionRatePct}%
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted">
            {analysis.wetCompostKg} kg compost · {analysis.dryRecycledKg} kg recycled
          </p>
        </div>

        <div className="bg-surface p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Landfill Residual</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-signal tabular-nums">
            {analysis.landfillKg.toLocaleString()}{' '}
            <span className="text-xs font-normal text-ink-muted">kg/d</span>
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted">
            Collection coverage {analysis.avgCollectionCoveragePct}%
          </p>
        </div>

        <div className="bg-surface p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Performance Score</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-blueprint tabular-nums">
            {analysis.performanceScore}/100
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted">
            {analysis.excessiveWasteAlert ? 'Action Required' : 'On Target'}
          </p>
        </div>
      </div>

      {/* Chart + Add Ward Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 rounded-[2px] bg-surface border border-hairline p-5">
          <h2 className="font-display text-base font-bold text-ink">
            Ward-Wise Waste Streams (kg/day)
          </h2>
          <p className="text-xs text-ink-muted mt-0.5 mb-4">
            Organic composting, dry material recycling, and residual landfill by village ward.
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={wasteRecords}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} />
                <XAxis
                  dataKey="wardName"
                  stroke={chartPalette.axisText}
                  fontSize={11}
                  tickFormatter={(v: string) => v.split('—')[0].trim()}
                />
                <YAxis stroke={chartPalette.axisText} fontSize={11} unit=" kg" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: chartPalette.tooltipBg,
                    borderColor: chartPalette.tooltipBorder,
                    borderRadius: '2px',
                    fontSize: '12px',
                    color: chartPalette.tooltipText,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="wetCompostKg" name="Wet Compost (kg)" stackId="a" fill={chartPalette.olive} />
                <Bar dataKey="dryRecycledKg" name="Dry Recycled (kg)" stackId="a" fill={chartPalette.blueprint} />
                <Bar dataKey="landfillKg" name="Landfill Residual (kg)" stackId="a" fill={chartPalette.signal} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-[2px] bg-surface border border-hairline p-5">
          <h2 className="font-display text-base font-bold text-ink flex items-center gap-2 border-b border-hairline pb-3 mb-3">
            <Plus className="h-4 w-4 text-olive" /> Log Zone / Ward Waste Stream
          </h2>
          <form onSubmit={handleAddRecord} className="space-y-3 text-xs">
            <div>
              <label className="block font-mono text-[10px] uppercase text-ink-muted mb-1">
                Zone / Ward Name
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Ward 5 — Market Yard"
                value={wardName}
                onChange={(e) => setWardName(e.target.value)}
                className="w-full rounded-[2px] bg-surface-alt border border-hairline px-3 py-2 text-ink placeholder-ink-muted focus:border-signal-fill focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block font-mono text-[10px] uppercase text-ink-muted mb-1">Total kg/d</label>
                <input
                  type="number"
                  min={20}
                  max={3000}
                  value={dailyWasteKg}
                  onChange={(e) => setDailyWasteKg(Number(e.target.value))}
                  className="w-full rounded-[2px] bg-surface-alt border border-hairline px-2.5 py-2 font-mono text-ink"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-ink-muted mb-1">Compost</label>
                <input
                  type="number"
                  min={0}
                  max={dailyWasteKg}
                  value={wetCompostKg}
                  onChange={(e) => setWetCompostKg(Number(e.target.value))}
                  className="w-full rounded-[2px] bg-surface-alt border border-hairline px-2.5 py-2 font-mono text-ink"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-ink-muted mb-1">Recycled</label>
                <input
                  type="number"
                  min={0}
                  max={dailyWasteKg}
                  value={dryRecycledKg}
                  onChange={(e) => setDryRecycledKg(Number(e.target.value))}
                  className="w-full rounded-[2px] bg-surface-alt border border-hairline px-2.5 py-2 font-mono text-ink"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-mono text-[10px] uppercase text-ink-muted mb-1">
                  Collection Coverage %
                </label>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={coveragePct}
                  onChange={(e) => setCoveragePct(Number(e.target.value))}
                  className="w-full rounded-[2px] bg-surface-alt border border-hairline px-2.5 py-2 font-mono text-ink"
                />
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-ink-muted mb-1">
                  Segregation Score
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={segregationScore}
                  onChange={(e) => setSegregationScore(Number(e.target.value))}
                  className="w-full rounded-[2px] bg-surface-alt border border-hairline px-2.5 py-2 font-mono text-ink"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-[2px] bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest hover:opacity-90 px-4 py-2 font-mono font-semibold disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Add Ward Waste Record'}
            </button>
          </form>
        </section>
      </div>

      {/* Ward Table */}
      <section className="rounded-[2px] bg-surface border border-hairline p-5">
        <h2 className="font-display text-base font-bold text-ink flex items-center gap-2 border-b border-hairline pb-3 mb-4">
          <Recycle className="h-4 w-4 text-olive" /> Ward Collection &amp; Segregation Registry
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-hairline font-mono text-[11px] uppercase text-ink-muted">
                <th className="py-2 pr-4 font-medium">Ward</th>
                <th className="py-2 pr-4 font-medium">Total kg/d</th>
                <th className="py-2 pr-4 font-medium">Compost</th>
                <th className="py-2 pr-4 font-medium">Recycled</th>
                <th className="py-2 pr-4 font-medium">Landfill</th>
                <th className="py-2 pr-4 font-medium">Segregation</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {wasteRecords.map((rec) => (
                <tr key={rec.id} className="hover:bg-surface-alt">
                  <td className="py-3 pr-4 font-semibold text-ink">{rec.wardName}</td>
                  <td className="py-3 pr-4 font-mono text-ink">{rec.dailyWasteKg}</td>
                  <td className="py-3 pr-4 font-mono text-ok">{rec.wetCompostKg}</td>
                  <td className="py-3 pr-4 font-mono text-blueprint">{rec.dryRecycledKg}</td>
                  <td className="py-3 pr-4 font-mono text-signal">{rec.landfillKg}</td>
                  <td className="py-3 pr-4 font-mono text-ink">{rec.segregationScore}/100</td>
                  <td className="py-3 pr-4 font-mono font-semibold">
                    <span
                      className={
                        rec.status === 'Overloaded'
                          ? 'text-critical'
                          : rec.status === 'Attention Needed'
                            ? 'text-signal'
                            : 'text-ok'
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
                        className="rounded-[2px] bg-ok/15 border border-ok/40 hover:bg-ok/25 px-2.5 py-1 text-xs font-mono font-medium text-ok disabled:opacity-50"
                      >
                        Deploy Twin-Bin
                      </button>
                    ) : (
                      <span className="font-mono text-ink-muted">Compliant</span>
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
