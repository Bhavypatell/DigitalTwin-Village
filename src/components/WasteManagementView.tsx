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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-teal-300/90">
            Circular Rural Sanitation · Composting &amp; Material Recovery (SQLite Synced)
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-white">
            Waste Management System
          </h1>
        </div>
        {wasteAsset && (
          <button
            type="button"
            onClick={() => onInspectIn3D(wasteAsset.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A2E] border border-slate-700 hover:border-teal-400/60 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white self-start sm:self-auto"
          >
            <Box className="h-3.5 w-3.5 text-teal-400" /> Inspect Composting Center in 3D
          </button>
        )}
      </div>

      {analysis.excessiveWasteAlert && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 px-4 py-3 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-100">
            <p className="font-semibold text-amber-200">
              Unsegregated Waste Overload Flagged ({analysis.overloadedWards.join(', ') || 'Village Average'})
            </p>
            <p className="text-amber-200/80 mt-0.5">{analysis.recommendations[0]}</p>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
          <p className="text-xs text-slate-400">Daily Waste Generated</p>
          <p className="mt-1.5 font-display text-2xl font-semibold text-white tabular-nums">
            {analysis.totalDailyWasteKg.toLocaleString()} <span className="text-sm font-normal text-slate-400">kg/day</span>
          </p>
          <p className="mt-1 text-xs text-slate-400">{analysis.perCapitaWasteKg} kg/person/day</p>
        </div>

        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
          <p className="text-xs text-slate-400">Compost &amp; Recycling Diversion</p>
          <p className="mt-1.5 font-display text-2xl font-semibold text-emerald-300 tabular-nums">
            {analysis.diversionRatePct}%
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {analysis.wetCompostKg} kg compost · {analysis.dryRecycledKg} kg recycled
          </p>
        </div>

        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
          <p className="text-xs text-slate-400">Residual Landfill Load</p>
          <p className="mt-1.5 font-display text-2xl font-semibold text-amber-300 tabular-nums">
            {analysis.landfillKg.toLocaleString()} <span className="text-sm font-normal text-slate-400">kg/day</span>
          </p>
          <p className="mt-1 text-xs text-slate-400">Collection coverage {analysis.avgCollectionCoveragePct}%</p>
        </div>

        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
          <p className="text-xs text-slate-400">Waste Performance Score</p>
          <p className="mt-1.5 font-display text-2xl font-semibold text-teal-300 tabular-nums">
            {analysis.performanceScore}/100
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {analysis.excessiveWasteAlert ? 'Action Required' : 'On Target'}
          </p>
        </div>
      </div>

      {/* Chart + Add Ward Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5">
          <h2 className="font-display text-base font-semibold text-white">
            Ward-Wise Waste Streams (kg/day)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Organic composting, dry material recycling, and residual landfill by village ward.
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={wasteRecords}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="wardName" stroke="#94A3B8" fontSize={11} tickFormatter={(v: string) => v.split('—')[0].trim()} />
                <YAxis stroke="#94A3B8" fontSize={11} unit=" kg" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1324',
                    borderColor: '#334155',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="wetCompostKg" name="Wet Compost (kg)" stackId="a" fill="#10B981" />
                <Bar dataKey="dryRecycledKg" name="Dry Recycled (kg)" stackId="a" fill="#14B8A6" />
                <Bar dataKey="landfillKg" name="Landfill Residual (kg)" stackId="a" fill="#F59E0B" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5">
          <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
            <Plus className="h-4 w-4 text-teal-400" /> Log New Zone / Ward Waste Stream
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 mb-4">
            Persists directly to SQLite and recalculates village waste performance &amp; smart alerts.
          </p>
          <form onSubmit={handleAddRecord} className="space-y-3 text-xs">
            <div>
              <label className="block text-slate-300 mb-1">Zone / Ward Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Ward 5 — Market Yard"
                value={wardName}
                onChange={(e) => setWardName(e.target.value)}
                className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-3 py-2 text-slate-100 focus:border-teal-400 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-slate-300 mb-1">Total (kg/d)</label>
                <input
                  type="number"
                  min={20}
                  max={3000}
                  value={dailyWasteKg}
                  onChange={(e) => setDailyWasteKg(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-2.5 py-2 text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Compost (kg)</label>
                <input
                  type="number"
                  min={0}
                  max={dailyWasteKg}
                  value={wetCompostKg}
                  onChange={(e) => setWetCompostKg(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-2.5 py-2 text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Recycled (kg)</label>
                <input
                  type="number"
                  min={0}
                  max={dailyWasteKg}
                  value={dryRecycledKg}
                  onChange={(e) => setDryRecycledKg(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-2.5 py-2 text-slate-100"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-slate-300 mb-1">Collection Coverage %</label>
                <input
                  type="number"
                  min={10}
                  max={100}
                  value={coveragePct}
                  onChange={(e) => setCoveragePct(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-2.5 py-2 text-slate-100"
                />
              </div>
              <div>
                <label className="block text-slate-300 mb-1">Segregation Score</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={segregationScore}
                  onChange={(e) => setSegregationScore(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#08101E] border border-slate-700 px-2.5 py-2 text-slate-100"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-teal-500 hover:bg-teal-400 px-4 py-2 font-semibold text-slate-950 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Add Ward Waste Record'}
            </button>
          </form>
        </section>
      </div>

      {/* Ward Table with Quick Twin-Bin Upgrade Action */}
      <section className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5">
        <h2 className="font-display text-base font-semibold text-white flex items-center gap-2 mb-4">
          <Recycle className="h-4 w-4 text-emerald-400" /> Ward Collection &amp; Segregation Registry
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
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
            <tbody className="divide-y divide-slate-800/80">
              {wasteRecords.map((rec) => (
                <tr key={rec.id} className="hover:bg-slate-800/30">
                  <td className="py-3 pr-4 font-medium text-white">{rec.wardName}</td>
                  <td className="py-3 pr-4 font-mono text-slate-200">{rec.dailyWasteKg}</td>
                  <td className="py-3 pr-4 font-mono text-emerald-300">{rec.wetCompostKg}</td>
                  <td className="py-3 pr-4 font-mono text-teal-300">{rec.dryRecycledKg}</td>
                  <td className="py-3 pr-4 font-mono text-amber-300">{rec.landfillKg}</td>
                  <td className="py-3 pr-4 font-mono text-slate-200">{rec.segregationScore}/100</td>
                  <td className="py-3 pr-4">
                    <span
                      className={`font-medium ${
                        rec.status === 'Overloaded'
                          ? 'text-rose-400'
                          : rec.status === 'Attention Needed'
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                      }`}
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
                        className="rounded-md bg-emerald-500/20 border border-emerald-500/40 hover:bg-emerald-500/30 px-2.5 py-1 text-xs font-medium text-emerald-200 disabled:opacity-50"
                      >
                        Deploy Twin-Bin Composting
                      </button>
                    ) : (
                      <span className="text-slate-500">Compliant</span>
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
