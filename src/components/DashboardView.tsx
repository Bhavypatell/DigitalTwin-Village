import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Box,
  Check,
  CheckCircle2,
  Droplets,
  MapPin,
  PowerOff,
  SlidersHorizontal,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  buildRecentActivities,
  computeVillageKPIs,
  formatInr,
} from '../lib/simulation';
import { useTheme } from '../lib/theme';
import type {
  AlertStatus,
  NavSection,
  VillageSnapshot,
} from '../lib/types';

interface DashboardViewProps {
  snapshot: VillageSnapshot;
  connectionStatus?: 'Connected' | 'Reconnecting' | 'Offline';
  syncVersion?: number;
  onNavigate: (section: NavSection) => void;
  onInspectAssetIn3D: (assetId: number) => void;
  onUpdateAlertStatus: (id: number, status: AlertStatus) => Promise<void>;
}

export function DashboardView({
  snapshot,
  connectionStatus = 'Connected',
  syncVersion = 1,
  onNavigate,
  onInspectAssetIn3D,
  onUpdateAlertStatus,
}: DashboardViewProps) {
  const { chartPalette } = useTheme();
  const { village, infrastructure, developmentProjects, alerts, transformers } = snapshot;
  const [alertFilter, setAlertFilter] = useState<'active' | 'all'>('active');
  const [updatingAlertId, setUpdatingAlertId] = useState<number | null>(null);

  const kpis = computeVillageKPIs(snapshot);
  const { waterSim, elecSim, wasteSim, storage } = kpis;

  const waterForecastChart = waterSim.forecasts.map((f) => ({
    year: String(f.year),
    demandKl: Number((f.netDemandLpd / 1000).toFixed(1)),
    supplyKl: Number((f.effectiveSupplyLpd / 1000).toFixed(1)),
    shortageKl: Number((f.shortageLpd / 1000).toFixed(1)),
  }));

  const categoryHealthMap = new Map<string, { sum: number; count: number }>();
  for (const item of infrastructure) {
    const entry = categoryHealthMap.get(item.category) ?? { sum: 0, count: 0 };
    entry.sum += item.conditionScore;
    entry.count += 1;
    categoryHealthMap.set(item.category, entry);
  }
  const sectorHealthData = Array.from(categoryHealthMap.entries())
    .map(([category, d]) => ({
      sector: category.charAt(0).toUpperCase() + category.slice(1),
      score: Math.round(d.sum / d.count),
    }))
    .sort((a, b) => a.score - b.score);

  const visibleAlerts =
    alertFilter === 'active'
      ? alerts.filter((a) => a.status !== 'Resolved')
      : alerts;

  const recentActivity = buildRecentActivities(snapshot);

  const latestTimestamp =
    [...infrastructure.map((a) => a.updatedAt), ...alerts.map((a) => a.updatedAt)]
      .filter(Boolean)
      .sort()
      .at(-1) ?? null;

  const lastUpdatedLabel = latestTimestamp
    ? new Date(latestTimestamp).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      })
    : 'Live';

  const handleAlertAction = async (id: number, status: AlertStatus) => {
    setUpdatingAlertId(id);
    try {
      await onUpdateAlertStatus(id, status);
    } finally {
      setUpdatingAlertId(null);
    }
  };

  const primaryAssetFor3D =
    infrastructure.find((a) => a.condition === 'Critical')?.id ??
    infrastructure.find((a) => a.code === 'WATER-TANK-001')?.id ??
    infrastructure[0]?.id;

  const districtDisplay = village.district.toLowerCase().includes('district')
    ? village.district
    : `${village.district} District`;

  const waterTone =
    kpis.waterAvailabilityPct < 85 || kpis.waterDisruptedAssetsCount > 0
      ? { text: 'text-critical', bar: 'bg-critical' }
      : kpis.waterAvailabilityPct < 98
        ? { text: 'text-warning', bar: 'bg-warning' }
        : { text: 'text-blueprint', bar: 'bg-blueprint' };

  const electricityTone =
    village.outageSimulated || kpis.electricityAvailabilityPct < 85
      ? { text: 'text-critical', bar: 'bg-critical' }
      : kpis.electricityAvailabilityPct < 98
        ? { text: 'text-warning', bar: 'bg-warning' }
        : { text: 'text-arch-green', bar: 'bg-arch-green' };

  const infraTone =
    kpis.infrastructureHealthScore < 72
      ? { text: 'text-warning', bar: 'bg-warning' }
      : { text: 'text-ink', bar: 'bg-arch-green' };

  const wasteTone =
    kpis.wastePerformancePct < 65
      ? { text: 'text-warning', bar: 'bg-warning' }
      : { text: 'text-ink', bar: 'bg-arch-green' };

  return (
    <div className="space-y-8">
      {/* Editorial Masthead — Village Intelligence */}
      <section className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between border-b border-hairline pb-6">
        <div className="space-y-2.5 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono uppercase tracking-[0.14em] text-ink-muted">
            <span className="text-accent font-medium">Village / Resource Intelligence</span>
            <span className="text-hairline-strong">/</span>
            <span>{village.name}</span>
            <span className="text-hairline-strong">/</span>
            <span>
              {districtDisplay}, {village.state}
            </span>
            {village.isDemoData && (
              <>
                <span className="text-hairline-strong">/</span>
                <span className="text-earth">Demo Dataset</span>
              </>
            )}
          </div>

          <h1 className="font-serif text-3xl sm:text-4xl font-normal tracking-tight text-ink leading-[1.12]">
            Village Intelligence
          </h1>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
            <span>A unified view of infrastructure, resources and sustainable development.</span>
            <span className="font-mono text-[11px] text-ink-muted tabular-nums">
              {village.latitude.toFixed(4)}°N, {village.longitude.toFixed(4)}°E · SYNC{' '}
              {connectionStatus.toUpperCase()} · REV {syncVersion} · {lastUpdatedLabel}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('village3d')}
            className="inline-flex items-center gap-2 rounded-[2px] bg-accent text-accent-ink hover:bg-accent-hover px-4 py-2.5 text-xs font-medium transition-colors whitespace-nowrap"
          >
            <Box className="h-3.5 w-3.5" />
            Open 3D Village
          </button>
          <button
            type="button"
            onClick={() => onNavigate('simulator')}
            className="inline-flex items-center gap-2 rounded-[2px] bg-surface border border-hairline hover:border-hairline-strong px-4 py-2.5 text-xs font-medium text-ink transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-ink-secondary" />
            Run Simulations
          </button>
        </div>
      </section>

      {/* Active Simulation / Outage Notice Strips */}
      {(village.outageSimulated || kpis.isWaterSimulated) && (
        <div className="flex flex-wrap gap-3">
          {village.outageSimulated && (
            <div className="flex-1 min-w-[260px] rounded-[2px] border border-critical/45 bg-critical/8 px-4 py-3 text-xs text-critical flex items-center gap-2.5">
              <PowerOff className="h-4 w-4 shrink-0" />
              <span>
                <strong className="font-semibold">Power outage simulation active:</strong> Solar
                microgrid is supplying essential village backup.
              </span>
            </div>
          )}
          {kpis.isWaterSimulated && (
            <div
              data-testid="dashboard-water-sim-badge"
              className="flex-1 min-w-[260px] rounded-[2px] border border-burgundy/45 bg-burgundy/8 px-4 py-3 text-xs text-burgundy flex items-center gap-2.5"
            >
              <Droplets className="h-4 w-4 shrink-0" />
              <span>
                <strong className="font-semibold">Water simulation active:</strong>{' '}
                {kpis.activeWaterSimulationLabel}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Asymmetric Editorial Data Ledger */}
      <section
        aria-label="Village summary metrics"
        className="grid grid-cols-1 lg:grid-cols-12 border border-hairline bg-surface rounded-[2px]"
      >
        {/* Left Lead Column: Village Development Index & Demographics */}
        <div className="lg:col-span-5 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-hairline">
          <div data-testid="kpi-dev-score" className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-mono uppercase tracking-[0.12em] text-ink-muted">
                Development Progress Index
              </p>
              <span className="font-mono text-[11px] text-arch-green tabular-nums">
                {kpis.activeProjectsCount} ACTIVE WORKS
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <p className="font-display text-5xl font-semibold text-ink tabular-nums leading-none">
                {kpis.developmentScore}
              </p>
              <span className="font-mono text-sm text-ink-muted">/ 100</span>
            </div>

            <div className="space-y-2">
              <div className="h-1.5 w-full bg-stone overflow-hidden">
                <div
                  className="h-full bg-arch-green transition-all"
                  style={{ width: `${Math.max(0, Math.min(100, kpis.developmentScore))}%` }}
                />
              </div>
              <p className="text-xs text-ink-secondary leading-relaxed">
                Composite index combining infrastructure health, water reliability, power
                availability, waste diversion, and capital project completion.
              </p>
            </div>
          </div>

          {/* Hairline-divided Demographics Band */}
          <div className="grid grid-cols-2 border-t border-hairline bg-stone/40 divide-x divide-hairline">
            <div data-testid="kpi-population" className="p-5 space-y-1">
              <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-ink-muted">
                Total Population
              </p>
              <p className="font-display text-2xl font-semibold text-ink tabular-nums">
                {kpis.totalPopulation.toLocaleString('en-IN')}
              </p>
              <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                +{village.annualGrowthRatePct}%/yr · {village.areaSqKm} km²
              </p>
            </div>

            <div data-testid="kpi-total-households" className="p-5 space-y-1">
              <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-ink-muted">
                Households
              </p>
              <p className="font-display text-2xl font-semibold text-ink tabular-nums">
                {kpis.totalHouseholds.toLocaleString('en-IN')}
              </p>
              <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                {kpis.housesCount} mapped · {snapshot.households.length} wards
              </p>
            </div>
          </div>
        </div>

        {/* Right Structured Utility & Asset Ledger */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-px bg-hairline">
          {/* Water Availability */}
          <div
            data-testid="kpi-water-availability"
            className="bg-surface p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-ink-muted">
                {kpis.isWaterSimulated ? 'Water Availability (Sim)' : 'Water Availability'}
              </p>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                ESR {kpis.waterStoragePct}%
              </span>
            </div>
            <p className={`font-display text-3xl font-semibold tabular-nums leading-none ${waterTone.text}`}>
              {kpis.waterAvailabilityPct}%
            </p>
            <div className="space-y-1.5">
              <div className="h-1 w-full bg-stone overflow-hidden">
                <div
                  className={`h-full ${waterTone.bar}`}
                  style={{ width: `${Math.max(0, Math.min(100, kpis.waterAvailabilityPct))}%` }}
                />
              </div>
              <p className="text-xs text-ink-muted leading-snug">
                {kpis.waterDisruptedAssetsCount > 0
                  ? `${kpis.waterDisruptedAssetsCount} asset(s) water disrupted`
                  : kpis.dailyWaterShortageLpd > 0
                    ? `Deficit ${(kpis.dailyWaterShortageLpd / 1000).toFixed(1)} kL/day`
                    : `Surplus ${(waterSim.dailySurplusLpd / 1000).toFixed(1)} kL/day`}
              </p>
            </div>
          </div>

          {/* Electricity Availability */}
          <div
            data-testid="kpi-electricity-availability"
            className="bg-surface p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-ink-muted">
                Electricity Availability
              </p>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                SOLAR {elecSim.renewableSharePct}%
              </span>
            </div>
            <p
              className={`font-display text-3xl font-semibold tabular-nums leading-none ${electricityTone.text}`}
            >
              {kpis.electricityAvailabilityPct}%
            </p>
            <div className="space-y-1.5">
              <div className="h-1 w-full bg-stone overflow-hidden">
                <div
                  className={`h-full ${electricityTone.bar}`}
                  style={{
                    width: `${Math.max(0, Math.min(100, kpis.electricityAvailabilityPct))}%`,
                  }}
                />
              </div>
              <p className="text-xs text-ink-muted leading-snug">
                {kpis.electricityDisruptedAssetsCount > 0
                  ? `${kpis.electricityDisruptedAssetsCount} asset(s) power disrupted`
                  : village.outageSimulated
                    ? `Grid outage · Solar ${elecSim.effectiveSolarKwh} kWh`
                    : `${elecSim.totalDemandKwh.toLocaleString('en-IN')} kWh/day demand`}
              </p>
            </div>
          </div>

          {/* Infrastructure Condition */}
          <div
            data-testid="kpi-total-infrastructure"
            className="bg-surface p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-ink-muted">
                Infrastructure Condition
              </p>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                {kpis.totalInfrastructureCount} ASSETS
              </span>
            </div>
            <p className={`font-display text-3xl font-semibold tabular-nums leading-none ${infraTone.text}`}>
              {kpis.infrastructureHealthScore}%
            </p>
            <div className="space-y-1.5">
              <div className="h-1 w-full bg-stone overflow-hidden">
                <div
                  className={`h-full ${infraTone.bar}`}
                  style={{ width: `${Math.max(0, Math.min(100, kpis.infrastructureHealthScore))}%` }}
                />
              </div>
              <p className="text-xs text-ink-muted leading-snug">
                {kpis.criticalInfrastructureCount} critical · {kpis.totalInfrastructureCount} registered in SQLite
              </p>
            </div>
          </div>

          {/* Waste Recovery */}
          <div
            data-testid="kpi-waste"
            className="bg-surface p-5 flex flex-col justify-between gap-3"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-mono uppercase tracking-[0.1em] text-ink-muted">
                Waste Recovery
              </p>
              <span className="font-mono text-[11px] text-ink-muted tabular-nums">
                {kpis.wasteDiversionPct}% DIVERTED
              </span>
            </div>
            <p className={`font-display text-3xl font-semibold tabular-nums leading-none ${wasteTone.text}`}>
              {kpis.wastePerformancePct}
              <span className="font-mono text-sm font-normal text-ink-muted ml-1">/100</span>
            </p>
            <div className="space-y-1.5">
              <div className="h-1 w-full bg-stone overflow-hidden">
                <div
                  className={`h-full ${wasteTone.bar}`}
                  style={{ width: `${Math.max(0, Math.min(100, kpis.wastePerformancePct))}%` }}
                />
              </div>
              <p className="text-xs text-ink-muted leading-snug">
                {wasteSim.totalDailyWasteKg.toLocaleString('en-IN')} kg/day collected across wards
              </p>
            </div>
          </div>

          {/* Active Alerts Summary Strip */}
          <div
            data-testid="kpi-open-alerts"
            className="sm:col-span-2 bg-stone/40 px-5 py-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-baseline gap-3">
              <span className="text-[11px] font-mono uppercase tracking-[0.1em] text-ink-muted">
                Active Alerts
              </span>
              <span
                className={`font-display text-2xl font-semibold tabular-nums ${
                  kpis.openCriticalAlertsCount > 0 ? 'text-critical' : 'text-arch-green'
                }`}
              >
                {kpis.openAlertsCount}
              </span>
              <span className="text-xs text-ink-secondary">
                {kpis.openCriticalAlertsCount > 0
                  ? `${kpis.openCriticalAlertsCount} critical advisory requiring field action`
                  : 'All monitored village systems operating within normal bounds'}
              </span>
            </div>
            {primaryAssetFor3D && (
              <button
                type="button"
                onClick={() => onInspectAssetIn3D(primaryAssetFor3D)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-burgundy hover:underline whitespace-nowrap"
              >
                Inspect in 3D <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Analytical Plates: Water Outlook & Sector Health */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 rounded-[2px] bg-surface border border-hairline p-6">
          <div className="flex items-start justify-between gap-4 border-b border-hairline pb-4 mb-5">
            <div className="min-w-0">
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink-muted mb-1">
                Fig. 01 — Hydrological Projection
              </p>
              <h2 className="font-display text-lg font-semibold text-ink">
                Water Demand vs. Effective Supply
              </h2>
              <p className="font-mono text-[11px] text-ink-muted mt-1 tabular-nums">
                20-YEAR HORIZON · {(village.dailyWaterSupplyLiters / 1000).toFixed(0)} kL/DAY GROSS ·{' '}
                {village.distributionLossPct}% LOSS
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('water')}
              className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-burgundy hover:underline whitespace-nowrap"
            >
              Water Management <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={waterForecastChart}
                margin={{ top: 8, right: 12, left: 4, bottom: 0 }}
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
                  width={58}
                  tickFormatter={(v) => `${v} kL`}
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
                  dataKey="demandKl"
                  name="Net Demand (kL/day)"
                  stroke={chartPalette.burgundy}
                  strokeWidth={2}
                  fill={chartPalette.burgundy}
                  fillOpacity={0.08}
                />
                <Area
                  type="monotone"
                  dataKey="supplyKl"
                  name="Effective Supply (kL/day)"
                  stroke={chartPalette.blueprint}
                  strokeWidth={2}
                  fill={chartPalette.blueprint}
                  fillOpacity={0.08}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 rounded-[2px] bg-surface border border-hairline p-6">
          <div className="flex items-start justify-between gap-2 border-b border-hairline pb-4 mb-5">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink-muted mb-1">
                Fig. 02 — Structural Audit
              </p>
              <h2 className="font-display text-lg font-semibold text-ink">
                Infrastructure Condition by Sector
              </h2>
              <p className="text-xs text-ink-muted mt-1">
                Mean structural condition score (0–100) across active assets
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('infrastructure')}
              className="inline-flex items-center gap-1 text-xs font-medium text-burgundy hover:underline whitespace-nowrap"
            >
              All Assets <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={sectorHealthData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 6, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="2 3" stroke={chartPalette.grid} horizontal={false} />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  stroke={chartPalette.axisText}
                  fontSize={11}
                  tickLine={false}
                  style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                />
                <YAxis
                  type="category"
                  dataKey="sector"
                  stroke={chartPalette.axisText}
                  fontSize={11}
                  width={84}
                  tickLine={false}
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
                <Bar dataKey="score" name="Condition Score" radius={[0, 1, 1, 0]} barSize={14}>
                  {sectorHealthData.map((entry) => (
                    <Cell
                      key={entry.sector}
                      fill={
                        entry.score < 55
                          ? chartPalette.critical
                          : entry.score < 75
                            ? chartPalette.warning
                            : chartPalette.archGreen
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Field Advisories & Utility Reserves / Development Works */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 rounded-[2px] bg-surface border border-hairline p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-hairline pb-4 mb-4">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink-muted mb-1">
                Field Dispatch Ledger
              </p>
              <h2 className="font-display text-lg font-semibold text-ink">
                Active Alerts &amp; Advisories
              </h2>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="flex items-center border border-hairline rounded-[2px] bg-stone/50 p-0.5">
                <button
                  type="button"
                  onClick={() => setAlertFilter('active')}
                  className={`rounded-[2px] px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    alertFilter === 'active'
                      ? 'bg-surface text-ink border border-hairline'
                      : 'text-ink-muted hover:text-ink border border-transparent'
                  }`}
                >
                  Active ({kpis.openAlertsCount})
                </button>
                <button
                  type="button"
                  onClick={() => setAlertFilter('all')}
                  className={`rounded-[2px] px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    alertFilter === 'all'
                      ? 'bg-surface text-ink border border-hairline'
                      : 'text-ink-muted hover:text-ink border border-transparent'
                  }`}
                >
                  All ({alerts.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('alerts')}
                className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline whitespace-nowrap"
              >
                All Alerts <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {visibleAlerts.length === 0 ? (
            <div className="flex items-center gap-2.5 py-8 text-sm text-arch-green">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>All alerts in this view are resolved. Village operations are on track.</span>
            </div>
          ) : (
            <div className="divide-y divide-hairline">
              {visibleAlerts.slice(0, 6).map((alert) => {
                const isBusy = updatingAlertId === alert.id;
                const sevColor =
                  alert.severity === 'Critical'
                    ? 'text-critical'
                    : alert.severity === 'Warning'
                      ? 'text-warning'
                      : 'text-blueprint';
                return (
                  <div
                    key={alert.id}
                    data-testid={`alert-item-${alert.code}`}
                    className="py-4 first:pt-1 last:pb-0 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                        <AlertTriangle className={`h-3.5 w-3.5 shrink-0 ${sevColor}`} />
                        <span className={`font-semibold uppercase ${sevColor}`}>
                          {alert.severity}
                        </span>
                        <span className="text-hairline-strong">/</span>
                        <span className="text-ink-secondary">{alert.category}</span>
                        {alert.relatedAssetCode && (
                          <>
                            <span className="text-hairline-strong">/</span>
                            <span className="text-burgundy">{alert.relatedAssetCode}</span>
                          </>
                        )}
                        <span className="text-hairline-strong">/</span>
                        <span className="text-ink-muted uppercase">{alert.status}</span>
                      </div>
                      <p className="text-sm font-medium text-ink">{alert.title}</p>
                      <p className="text-xs text-ink-muted leading-relaxed">{alert.detail}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {alert.relatedAssetId && (
                        <button
                          type="button"
                          onClick={() => onInspectAssetIn3D(alert.relatedAssetId!)}
                          className="rounded-[2px] bg-stone hover:bg-surface-hover border border-hairline px-2.5 py-1.5 text-xs font-medium text-ink transition-colors whitespace-nowrap"
                        >
                          Inspect 3D
                        </button>
                      )}
                      {alert.status === 'Open' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAlertAction(alert.id, 'Acknowledged')}
                          className="rounded-[2px] border border-hairline bg-surface hover:bg-stone px-2.5 py-1.5 text-xs font-medium text-ink-secondary disabled:opacity-50 whitespace-nowrap"
                        >
                          Acknowledge
                        </button>
                      )}
                      {alert.status !== 'Resolved' ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAlertAction(alert.id, 'Resolved')}
                          className="inline-flex items-center gap-1 rounded-[2px] border border-arch-green/40 bg-arch-green/10 hover:bg-arch-green/18 px-2.5 py-1.5 text-xs font-medium text-arch-green disabled:opacity-50 whitespace-nowrap"
                        >
                          <Check className="h-3.5 w-3.5" />
                          Resolve
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAlertAction(alert.id, 'Open')}
                          className="rounded-[2px] border border-hairline bg-surface hover:bg-stone px-2.5 py-1.5 text-xs text-ink-muted disabled:opacity-50 whitespace-nowrap"
                        >
                          Reopen
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Right Column: Utility Reserves & Development Projects */}
        <div className="xl:col-span-5 space-y-6">
          <div className="rounded-[2px] bg-surface border border-hairline p-6 space-y-5">
            <div className="flex items-end justify-between border-b border-hairline pb-3.5">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink-muted mb-1">
                  Live Telemetry
                </p>
                <h2 className="font-display text-lg font-semibold text-ink">
                  Utility Reserves &amp; Load
                </h2>
              </div>
              {primaryAssetFor3D && (
                <button
                  type="button"
                  onClick={() => onInspectAssetIn3D(primaryAssetFor3D)}
                  className="text-xs font-medium text-burgundy hover:underline inline-flex items-center gap-1"
                >
                  Inspect Critical <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="space-y-4 text-xs">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-ink-secondary font-medium">Overhead Water Tank (ESR)</span>
                  <span className="font-mono text-[11px] text-ink tabular-nums">
                    {storage.storageFillPct}% · {(storage.currentStorageLiters / 1000).toFixed(0)}/
                    {(storage.capacityLiters / 1000).toFixed(0)} kL
                  </span>
                </div>
                <div className="h-1.5 w-full bg-stone overflow-hidden">
                  <div
                    className={`h-full ${storage.storageFillPct < 45 ? 'bg-critical' : 'bg-blueprint'}`}
                    style={{ width: `${Math.min(100, storage.storageFillPct)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-ink-secondary font-medium">Peak Substation Load</span>
                  <span className="font-mono text-[11px] text-ink tabular-nums">
                    {village.outageSimulated ? 'OFFLINE' : `${elecSim.peakTransformerLoadPct}%`} ·{' '}
                    {transformers.length} TX
                  </span>
                </div>
                <div className="h-1.5 w-full bg-stone overflow-hidden">
                  <div
                    className={`h-full ${
                      village.outageSimulated || elecSim.peakTransformerLoadPct >= 88
                        ? 'bg-critical'
                        : 'bg-warning'
                    }`}
                    style={{
                      width: `${village.outageSimulated ? 100 : Math.min(100, elecSim.peakTransformerLoadPct)}%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-ink-secondary font-medium">Waste Composted &amp; Recycled</span>
                  <span className="font-mono text-[11px] text-ink tabular-nums">
                    {wasteSim.diversionRatePct}% · {wasteSim.totalDailyWasteKg} kg/day
                  </span>
                </div>
                <div className="h-1.5 w-full bg-stone overflow-hidden">
                  <div
                    className="h-full bg-arch-green"
                    style={{ width: `${Math.min(100, wasteSim.diversionRatePct)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-[2px] bg-surface border border-hairline p-6">
            <div className="flex items-end justify-between border-b border-hairline pb-3.5 mb-4">
              <div>
                <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink-muted mb-1">
                  Capital Schedule
                </p>
                <h2 className="font-display text-lg font-semibold text-ink">
                  Development Projects
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('budget')}
                className="text-xs font-medium text-burgundy hover:underline"
              >
                Budget &amp; Works
              </button>
            </div>
            <ul className="space-y-4">
              {developmentProjects.map((project) => (
                <li key={project.id} className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-medium text-ink truncate">{project.name}</p>
                    <span className="font-mono text-xs font-medium text-arch-green tabular-nums shrink-0">
                      {project.progressPct}%
                    </span>
                  </div>
                  <div className="h-1 w-full bg-stone overflow-hidden">
                    <div
                      className="h-full bg-arch-green"
                      style={{ width: `${Math.min(100, project.progressPct)}%` }}
                    />
                  </div>
                  <p className="text-xs text-ink-muted flex items-center justify-between gap-2">
                    <span>
                      {project.sector} · {project.status}
                    </span>
                    <span className="font-mono text-[11px] text-ink-secondary tabular-nums">
                      {formatInr(project.estimatedCostInr)}
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Bottom Row: Distribution Transformers & Recent Activity */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 rounded-[2px] bg-surface border border-hairline p-6 overflow-x-auto">
          <div className="flex items-end justify-between border-b border-hairline pb-3.5 mb-4">
            <div>
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink-muted mb-1">
                Electrical Distribution
              </p>
              <h2 className="font-display text-lg font-semibold text-ink">
                Distribution Transformers
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('electricity')}
              className="text-xs font-medium text-burgundy hover:underline"
            >
              Manage Grid
            </button>
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-hairline text-[10px] font-mono uppercase tracking-[0.1em] text-ink-muted">
                <th className="py-2.5 pr-3 font-medium">Transformer</th>
                <th className="py-2.5 px-3 font-medium text-right">Capacity</th>
                <th className="py-2.5 px-3 font-medium text-right">Load</th>
                <th className="py-2.5 px-3 font-medium text-right">Temp</th>
                <th className="py-2.5 pl-3 font-medium text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {transformers.map((tx) => (
                <tr key={tx.id} className="hover:bg-stone/35 transition-colors">
                  <td className="py-3 pr-3">
                    <p className="font-medium text-ink">{tx.name}</p>
                    <p className="font-mono text-[11px] text-ink-muted">{tx.code}</p>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-ink-secondary">
                    {tx.capacityKva} kVA
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-mono font-semibold tabular-nums ${
                      tx.loadPct >= 88
                        ? 'text-critical'
                        : tx.loadPct >= 75
                          ? 'text-warning'
                          : 'text-arch-green'
                    }`}
                  >
                    {tx.loadPct}%
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-ink-secondary">
                    {tx.temperatureC}°C
                  </td>
                  <td
                    className={`py-3 pl-3 text-right font-medium ${
                      tx.condition === 'Critical'
                        ? 'text-critical'
                        : tx.condition === 'Moderate'
                          ? 'text-warning'
                          : 'text-arch-green'
                    }`}
                  >
                    {tx.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="xl:col-span-5 rounded-[2px] bg-surface border border-hairline p-6 flex flex-col justify-between gap-5">
          <div>
            <div className="border-b border-hairline pb-3.5 mb-4">
              <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-ink-muted mb-1">
                Synchronized Activity Log
              </p>
              <h2 className="font-display text-lg font-semibold text-ink">
                Recent Infrastructure Activities
              </h2>
            </div>
            <ul className="divide-y divide-hairline">
              {recentActivity.slice(0, 5).map((act) => (
                <li key={act.id} className="py-3 first:pt-0 last:pb-0 text-xs">
                  <p className="text-ink font-medium truncate">{act.title}</p>
                  <p className="font-mono text-[11px] text-ink-muted mt-0.5">
                    {act.timestamp} · {act.category}
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-4 border-t border-hairline flex flex-wrap items-center justify-between gap-3 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('geomap')}
              className="inline-flex items-center gap-1.5 font-medium text-ink hover:text-burgundy transition-colors"
            >
              <MapPin className="h-3.5 w-3.5 text-blueprint" /> Open Geographic Map
            </button>
            <button
              type="button"
              onClick={() => onNavigate('assistant')}
              className="inline-flex items-center gap-1.5 font-medium text-burgundy hover:underline"
            >
              Ask AI Assistant <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
