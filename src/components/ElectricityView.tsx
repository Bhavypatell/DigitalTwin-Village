import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  PowerOff,
  Save,
  Sun,
  Zap,
} from 'lucide-react';
import {
  buildDefaultElectricityInput,
  runElectricitySimulation,
} from '../lib/simulation';
import type { TransformerUnit, VillageSnapshot } from '../lib/types';

interface ElectricityViewProps {
  snapshot: VillageSnapshot;
  onUpdateVillageEnergy: (payload: {
    dailyEnergyDemandKwh: number;
    solarGenerationKwh: number;
    gridSupplyKwh: number;
    outageSimulated: boolean;
  }) => Promise<void>;
  onUpdateTransformer: (
    id: number,
    payload: Partial<Pick<TransformerUnit, 'loadPct' | 'temperatureC' | 'status' | 'condition'>>,
  ) => Promise<void>;
  onInspectIn3D: (assetId: number) => void;
}

export function ElectricityView({
  snapshot,
  onUpdateVillageEnergy,
  onUpdateTransformer,
  onInspectIn3D,
}: ElectricityViewProps) {
  const { village, transformers, infrastructure } = snapshot;

  const [demandKwh, setDemandKwh] = useState(village.dailyEnergyDemandKwh);
  const [solarKwh, setSolarKwh] = useState(village.solarGenerationKwh);
  const [gridKwh, setGridKwh] = useState(village.gridSupplyKwh || 1840);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [updatingTxId, setUpdatingTxId] = useState<number | null>(null);

  const simResult = useMemo(() => {
    const base = buildDefaultElectricityInput(snapshot);
    const households = Math.max(1, village.totalHouseholds);
    return runElectricitySimulation({
      ...base,
      households,
      householdDailyKwh: Number(((demandKwh * 0.72) / households).toFixed(2)),
      civicAndAgriDemandKwh: Math.round(demandKwh * 0.28),
      solarGenerationKwh: solarKwh,
      gridSupplyKwh: gridKwh,
      outageSimulated: village.outageSimulated,
      transformers,
    });
  }, [snapshot, village.totalHouseholds, village.outageSimulated, demandKwh, solarKwh, gridKwh, transformers]);

  const transformerAsset =
    infrastructure.find((a) => a.code === 'TRANSFORMER-001' || a.code === 'ELC-01') ??
    infrastructure.find((a) => a.code === 'SOLAR-001' || a.code === 'ENG-01');

  const handleSaveBaseline = async () => {
    setSaving(true);
    setSavedNotice(null);
    try {
      await onUpdateVillageEnergy({
        dailyEnergyDemandKwh: demandKwh,
        solarGenerationKwh: solarKwh,
        gridSupplyKwh: gridKwh,
        outageSimulated: village.outageSimulated,
      });
      setSavedNotice('Electricity telemetry saved to SQLite & synced to 3D Twin.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleOutage = async () => {
    setSaving(true);
    try {
      await onUpdateVillageEnergy({
        dailyEnergyDemandKwh: demandKwh,
        solarGenerationKwh: solarKwh,
        gridSupplyKwh: gridKwh,
        outageSimulated: !village.outageSimulated,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleServiceTransformer = async (tx: TransformerUnit) => {
    setUpdatingTxId(tx.id);
    try {
      const nextStatus = tx.status === 'Operational' ? 'Overloaded' : 'Operational';
      await onUpdateTransformer(tx.id, {
        status: nextStatus,
        loadPct: nextStatus === 'Operational' ? 72 : 93,
        temperatureC: nextStatus === 'Operational' ? 56 : 79,
        condition: nextStatus === 'Operational' ? 'Good' : 'Moderate',
      });
    } finally {
      setUpdatingTxId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header + Outage Simulator CTA */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-teal-300/90">
            Smart Microgrid &amp; 11kV Feeder Telemetry · Synced with 3D Digital Twin
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-white">
            Electricity Management System
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {transformerAsset && (
            <button
              type="button"
              onClick={() => onInspectIn3D(transformerAsset.id)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A2E] border border-slate-700 hover:border-teal-400/60 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white"
            >
              <Box className="h-3.5 w-3.5 text-teal-400" /> Inspect Substation in 3D
            </button>
          )}
          <button
            type="button"
            data-testid="btn-electricity-outage-toggle"
            disabled={saving}
            onClick={handleToggleOutage}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              village.outageSimulated
                ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                : 'bg-rose-500/90 text-white hover:bg-rose-500'
            }`}
          >
            <PowerOff className="h-3.5 w-3.5" />
            {village.outageSimulated ? 'Restore 11kV Grid Power' : 'Simulate Power Outage'}
          </button>
        </div>
      </div>

      {/* Outage / Shortage Alert Banner */}
      {(simResult.outageActive || simResult.shortageKwh > 0) && (
        <div className="rounded-xl bg-rose-500/10 border border-rose-500/35 px-4 py-3 flex items-start gap-3">
          <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
          <div className="text-xs text-rose-100 space-y-0.5">
            <p className="font-semibold text-rose-200">
              {simResult.outageActive
                ? 'Active Grid Outage Simulated — Village Operating on Islanded Solar Microgrid'
                : `Electricity Supply Deficit Detected: ${simResult.shortageKwh.toLocaleString()} kWh/day`}
            </p>
            <p className="text-rose-200/80">
              Available power: {simResult.totalAvailableKwh.toLocaleString()} kWh/day vs demand{' '}
              {simResult.totalDemandKwh.toLocaleString()} kWh/day ({simResult.availabilityPct}% availability).
              This state is live-synced to the 3D Digital Village transformer &amp; street lighting.
            </p>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
          <p className="text-xs text-slate-400">Total Daily Demand</p>
          <p className="mt-1.5 font-display text-2xl font-semibold text-white tabular-nums">
            {simResult.totalDemandKwh.toLocaleString()} <span className="text-sm font-normal text-slate-400">kWh</span>
          </p>
          <p className="mt-1 text-xs text-slate-400">
            ~{simResult.kwhPerHouseholdDay} kWh/household/day ({village.totalHouseholds.toLocaleString()} homes)
          </p>
        </div>

        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
          <p className="text-xs text-slate-400">Solar Generation &amp; Share</p>
          <p className="mt-1.5 font-display text-2xl font-semibold text-emerald-300 tabular-nums">
            {simResult.effectiveSolarKwh.toLocaleString()} <span className="text-sm font-normal text-slate-400">kWh</span>
          </p>
          <p className="mt-1 text-xs text-emerald-300/80">
            {simResult.renewableSharePct}% renewable contribution
          </p>
        </div>

        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
          <p className="text-xs text-slate-400">Power Availability</p>
          <p
            className={`mt-1.5 font-display text-2xl font-semibold tabular-nums ${
              simResult.availabilityPct < 85
                ? 'text-rose-400'
                : simResult.availabilityPct < 98
                  ? 'text-amber-300'
                  : 'text-teal-300'
            }`}
          >
            {simResult.availabilityPct}%
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Status: <span className="text-slate-200 font-medium">{simResult.statusCategory}</span>
          </p>
        </div>

        <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-4">
          <p className="text-xs text-slate-400">Peak Transformer Load</p>
          <p
            className={`mt-1.5 font-display text-2xl font-semibold tabular-nums ${
              simResult.outageActive
                ? 'text-rose-400'
                : simResult.peakTransformerLoadPct >= 88
                  ? 'text-amber-300'
                  : 'text-emerald-300'
            }`}
          >
            {simResult.outageActive ? 'OFFLINE' : `${simResult.peakTransformerLoadPct}%`}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {simResult.overloadedTransformers} unit(s) above 88% threshold
          </p>
        </div>
      </div>

      {/* Main Grid: Controls + 24-Hour Load Profile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Interactive Sliders */}
        <section className="lg:col-span-5 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-white">
              Electricity Supply &amp; Demand Simulator
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Adjust daily demand, solar output, and 11kV grid feed to evaluate power stability.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-300">Daily Electricity Demand</span>
                <span className="font-mono text-teal-300">{demandKwh.toLocaleString()} kWh/day</span>
              </div>
              <input
                type="range"
                min={1500}
                max={6500}
                step={40}
                value={demandKwh}
                onChange={(e) => setDemandKwh(Number(e.target.value))}
                className="w-full accent-teal-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-300">Solar Microgrid + Rooftop Generation</span>
                <span className="font-mono text-emerald-300">{solarKwh.toLocaleString()} kWh/day</span>
              </div>
              <input
                type="range"
                min={400}
                max={4200}
                step={40}
                value={solarKwh}
                onChange={(e) => setSolarKwh(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-slate-300">11kV Grid Feeder Supply</span>
                <span className="font-mono text-amber-300">{gridKwh.toLocaleString()} kWh/day</span>
              </div>
              <input
                type="range"
                min={400}
                max={4500}
                step={40}
                value={gridKwh}
                onChange={(e) => setGridKwh(Number(e.target.value))}
                className="w-full accent-amber-400"
              />
            </div>
          </div>

          <div className="rounded-lg bg-[#08101E] border border-slate-800 p-3.5 space-y-2 text-xs">
            <p className="font-medium text-slate-200 flex items-center gap-1.5">
              <Sun className="h-3.5 w-3.5 text-amber-400" /> Engineering Recommendations
            </p>
            {simResult.recommendations.map((rec, i) => (
              <p key={i} className="text-slate-400 leading-relaxed">
                • {rec}
              </p>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveBaseline}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-500 hover:bg-teal-400 px-4 py-2 text-xs font-semibold text-slate-950 disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Apply to Village Baseline'}
            </button>
            {savedNotice && (
              <span className="text-xs text-emerald-300 inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> Saved
              </span>
            )}
          </div>
        </section>

        {/* 24-Hour Load & Generation Chart */}
        <section className="lg:col-span-7 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5 flex flex-col">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-white">
              24-Hour Load vs. Solar &amp; Grid Dispatch Curve
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Modeled village load profile (kW) across 3-hour dispatch intervals — evening peaks drive transformer stress.
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={simResult.hourlyProfile}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" />
                <XAxis dataKey="hour" stroke="#94A3B8" fontSize={11} />
                <YAxis stroke="#94A3B8" fontSize={11} unit=" kW" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0A1324',
                    borderColor: '#334155',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="demandKw"
                  name="Village Load (kW)"
                  stroke="#F43F5E"
                  fill="#F43F5E"
                  fillOpacity={0.18}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="solarKw"
                  name="Solar PV (kW)"
                  stroke="#10B981"
                  fill="#10B981"
                  fillOpacity={0.28}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="gridKw"
                  name="11kV Grid Feed (kW)"
                  stroke="#14B8A6"
                  fill="#14B8A6"
                  fillOpacity={0.2}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Distribution Transformers Monitoring Table */}
      <section className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-400" /> Distribution Transformer Substations (SQLite Live)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Monitor load factors, oil temperatures, and toggle load-balancing service status.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Unit</th>
                <th className="py-2.5 pr-4 font-medium">Zone</th>
                <th className="py-2.5 pr-4 font-medium">Capacity</th>
                <th className="py-2.5 pr-4 font-medium">Load %</th>
                <th className="py-2.5 pr-4 font-medium">Temp</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {transformers.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-800/30">
                  <td className="py-3 pr-4">
                    <span className="font-mono text-teal-300">{tx.code}</span>
                    <div className="text-white font-medium mt-0.5">{tx.name}</div>
                  </td>
                  <td className="py-3 pr-4 text-slate-300">{tx.zone}</td>
                  <td className="py-3 pr-4 font-mono text-slate-200">{tx.capacityKva} kVA</td>
                  <td className="py-3 pr-4 font-mono">
                    <span
                      className={
                        village.outageSimulated
                          ? 'text-slate-400'
                          : tx.loadPct >= 88
                            ? 'text-amber-300 font-semibold'
                            : 'text-emerald-300'
                      }
                    >
                      {village.outageSimulated ? '0%' : `${tx.loadPct}%`}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-slate-300">{tx.temperatureC}°C</td>
                  <td className="py-3 pr-4">
                    <span
                      className={`font-medium ${
                        village.outageSimulated
                          ? 'text-rose-400'
                          : tx.status === 'Overloaded' || tx.status === 'Fault'
                            ? 'text-amber-300'
                            : 'text-emerald-300'
                      }`}
                    >
                      {village.outageSimulated ? 'Offline (Outage)' : tx.status}
                    </span>
                  </td>
                  <td className="py-3 text-right">
                    <button
                      type="button"
                      disabled={updatingTxId === tx.id}
                      onClick={() => handleServiceTransformer(tx)}
                      className="rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 disabled:opacity-50"
                    >
                      {tx.status === 'Operational' ? 'Test Overload' : 'Balance Load'}
                    </button>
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
