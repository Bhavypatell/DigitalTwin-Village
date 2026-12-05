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
import { useTheme } from '../lib/theme';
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
  const { chartPalette } = useTheme();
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-olive">
            11kV MICROGRID &amp; SUBSTATION TELEMETRY · SYNCED WITH 3D TWIN
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-ink">
            Electricity &amp; Grid Station
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {transformerAsset && (
            <button
              type="button"
              onClick={() => onInspectIn3D(transformerAsset.id)}
              className="inline-flex items-center gap-1.5 rounded-[2px] bg-surface border border-hairline hover:border-hairline-strong px-3 py-2 text-xs font-mono text-ink"
            >
              <Box className="h-3.5 w-3.5 text-olive" /> Inspect Substation in 3D
            </button>
          )}
          <button
            type="button"
            data-testid="btn-electricity-outage-toggle"
            disabled={saving}
            onClick={handleToggleOutage}
            className={`inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-xs font-mono font-semibold transition-opacity hover:opacity-90 ${
              village.outageSimulated
                ? 'bg-ok text-warmwhite'
                : 'bg-critical text-warmwhite'
            }`}
          >
            <PowerOff className="h-3.5 w-3.5" />
            {village.outageSimulated ? 'Restore 11kV Grid Power' : 'Simulate Power Outage'}
          </button>
        </div>
      </div>

      {/* Outage / Shortage Alert Banner */}
      {(simResult.outageActive || simResult.shortageKwh > 0) && (
        <div className="rounded-[2px] bg-critical/10 border border-critical px-4 py-3 flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 text-critical shrink-0 mt-0.5" />
          <div className="text-xs text-ink space-y-0.5">
            <p className="font-mono font-semibold text-critical">
              {simResult.outageActive
                ? 'ACTIVE 11kV GRID OUTAGE — ISLANDED SOLAR MICROGRID OPERATING'
                : `ELECTRICITY DEFICIT DETECTED: ${simResult.shortageKwh.toLocaleString()} kWh/DAY`}
            </p>
            <p className="font-mono text-ink-secondary">
              Available: {simResult.totalAvailableKwh.toLocaleString()} kWh/d vs demand{' '}
              {simResult.totalDemandKwh.toLocaleString()} kWh/d ({simResult.availabilityPct}% availability).
            </p>
          </div>
        </div>
      )}

      {/* Ruled 4-Cell Electrical Telemetry Strip */}
      <div className="rounded-[2px] border border-hairline bg-hairline grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px">
        <div className="bg-surface p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Total Daily Demand</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-ink tabular-nums">
            {simResult.totalDemandKwh.toLocaleString()}{' '}
            <span className="text-xs font-normal text-ink-muted">kWh</span>
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted">
            ~{simResult.kwhPerHouseholdDay} kWh/HH/d ({village.totalHouseholds.toLocaleString()} homes)
          </p>
        </div>

        <div className="bg-surface p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Solar Generation</p>
          <p className="mt-1.5 font-mono text-2xl font-semibold text-ok tabular-nums">
            {simResult.effectiveSolarKwh.toLocaleString()}{' '}
            <span className="text-xs font-normal text-ink-muted">kWh</span>
          </p>
          <p className="mt-1 font-mono text-[11px] text-olive">
            {simResult.renewableSharePct}% renewable share
          </p>
        </div>

        <div className="bg-surface p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Power Availability</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              simResult.availabilityPct < 85
                ? 'text-critical'
                : simResult.availabilityPct < 98
                  ? 'text-signal'
                  : 'text-ok'
            }`}
          >
            {simResult.availabilityPct}%
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted">
            Status: <span className="text-ink font-medium">{simResult.statusCategory}</span>
          </p>
        </div>

        <div className="bg-surface p-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">Peak Transformer Load</p>
          <p
            className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
              simResult.outageActive
                ? 'text-critical'
                : simResult.peakTransformerLoadPct >= 88
                  ? 'text-signal'
                  : 'text-ok'
            }`}
          >
            {simResult.outageActive ? 'OFFLINE' : `${simResult.peakTransformerLoadPct}%`}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted">
            {simResult.overloadedTransformers} unit(s) above 88% threshold
          </p>
        </div>
      </div>

      {/* Interactive 11kV Microgrid & Substation Schematic */}
      <section className="rounded-[2px] bg-surface border border-hairline p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 mb-4 border-b border-hairline">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-olive">
              SINGLE-LINE ELECTRICAL SCHEMATIC
            </p>
            <h2 className="font-display text-base font-bold text-ink">
              11kV Feeder + Solar Microgrid → Substations → Village Load
            </h2>
          </div>
          <span className={`font-mono text-xs font-semibold ${village.outageSimulated ? 'text-critical' : 'text-ok'}`}>
            {village.outageSimulated ? 'ISLANDED SOLAR BACKUP' : 'GRID SYNCHRONIZED · 50.0 Hz'}
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 920 170"
            className="w-full min-w-[680px] h-auto"
            role="img"
            aria-label="Village electricity grid and transformer schematic"
          >
            {/* Feeder lines to central busbar */}
            <line
              x1="195"
              y1="44"
              x2="310"
              y2="44"
              stroke={village.outageSimulated ? chartPalette.critical : chartPalette.blueprint}
              strokeWidth="2.5"
              strokeDasharray={village.outageSimulated ? '5 4' : undefined}
            />
            <line x1="195" y1="126" x2="310" y2="126" stroke={chartPalette.olive} strokeWidth="2.5" />
            {/* Vertical Main Busbar */}
            <line x1="310" y1="24" x2="310" y2="146" stroke={chartPalette.tooltipBorder} strokeWidth="4" />

            {/* Source 1: 11kV Utility Feeder */}
            <rect
              x="8"
              y="14"
              width="187"
              height="60"
              fill="none"
              stroke={village.outageSimulated ? chartPalette.critical : chartPalette.blueprint}
              strokeWidth="1.5"
            />
            <text x="18" y="33" fill={village.outageSimulated ? chartPalette.critical : chartPalette.blueprint} fontSize="10" fontFamily="IBM Plex Mono, monospace">
              11kV GRID FEEDER
            </text>
            <text x="18" y="57" fill={chartPalette.tooltipText} fontSize="16" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
              {village.outageSimulated ? '0 kWh (OFF)' : `${gridKwh.toLocaleString()} kWh`}
            </text>

            {/* Source 2: Solar Microgrid */}
            <rect x="8" y="96" width="187" height="60" fill="none" stroke={chartPalette.olive} strokeWidth="1.5" />
            <text x="18" y="115" fill={chartPalette.olive} fontSize="10" fontFamily="IBM Plex Mono, monospace">
              SOLAR PV MICROGRID
            </text>
            <text x="18" y="139" fill={chartPalette.tooltipText} fontSize="16" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
              {simResult.effectiveSolarKwh.toLocaleString()} kWh
            </text>

            {/* Transformers Stack */}
            {transformers.slice(0, 3).map((tx, idx) => {
              const y = 14 + idx * 52;
              const cy = y + 20;
              const txStroke = village.outageSimulated
                ? chartPalette.critical
                : tx.loadPct >= 88
                  ? chartPalette.signal
                  : chartPalette.olive;
              return (
                <g key={tx.id}>
                  <line x1="310" y1={cy} x2="395" y2={cy} stroke={txStroke} strokeWidth="2" />
                  <line x1="645" y1={cy} x2="725" y2={cy} stroke={txStroke} strokeWidth="2" />
                  <rect x="395" y={y} width="250" height="40" fill="none" stroke={txStroke} strokeWidth="1.4" />
                  <text x="406" y={y + 17} fill={chartPalette.axisText} fontSize="10" fontFamily="IBM Plex Mono, monospace">
                    {tx.code} · {tx.capacityKva} kVA · {tx.temperatureC}°C
                  </text>
                  <text x="406" y={y + 32} fill={chartPalette.tooltipText} fontSize="12" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
                    {village.outageSimulated ? 'OFFLINE' : `LOAD ${tx.loadPct}% · ${tx.status.toUpperCase()}`}
                  </text>
                </g>
              );
            })}

            {/* Right Load Collector Bus & Village Demand Box */}
            <line x1="725" y1="34" x2="725" y2="138" stroke={chartPalette.tooltipBorder} strokeWidth="3" />
            <line x1="725" y1="86" x2="758" y2="86" stroke={chartPalette.signal} strokeWidth="2.5" />
            <rect x="758" y="40" width="154" height="92" fill="none" stroke={chartPalette.signal} strokeWidth="1.5" />
            <text x="769" y="61" fill={chartPalette.signal} fontSize="10" fontFamily="IBM Plex Mono, monospace">
              VILLAGE LOAD
            </text>
            <text x="769" y="88" fill={chartPalette.tooltipText} fontSize="18" fontWeight="700" fontFamily="IBM Plex Mono, monospace">
              {simResult.totalDemandKwh.toLocaleString()}
            </text>
            <text x="769" y="106" fill={chartPalette.axisText} fontSize="10" fontFamily="IBM Plex Mono, monospace">
              kWh/day total
            </text>
            <text x="769" y="122" fill={chartPalette.axisText} fontSize="10" fontFamily="IBM Plex Mono, monospace">
              {simResult.availabilityPct}% met
            </text>
          </svg>
        </div>
      </section>

      {/* Main Grid: Controls + 24-Hour Load Profile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 rounded-[2px] bg-surface border border-hairline p-5 space-y-5">
          <div className="border-b border-hairline pb-3">
            <h2 className="font-display text-base font-bold text-ink">
              Supply &amp; Demand Calibration
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Adjust daily demand, solar output, and 11kV grid feed to evaluate stability.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-ink-secondary font-medium">Daily Electricity Demand</span>
                <span className="font-mono font-semibold text-signal">{demandKwh.toLocaleString()} kWh/d</span>
              </div>
              <input
                type="range"
                min={1500}
                max={6500}
                step={40}
                value={demandKwh}
                onChange={(e) => setDemandKwh(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-ink-secondary font-medium">Solar Microgrid + Rooftops</span>
                <span className="font-mono font-semibold text-ok">{solarKwh.toLocaleString()} kWh/d</span>
              </div>
              <input
                type="range"
                min={400}
                max={4200}
                step={40}
                value={solarKwh}
                onChange={(e) => setSolarKwh(Number(e.target.value))}
                className="w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-ink-secondary font-medium">11kV Grid Feeder Supply</span>
                <span className="font-mono font-semibold text-blueprint">{gridKwh.toLocaleString()} kWh/d</span>
              </div>
              <input
                type="range"
                min={400}
                max={4500}
                step={40}
                value={gridKwh}
                onChange={(e) => setGridKwh(Number(e.target.value))}
                className="w-full"
              />
            </div>
          </div>

          <div className="rounded-[2px] bg-surface-alt border border-hairline p-3.5 space-y-2 text-xs">
            <p className="font-mono text-[10px] uppercase tracking-wider font-semibold text-olive flex items-center gap-1.5">
              <Sun className="h-3.5 w-3.5 text-signal" /> Engineering Recommendations
            </p>
            {simResult.recommendations.map((rec, i) => (
              <p key={i} className="text-ink-secondary leading-relaxed">
                · {rec}
              </p>
            ))}
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveBaseline}
              className="inline-flex items-center gap-2 rounded-[2px] bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest hover:opacity-90 px-4 py-2 text-xs font-mono font-semibold disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Apply to Village Baseline'}
            </button>
            {savedNotice && (
              <span className="font-mono text-xs text-ok inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> Saved
              </span>
            )}
          </div>
        </section>

        <section className="lg:col-span-7 rounded-[2px] bg-surface border border-hairline p-5 flex flex-col">
          <div className="mb-4 border-b border-hairline pb-3">
            <h2 className="font-display text-base font-bold text-ink">
              24-Hour Load vs. Solar &amp; Grid Dispatch Curve
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Modeled village load profile (kW) across 3-hour dispatch intervals
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={simResult.hourlyProfile}>
                <CartesianGrid strokeDasharray="3 3" stroke={chartPalette.grid} />
                <XAxis dataKey="hour" stroke={chartPalette.axisText} fontSize={11} />
                <YAxis stroke={chartPalette.axisText} fontSize={11} unit=" kW" />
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
                <Area
                  type="monotone"
                  dataKey="demandKw"
                  name="Village Load (kW)"
                  stroke={chartPalette.signal}
                  fill={chartPalette.signal}
                  fillOpacity={0.18}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="solarKw"
                  name="Solar PV (kW)"
                  stroke={chartPalette.olive}
                  fill={chartPalette.olive}
                  fillOpacity={0.28}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="gridKw"
                  name="11kV Grid Feed (kW)"
                  stroke={chartPalette.blueprint}
                  fill={chartPalette.blueprint}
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
      <section className="rounded-[2px] bg-surface border border-hairline p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 mb-4 border-b border-hairline">
          <div>
            <h2 className="font-display text-base font-bold text-ink flex items-center gap-2">
              <Zap className="h-4 w-4 text-signal" /> Distribution Transformer Substations (SQLite Live)
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Monitor load factors, oil temperatures, and toggle load-balancing service status.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-hairline font-mono text-[11px] uppercase text-ink-muted">
                <th className="py-2.5 pr-4 font-medium">Unit</th>
                <th className="py-2.5 pr-4 font-medium">Zone</th>
                <th className="py-2.5 pr-4 font-medium">Capacity</th>
                <th className="py-2.5 pr-4 font-medium">Load %</th>
                <th className="py-2.5 pr-4 font-medium">Temp</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {transformers.map((tx) => (
                <tr key={tx.id} className="hover:bg-surface-alt">
                  <td className="py-3 pr-4">
                    <span className="font-mono text-blueprint font-semibold">{tx.code}</span>
                    <div className="text-ink font-semibold mt-0.5">{tx.name}</div>
                  </td>
                  <td className="py-3 pr-4 text-ink-secondary">{tx.zone}</td>
                  <td className="py-3 pr-4 font-mono text-ink">{tx.capacityKva} kVA</td>
                  <td className="py-3 pr-4 font-mono">
                    <span
                      className={
                        village.outageSimulated
                          ? 'text-ink-muted'
                          : tx.loadPct >= 88
                            ? 'text-signal font-semibold'
                            : 'text-ok font-semibold'
                      }
                    >
                      {village.outageSimulated ? '0%' : `${tx.loadPct}%`}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-mono text-ink-secondary">{tx.temperatureC}°C</td>
                  <td className="py-3 pr-4 font-mono">
                    <span
                      className={`font-semibold ${
                        village.outageSimulated
                          ? 'text-critical'
                          : tx.status === 'Overloaded' || tx.status === 'Fault'
                            ? 'text-signal'
                            : 'text-ok'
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
                      className="rounded-[2px] bg-surface-alt hover:border-signal-fill border border-hairline px-2.5 py-1 text-xs font-mono font-medium text-ink disabled:opacity-50"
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
