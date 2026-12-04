import {
  AlertTriangle,
  ArrowRight,
  Box,
  CheckCircle2,
  Droplets,
  MapPin,
  Zap,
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
  computeVillageKPIs,
  formatInr,
  runWaterSimulation,
} from '../lib/simulation';
import type {
  ActivityLogItem,
  InfrastructureAsset,
  NavSection,
  VillageSnapshot,
} from '../lib/types';

interface DashboardViewProps {
  snapshot: VillageSnapshot;
  onNavigate: (section: NavSection) => void;
  onInspectAssetIn3D: (assetId: number) => void;
}

const CONDITION_COLORS: Record<string, string> = {
  Optimal: '#14b8a6',
  Good: '#06b6d4',
  Moderate: '#f59e0b',
  Critical: '#ef4444',
};

export function DashboardView({
  snapshot,
  onNavigate,
  onInspectAssetIn3D,
}: DashboardViewProps) {
  const { village, infrastructure, developmentProjects, energyResources, scenarios } =
    snapshot;

  const kpis = computeVillageKPIs(
    village,
    infrastructure,
    developmentProjects.map((p) => p.progressPct),
  );

  const waterSim = runWaterSimulation({
    population: village.totalPopulation,
    consumptionPerPersonLpd: village.perCapitaWaterLiters,
    availableSupplyLpd: village.dailyWaterSupplyLiters,
    distributionLossPct: village.distributionLossPct,
    annualGrowthRatePct: village.annualGrowthRatePct,
  });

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

  const criticalAssets: InfrastructureAsset[] = infrastructure.filter(
    (a) => a.condition === 'Critical' || a.priority === 'Urgent',
  );

  const recentActivity: ActivityLogItem[] = [
    ...criticalAssets.slice(0, 2).map((a) => ({
      id: `crit-${a.id}`,
      timestamp: a.lastInspected,
      category: a.category.toUpperCase(),
      title: `${a.name} flagged ${a.condition}`,
      detail: `${a.notes || `Condition score ${a.conditionScore}/100`}`,
      severity: 'critical' as const,
    })),
    ...scenarios.slice(0, 2).map((s) => ({
      id: `scen-${s.id}`,
      timestamp: s.createdAt.slice(0, 10),
      category: 'SIMULATION',
      title: `Scenario saved: ${s.name}`,
      detail: `Availability ${s.availabilityPct}% · Daily shortage ${s.dailyShortageLpd.toLocaleString('en-IN')} L/day`,
      severity: s.dailyShortageLpd === 0 ? ('positive' as const) : ('info' as const),
    })),
    ...developmentProjects.slice(0, 2).map((p) => ({
      id: `proj-${p.id}`,
      timestamp: p.targetCompletion,
      category: p.sector,
      title: `${p.name} (${p.progressPct}%)`,
      detail: `${p.status} · Estimate ${formatInr(p.estimatedCostInr)} · ${p.targetBeneficiaries.toLocaleString('en-IN')} beneficiaries`,
      severity: p.status === 'Delayed' ? ('warning' as const) : ('info' as const),
    })),
  ];

  const kpiCards = [
    {
      label: 'Total Population',
      value: village.totalPopulation.toLocaleString('en-IN'),
      sub: `Annual growth ${village.annualGrowthRatePct}% · ${village.areaSqKm} km²`,
      accent: 'text-white',
    },
    {
      label: 'Total Households',
      value: village.totalHouseholds.toLocaleString('en-IN'),
      sub: `Avg ${(village.totalPopulation / Math.max(1, village.totalHouseholds)).toFixed(2)} persons / household`,
      accent: 'text-white',
    },
    {
      label: 'Water Availability',
      value: `${kpis.waterAvailabilityPct}%`,
      sub:
        kpis.dailyWaterShortageLpd > 0
          ? `Deficit ${(kpis.dailyWaterShortageLpd / 1000).toFixed(1)} kL/day · ${waterSim.stressCategory}`
          : `Surplus ${(waterSim.dailySurplusLpd / 1000).toFixed(1)} kL/day · Secure`,
      accent:
        kpis.waterAvailabilityPct < 85
          ? 'text-rose-400'
          : kpis.waterAvailabilityPct < 98
            ? 'text-amber-300'
            : 'text-teal-300',
    },
    {
      label: 'Daily Water Demand',
      value: `${(kpis.dailyWaterDemandLpd / 1000).toFixed(1)} kL`,
      sub: `${village.perCapitaWaterLiters} LPCD · ${village.distributionLossPct}% network loss`,
      accent: 'text-cyan-300',
    },
    {
      label: 'Energy Consumption',
      value: `${village.dailyEnergyDemandKwh.toLocaleString('en-IN')} kWh`,
      sub: `Solar supplies ${village.solarGenerationKwh.toLocaleString('en-IN')} kWh (${kpis.solarSharePct}%)`,
      accent: 'text-teal-300',
    },
    {
      label: 'Infrastructure Health',
      value: `${kpis.infrastructureHealthPct}%`,
      sub: `${infrastructure.length} tracked assets · ${kpis.criticalAssetCount} critical`,
      accent: kpis.infrastructureHealthPct < 70 ? 'text-amber-300' : 'text-cyan-300',
    },
    {
      label: 'Development Projects',
      value: `${developmentProjects.length}`,
      sub: `${developmentProjects.filter((p) => p.status === 'In Progress').length} in progress · ${developmentProjects.filter((p) => p.status === 'Planned').length} planned`,
      accent: 'text-white',
    },
    {
      label: 'Village Development Score',
      value: `${kpis.villageDevelopmentScore}/100`,
      sub: `Weighted: Infra 35% · Water 30% · Solar 20% · Works 15%`,
      accent: 'text-cyan-300',
    },
  ];

  return (
    <div className="space-y-8">
      {/* Executive Header Strip */}
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-slate-800/80 pb-6">
        <div>
          <p className="text-xs font-medium text-cyan-300/90">
            {village.district} · {village.state} · Demonstration Dataset
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            {village.name} Overview
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Unified spatial, hydrological, demographic, and capital-planning snapshot updated
            directly from the local SQLite digital twin store.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('village3d')}
            className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 transition-colors whitespace-nowrap"
          >
            <Box className="h-4 w-4" />
            Explore 3D Village
          </button>
          <button
            type="button"
            onClick={() => onNavigate('water')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#111F35] border border-slate-700/80 px-4 py-2.5 text-sm font-medium text-slate-200 hover:border-cyan-400/50 hover:text-white transition-colors whitespace-nowrap"
          >
            <Droplets className="h-4 w-4 text-cyan-400" />
            Run Water Simulation
          </button>
        </div>
      </section>

      {/* 8 KPI Metrics Grid */}
      <section aria-label="Key performance indicators">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {kpiCards.map((kpi) => (
            <div
              key={kpi.label}
              className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5 flex flex-col justify-between"
            >
              <p className="text-xs font-medium text-slate-400">{kpi.label}</p>
              <p
                className={`mt-2.5 font-mono text-2xl font-semibold tracking-tight tabular-nums ${kpi.accent}`}
              >
                {kpi.value}
              </p>
              <p className="mt-2 text-xs text-slate-400 leading-relaxed">{kpi.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Charts Row: Water Forecast & Sector Infrastructure Health */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-white">
                Water Demand vs. Effective Supply (20-Year Trajectory)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Calculated from current supply ({(village.dailyWaterSupplyLiters / 1000).toFixed(0)}{' '}
                kL/day gross) at {village.distributionLossPct}% loss and{' '}
                {village.annualGrowthRatePct}% annual growth · Kiloliters/day
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('water')}
              className="inline-flex shrink-0 items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap pt-1"
            >
              Open Simulator <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={waterForecastChart}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="demandGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#06b6d4" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="supplyGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#14b8a6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#14b8a6" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="year" stroke="#94a3b8" fontSize={12} />
                <YAxis stroke="#94a3b8" fontSize={12} unit=" kL" />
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
                  dataKey="demandKl"
                  name="Net Demand (kL/day)"
                  stroke="#22d3ee"
                  strokeWidth={2}
                  fill="url(#demandGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="supplyKl"
                  name="Effective Supply (kL/day)"
                  stroke="#14b8a6"
                  strokeWidth={2}
                  fill="url(#supplyGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="xl:col-span-5 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6">
          <div className="flex items-center justify-between gap-2 mb-5">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">
                Infrastructure Health by Sector
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Mean inspection score (0–100) across registered assets
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('infrastructure')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
            >
              Manage <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={sectorHealthData}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 10, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} stroke="#94a3b8" fontSize={12} />
                <YAxis
                  type="category"
                  dataKey="sector"
                  stroke="#cbd5e1"
                  fontSize={12}
                  width={84}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0b1526',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="score" name="Condition Score" radius={[0, 5, 5, 0]} barSize={18}>
                  {sectorHealthData.map((entry) => (
                    <Cell
                      key={entry.sector}
                      fill={
                        entry.score < 55
                          ? '#ef4444'
                          : entry.score < 75
                            ? '#f59e0b'
                            : '#06b6d4'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Alerts + Development Projects + Energy Mix */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Critical Alerts & Notifications */}
        <div className="xl:col-span-5 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-white">
              Priority Alerts & Critical Assets
            </h2>
            <span className="font-mono text-xs text-amber-300 tabular-nums">
              {criticalAssets.length} active
            </span>
          </div>

          {criticalAssets.length === 0 ? (
            <div className="flex items-center gap-3 py-6 text-sm text-teal-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span>All registered assets are currently operating above critical thresholds.</span>
            </div>
          ) : (
            <ul className="divide-y divide-slate-800/80">
              {criticalAssets.map((asset) => (
                <li key={asset.id} className="py-3.5 first:pt-0 last:pb-0">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs text-rose-400 font-medium">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {asset.condition} · Priority: {asset.priority} · Score{' '}
                          <span className="font-mono tabular-nums">{asset.conditionScore}/100</span>
                        </span>
                      </div>
                      <p className="mt-1 text-sm font-medium text-white truncate">{asset.name}</p>
                      <p className="mt-0.5 text-xs text-slate-400 leading-relaxed">{asset.notes}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onInspectAssetIn3D(asset.id)}
                      className="shrink-0 rounded-md bg-slate-800/90 hover:bg-cyan-500/20 border border-slate-700 hover:border-cyan-400/50 px-2.5 py-1.5 text-xs font-medium text-cyan-300 transition-colors whitespace-nowrap"
                    >
                      Inspect 3D
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {/* Water Shortage Alert if present */}
          {waterSim.dailyShortageLpd > 0 && (
            <div className="mt-5 pt-4 border-t border-slate-800/80 flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-amber-300">
                  Hydrological Deficit Alert
                </p>
                <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                  Effective supply falls short by{' '}
                  <span className="font-mono text-white tabular-nums">
                    {waterSim.dailyShortageLpd.toLocaleString('en-IN')} L/day
                  </span>{' '}
                  due to {village.distributionLossPct}% pipeline losses.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('assistant')}
                className="shrink-0 text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
              >
                Ask AI Analyst
              </button>
            </div>
          )}
        </div>

        {/* Active Development Projects */}
        <div className="xl:col-span-4 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display text-lg font-semibold text-white">
              Development Projects
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('budget')}
              className="text-xs font-medium text-cyan-300 hover:text-cyan-200 whitespace-nowrap"
            >
              Budget View
            </button>
          </div>
          <ul className="space-y-4">
            {developmentProjects.map((project) => (
              <li key={project.id} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-sm font-medium text-slate-100 truncate">{project.name}</p>
                  <span className="font-mono text-xs text-cyan-300 tabular-nums shrink-0">
                    {project.progressPct}%
                  </span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-teal-400"
                    style={{ width: `${Math.min(100, project.progressPct)}%` }}
                  />
                </div>
                <p className="text-xs text-slate-400">
                  {project.sector} · {project.status} · Est.{' '}
                  <span className="font-mono tabular-nums">
                    {formatInr(project.estimatedCostInr)}
                  </span>
                </p>
              </li>
            ))}
          </ul>
        </div>

        {/* Energy Resources & Recent Activity */}
        <div className="xl:col-span-3 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-lg font-semibold text-white">Energy Nodes</h2>
              <Zap className="h-4 w-4 text-teal-400" aria-hidden="true" />
            </div>
            <ul className="divide-y divide-slate-800/70">
              {energyResources.map((en) => (
                <li key={en.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-slate-200 truncate">{en.name}</span>
                    <span className="font-mono text-teal-300 tabular-nums shrink-0">
                      {en.dailyOutputKwh} kWh
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-slate-400">
                    {en.sourceType} · {en.capacityKw} kW · Uptime {en.uptimePct}% ·{' '}
                    <span style={{ color: CONDITION_COLORS[en.condition] ?? '#94a3b8' }}>
                      {en.condition}
                    </span>
                  </p>
                </li>
              ))}
            </ul>
          </div>

          <div className="pt-4 border-t border-slate-800/80">
            <h3 className="text-xs font-semibold text-slate-300 mb-3">Recent Activity</h3>
            <ul className="space-y-2.5">
              {recentActivity.slice(0, 4).map((act) => (
                <li key={act.id} className="text-xs">
                  <p className="text-slate-200 font-medium truncate">{act.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {act.timestamp} · {act.category}
                  </p>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => onNavigate('geomap')}
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-cyan-300 hover:text-cyan-200"
            >
              <MapPin className="h-3.5 w-3.5" /> Open Geographic GIS Map
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
