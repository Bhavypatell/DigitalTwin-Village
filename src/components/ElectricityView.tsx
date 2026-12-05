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
      {/* Editorial Masthead */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
            Electrical Systems · 11kV Distribution &amp; Solar PV Microgrid
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
            Energy Intelligence
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Monitor 11kV grid supply, village solar generation, transformer loading, and outage
            resilience.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {transformerAsset && (
            <button
              type="button"
              onClick={() => onInspectIn3D(transformerAsset.id)}
              className="inline-flex items-center gap-1.5 rounded-[2px] bg-surface border border-hairline hover:bg-stone px-3.5 py-2 text-xs font-medium text-ink transition-colors whitespace-nowrap"
            >
              <Box className="h-3.5 w-3.5 text-ink-secondary" /> View in 3D Village
            </button>
          )}
          <button
            type="button"
            data-testid="btn-electricity-outage-toggle"
            disabled={saving}
            onClick={handleToggleOutage}
            className={`inline-flex items-center gap-1.5 rounded-[2px] px-3.5 py-2 text-xs font-medium text-surface transition-colors whitespace-nowrap ${
              village.outageSimulated
                ? 'bg-arch-green hover:opacity-90'
                : 'bg-burgundy hover:bg-burgundy-hover'
            }`}
          >
            <PowerOff className="h-3.5 w-3.5" />
            {village.outageSimulated ? 'Restore Grid Power' : 'Simulate Power Outage'}
          </button>
        </div>
      </div>

      {/* Outage / Shortage Alert Banner */}
      {(simResult.outageActive || simResult.shortageKwh > 0) && (
        <div className="rounded-[2px] bg-critical/8 border border-critical/40 px-4 py-3 flex items-start gap-3">
          <AlertTriangle className="h-4 w-4 text-critical shrink-0 mt-0.5" />
          <div className="text-xs text-ink space-y-0.5">
            <p className="font-semibold text-critical">
              {simResult.outageActive
                ? 'Active 11kV Grid Outage — Solar Microgrid Supplying Backup'
                : `Electricity Shortfall: ${simResult.shortageKwh.toLocaleString()} kWh/day`}
            </p>
            <p className="font-mono text-[11px] text-ink-secondary tabular-nums">
              Available: {simResult.totalAvailableKwh.toLocaleString()} kWh/day vs. demand{' '}
              {simResult.totalDemandKwh.toLocaleString()} kWh/day ({simResult.availabilityPct}% coverage)
            </p>
          </div>
        </div>
      )}

      {/* Hairline-ruled 4-cell Electrical Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-hairline border border-hairline rounded-[2px]">
        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            Total Daily Demand
          </p>
          <p className="mt-1.5 font-display text-3xl font-semibold text-ink tabular-nums">
            {simResult.totalDemandKwh.toLocaleString()}{' '}
            <span className="font-mono text-xs font-normal text-ink-muted">kWh</span>
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
            ~{simResult.kwhPerHouseholdDay} kWh/home · {village.totalHouseholds.toLocaleString()} HH
          </p>
        </div>

        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            Solar Generation
          </p>
          <p className="mt-1.5 font-display text-3xl font-semibold text-arch-green tabular-nums">
            {simResult.effectiveSolarKwh.toLocaleString()}{' '}
            <span className="font-mono text-xs font-normal text-ink-muted">kWh</span>
          </p>
          <p className="mt-1 font-mono text-[11px] text-arch-green tabular-nums">
            {simResult.renewableSharePct}% renewable share
          </p>
        </div>

        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            Power Availability
          </p>
          <p
            className={`mt-1.5 font-display text-3xl font-semibold tabular-nums ${
              simResult.availabilityPct < 85
                ? 'text-critical'
                : simResult.availabilityPct < 98
                  ? 'text-warning'
                  : 'text-arch-green'
            }`}
          >
            {simResult.availabilityPct}%
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Status: <span className="text-ink font-medium">{simResult.statusCategory}</span>
          </p>
        </div>

        <div className="bg-surface p-5">
          <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
            Peak Transformer Load
          </p>
          <p
            className={`mt-1.5 font-display text-3xl font-semibold tabular-nums ${
              simResult.outageActive
                ? 'text-critical'
                : simResult.peakTransformerLoadPct >= 88
                  ? 'text-warning'
                  : 'text-arch-green'
            }`}
          >
            {simResult.outageActive ? 'Offline' : `${simResult.peakTransformerLoadPct}%`}
          </p>
          <p className="mt-1 font-mono text-[11px] text-ink-muted tabular-nums">
            {simResult.overloadedTransformers} unit(s) &ge; 88% threshold
          </p>
        </div>
      </div>

      {/* Engineering Power Distribution Schematic */}
      <section className="rounded-[2px] bg-surface border border-hairline p-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 pb-3.5 mb-5 border-b border-hairline">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
              Schematic 02 — Single-Line Distribution
            </p>
            <h2 className="font-display text-lg font-semibold text-ink">
              Village Power Supply &amp; Distribution Network
            </h2>
          </div>
          <span
            className={`font-mono text-xs font-semibold uppercase ${
              village.outageSimulated ? 'text-critical' : 'text-arch-green'
            }`}
          >
            {village.outageSimulated ? 'Solar Backup Mode' : 'Grid Synchronized · 50 Hz'}
          </span>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox="0 0 920 170"
            className="w-full min-w-[680px] h-auto"
            role="img"
            aria-label="Village electricity grid and transformer diagram"
          >
            <line
              x1="195"
              y1="44"
              x2="310"
              y2="44"
              stroke={village.outageSimulated ? chartPalette.critical : chartPalette.blueprint}
              strokeWidth="2"
              strokeDasharray={village.outageSimulated ? '5 4' : undefined}
            />
            <line x1="195" y1="126" x2="310" y2="126" stroke={chartPalette.accent} strokeWidth="2" />
            <line x1="310" y1="24" x2="310" y2="146" stroke={chartPalette.borderStrong} strokeWidth="3.5" />

            {/* Source 1: 11kV Utility Feeder */}
            <rect
              x="8"
              y="14"
              width="187"
              height="60"
              rx="2"
              fill={chartPalette.surface}
              stroke={village.outageSimulated ? chartPalette.critical : chartPalette.blueprint}
              strokeWidth="1.3"
            />
            <text
              x="20"
              y="34"
              fill={village.outageSimulated ? chartPalette.critical : chartPalette.blueprint}
              fontSize="10"
              fontWeight="600"
              fontFamily="IBM Plex Mono, monospace"
            >
              11KV GRID FEEDER
            </text>
            <text x="20" y="57" fill={chartPalette.ink} fontSize="16" fontWeight="600" fontFamily="Manrope, sans-serif">
              {village.outageSimulated ? '0 kWh (Offline)' : `${gridKwh.toLocaleString()} kWh`}
            </text>

            {/* Source 2: Solar Microgrid */}
            <rect x="8" y="96" width="187" height="60" rx="2" fill={chartPalette.surface} stroke={chartPalette.accent} strokeWidth="1.3" />
            <text x="20" y="116" fill={chartPalette.accent} fontSize="10" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
              SOLAR PV MICROGRID
            </text>
            <text x="20" y="139" fill={chartPalette.ink} fontSize="16" fontWeight="600" fontFamily="Manrope, sans-serif">
              {simResult.effectiveSolarKwh.toLocaleString()} kWh
            </text>

            {/* Transformers Stack */}
            {transformers.slice(0, 3).map((tx, idx) => {
              const y = 14 + idx * 52;
              const cy = y + 20;
              const txStroke = village.outageSimulated
                ? chartPalette.critical
                : tx.loadPct >= 88
                  ? chartPalette.warning
                  : chartPalette.ok;
              return (
                <g key={tx.id}>
                  <line x1="310" y1={cy} x2="395" y2={cy} stroke={txStroke} strokeWidth="1.8" />
                  <line x1="645" y1={cy} x2="725" y2={cy} stroke={txStroke} strokeWidth="1.8" />
                  <rect x="395" y={y} width="250" height="40" rx="2" fill={chartPalette.surfaceAlt} stroke={txStroke} strokeWidth="1.2" />
                  <text x="408" y={y + 16} fill={chartPalette.inkSecondary} fontSize="10" fontFamily="IBM Plex Mono, monospace">
                    {tx.code} · {tx.capacityKva} kVA · {tx.temperatureC}°C
                  </text>
                  <text x="408" y={y + 32} fill={chartPalette.ink} fontSize="11.5" fontWeight="600" fontFamily="Inter, sans-serif">
                    {village.outageSimulated ? 'Offline' : `Load ${tx.loadPct}% · ${tx.status}`}
                  </text>
                </g>
              );
            })}

            {/* Right Load Collector Bus & Village Demand */}
            <line x1="725" y1="34" x2="725" y2="138" stroke={chartPalette.borderStrong} strokeWidth="3" />
            <line x1="725" y1="86" x2="758" y2="86" stroke={chartPalette.earth} strokeWidth="2" />
            <rect x="758" y="40" width="154" height="92" rx="2" fill={chartPalette.surface} stroke={chartPalette.earth} strokeWidth="1.3" />
            <text x="770" y="60" fill={chartPalette.earth} fontSize="10" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
              VILLAGE LOAD
            </text>
            <text x="770" y="88" fill={chartPalette.ink} fontSize="19" fontWeight="600" fontFamily="Manrope, sans-serif">
              {simResult.totalDemandKwh.toLocaleString()}
            </text>
            <text x="770" y="106" fill={chartPalette.inkMuted} fontSize="10.5" fontFamily="IBM Plex Mono, monospace">
              kWh/day total
            </text>
            <text x="770" y="122" fill={chartPalette.ok} fontSize="10.5" fontWeight="600" fontFamily="IBM Plex Mono, monospace">
              {simResult.availabilityPct}% met
            </text>
          </svg>
        </div>
      </section>

      {/* Controls + 24-Hour Load Profile */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-[2px] bg-surface border border-hairline p-6 space-y-5">
          <div className="border-b border-hairline pb-3.5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
              Dispatch Controls
            </p>
            <h2 className="font-display text-lg font-semibold text-ink">
              Supply &amp; Demand Controls
            </h2>
          </div>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-ink-secondary font-medium">Daily Electricity Demand</span>
                <span className="font-mono font-semibold text-burgundy tabular-nums">
                  {demandKwh.toLocaleString()} kWh/d
                </span>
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
                <span className="text-ink-secondary font-medium">Solar Plant &amp; Rooftops</span>
                <span className="font-mono font-semibold text-arch-green tabular-nums">
                  {solarKwh.toLocaleString()} kWh/d
                </span>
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
                <span className="text-ink-secondary font-medium">11kV Grid Supply</span>
                <span className="font-mono font-semibold text-blueprint tabular-nums">
                  {gridKwh.toLocaleString()} kWh/d
                </span>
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

          <div className="rounded-[2px] bg-stone/50 border border-hairline p-4 space-y-2 text-xs">
            <p className="font-mono text-[10px] uppercase tracking-[0.1em] font-semibold text-ink flex items-center gap-1.5">
              <Sun className="h-3.5 w-3.5 text-burgundy" /> Grid Recommendations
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
              className="inline-flex items-center gap-2 rounded-[2px] bg-ink hover:bg-ink-secondary text-surface px-4 py-2 text-xs font-medium disabled:opacity-50 transition-colors"
            >
              <Save className="h-3.5 w-3.5" /> {saving ? 'Saving...' : 'Save as Baseline'}
            </button>
            {savedNotice && (
              <span className="font-mono text-[11px] font-medium text-arch-green inline-flex items-center gap-1">
                <CheckCircle2 className="h-3.5 w-3.5" /> Saved
              </span>
            )}
          </div>
        </section>

        <section className="lg:col-span-7 rounded-[2px] bg-surface border border-hairline p-6 flex flex-col">
          <div className="mb-4 border-b border-hairline pb-3.5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
              Fig. 02 — Diurnal Load Curve
            </p>
            <h2 className="font-display text-lg font-semibold text-ink">
              24-Hour Load vs. Solar &amp; Grid Supply
            </h2>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={simResult.hourlyProfile}>
                <CartesianGrid strokeDasharray="2 3" stroke={chartPalette.grid} vertical={false} />
                <XAxis
                  dataKey="hour"
                  stroke={chartPalette.axisText}
                  fontSize={11}
                  tickLine={false}
                  style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                />
                <YAxis
                  stroke={chartPalette.axisText}
                  fontSize={11}
                  unit=" kW"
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
                <Area
                  type="monotone"
                  dataKey="demandKw"
                  name="Village Load (kW)"
                  stroke={chartPalette.burgundy}
                  fill={chartPalette.burgundy}
                  fillOpacity={0.08}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="solarKw"
                  name="Solar PV (kW)"
                  stroke={chartPalette.archGreen}
                  fill={chartPalette.archGreen}
                  fillOpacity={0.12}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="gridKw"
                  name="11kV Grid Supply (kW)"
                  stroke={chartPalette.blueprint}
                  fill={chartPalette.blueprint}
                  fillOpacity={0.09}
                  strokeWidth={2}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Distribution Transformers Monitoring Table */}
      <section className="rounded-[2px] bg-surface border border-hairline p-6">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2 pb-3.5 mb-4 border-b border-hairline">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
              Substation Register
            </p>
            <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
              <Zap className="h-4 w-4 text-burgundy" /> Distribution Transformers
            </h2>
          </div>
          <span className="font-mono text-[11px] text-ink-muted">
            {transformers.length} UNITS MONITORED
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-hairline font-mono text-[10px] uppercase tracking-[0.1em] text-ink-muted">
                <th className="py-2.5 pr-4 font-medium">Transformer</th>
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
                <tr key={tx.id} className="hover:bg-stone/40">
                  <td className="py-3 pr-4">
                    <span className="font-mono text-[11px] text-burgundy font-semibold">
                      {tx.code}
                    </span>
                    <div className="text-ink font-medium mt-0.5">{tx.name}</div>
                  </td>
                  <td className="py-3 pr-4 text-ink-secondary">{tx.zone}</td>
                  <td className="py-3 pr-4 font-mono tabular-nums text-ink">
                    {tx.capacityKva} kVA
                  </td>
                  <td className="py-3 pr-4 font-mono tabular-nums">
                    <span
                      className={
                        village.outageSimulated
                          ? 'text-ink-muted'
                          : tx.loadPct >= 88
                            ? 'text-warning font-semibold'
                            : 'text-arch-green font-semibold'
                      }
                    >
                      {village.outageSimulated ? '0%' : `${tx.loadPct}%`}
                    </span>
                  </td>
                  <td className="py-3 pr-4 font-mono tabular-nums text-ink-secondary">
                    {tx.temperatureC}°C
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`font-semibold ${
                        village.outageSimulated
                          ? 'text-critical'
                          : tx.status === 'Overloaded' || tx.status === 'Fault'
                            ? 'text-warning'
                            : 'text-arch-green'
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
                      className="rounded-[2px] bg-stone hover:bg-surface-hover border border-hairline px-2.5 py-1 text-xs font-medium text-ink disabled:opacity-50"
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
