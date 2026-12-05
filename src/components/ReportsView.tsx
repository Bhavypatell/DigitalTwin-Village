import { useState } from 'react';
import { CheckCircle2, Download, FileSpreadsheet, FileText, Terminal } from 'lucide-react';
import { generateVillagePdfReport } from '../lib/pdfReport';
import {
  calculateBudgetSummary,
  computeVillageKPIs,
  formatInr,
  runPopulationProjection,
  runWaterSimulation,
} from '../lib/simulation';
import type { VillageSnapshot, WaterSimulationInput } from '../lib/types';

interface ReportsViewProps {
  snapshot: VillageSnapshot;
  activeWaterSim: WaterSimulationInput;
}

export function ReportsView({ snapshot, activeWaterSim }: ReportsViewProps) {
  const [downloadedFile, setDownloadedFile] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  const { village, infrastructure, budgetItems, scenarios, alerts } = snapshot;
  const kpis = computeVillageKPIs(snapshot);
  const water = runWaterSimulation(activeWaterSim, 2026);
  const pop = runPopulationProjection(
    village.totalPopulation,
    village.totalHouseholds,
    village.annualGrowthRatePct,
    village.perCapitaWaterLiters,
    2026,
  );
  const budget = calculateBudgetSummary(budgetItems, village.totalPopulation);

  const handleDownloadPdf = () => {
    setGenerating(true);
    try {
      const filename = generateVillagePdfReport(snapshot, activeWaterSim);
      setDownloadedFile(filename);
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadCsv = () => {
    const headers = [
      'Asset ID',
      'Name',
      'Category',
      'Ward',
      'Condition',
      'Score',
      'Status',
      'Water Status',
      'Electricity Status',
      'Capacity',
      'Latitude',
      'Longitude',
    ];
    const escapeCell = (val: string | number) => `"${String(val).replaceAll('"', '""')}"`;
    const rows = infrastructure.map((item) =>
      [
        item.code,
        item.name,
        item.category,
        item.wardName,
        item.condition,
        item.conditionScore,
        item.status,
        item.waterStatus,
        item.electricityStatus,
        item.capacityLabel,
        item.latitude.toFixed(5),
        item.longitude.toFixed(5),
      ]
        .map(escapeCell)
        .join(','),
    );
    const csvContent = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const filename = `digitaltwin_village_assets_${new Date().toISOString().slice(0, 10)}.csv`;
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(url);
    setDownloadedFile(filename);
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
            Official Documentation · A4 Multi-Page &amp; Tabular Export
          </p>
          <h1 className="font-serif text-3xl sm:text-[34px] font-normal tracking-tight text-ink">
            Reports &amp; Exports
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
            Compile a formatted village dossier or export the synchronized SQLite infrastructure
            register for external planning audits.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleDownloadCsv}
            data-testid="btn-export-csv"
            className="inline-flex items-center gap-2 rounded-[2px] bg-surface border border-hairline hover:bg-stone hover:border-hairline-strong px-4 py-2.5 text-xs font-medium text-ink transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-blueprint" />
            Export CSV Register
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={generating}
            data-testid="btn-export-pdf"
            className="inline-flex items-center gap-2 rounded-[2px] bg-burgundy hover:bg-burgundy-hover text-surface px-5 py-2.5 text-xs font-medium disabled:opacity-60 transition-colors whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            {generating ? 'Generating PDF...' : 'Generate & Download PDF Report'}
          </button>
        </div>
      </section>

      {downloadedFile && (
        <div
          data-testid="pdf-download-confirmation"
          className="rounded-[2px] bg-arch-green/10 border border-arch-green/35 px-4 py-3 text-xs text-arch-green flex items-center gap-2 font-medium"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            Export generated and downloaded:{' '}
            <strong className="font-mono">{downloadedFile}</strong>
          </span>
        </div>
      )}

      {/* Structured Editorial Dossier Preview */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 rounded-[2px] bg-surface border border-hairline p-6 space-y-5">
          <div className="flex items-end justify-between border-b border-hairline pb-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                Table of Contents
              </p>
              <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
                <FileText className="h-4 w-4 text-burgundy" />
                Report Contents Preview
              </h2>
            </div>
            <span className="font-mono text-[11px] uppercase text-ink-muted">A4 Portrait</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-px bg-hairline border border-hairline text-xs">
            <div className="bg-surface p-4 space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-burgundy font-semibold">
                01. Village Overview
              </p>
              <p className="text-sm font-medium text-ink tabular-nums">
                {village.name} · Score {kpis.developmentScore}/100
              </p>
              <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                {village.totalPopulation.toLocaleString('en-IN')} pop ·{' '}
                {village.totalHouseholds.toLocaleString('en-IN')} HH
              </p>
            </div>

            <div className="bg-surface p-4 space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-burgundy font-semibold">
                02. Population Projections
              </p>
              <p className="text-sm font-medium text-ink tabular-nums">
                5y: {pop.year5Population.toLocaleString('en-IN')} · 10y:{' '}
                {pop.year10Population.toLocaleString('en-IN')} · 20y:{' '}
                {pop.year20Population.toLocaleString('en-IN')}
              </p>
              <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                Annual growth rate: {pop.annualGrowthRatePct}%
              </p>
            </div>

            <div className="bg-surface p-4 space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-burgundy font-semibold">
                03. Water, Electricity &amp; Waste
              </p>
              <p className="text-sm font-medium text-ink tabular-nums">
                Water {water.waterAvailabilityPct}% · Power {kpis.electricityAvailabilityPct}% ·
                Waste {kpis.wasteDiversionPct}%
              </p>
              <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                ESR {kpis.waterStoragePct}% · Solar {kpis.energySupplyRatioPct}%
              </p>
            </div>

            <div className="bg-surface p-4 space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-burgundy font-semibold">
                04. Infrastructure &amp; Alerts
              </p>
              <p className="text-sm font-medium text-ink tabular-nums">
                {infrastructure.length} assets ({kpis.infrastructureHealthScore}% health)
              </p>
              <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                {kpis.openAlertsCount} open / {alerts.length} monitored alerts
              </p>
            </div>

            <div className="bg-surface p-4 space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-burgundy font-semibold">
                05–06. Budget Estimates
              </p>
              <p className="text-sm font-medium text-ink tabular-nums">
                Total {formatInr(budget.totalBudgetInr)} ({budgetItems.length} items)
              </p>
              <p className="font-mono text-[11px] text-ink-muted tabular-nums">
                ₹{budget.costPerBeneficiaryInr.toLocaleString('en-IN')} per resident
              </p>
            </div>

            <div className="bg-surface p-4 space-y-1.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.1em] text-burgundy font-semibold">
                07–08. Scenarios &amp; Advisory
              </p>
              <p className="text-sm font-medium text-ink tabular-nums">
                {scenarios.length} saved scenarios compared
              </p>
              <p className="text-xs text-ink-muted">
                Includes latest AI and rule-based village recommendations
              </p>
            </div>
          </div>
        </div>

        {/* Portable Windows Python FastAPI + ReportLab Guide */}
        <div className="xl:col-span-5 rounded-[2px] bg-surface border border-hairline p-6 space-y-4">
          <div className="border-b border-hairline pb-3.5">
            <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
              Portable Deployment
            </p>
            <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
              <Terminal className="h-4 w-4 text-blueprint" />
              Local Windows 11 Setup
            </h2>
          </div>
          <p className="text-sm text-ink-secondary leading-relaxed">
            Runs locally on Windows 11 with Node.js, Express, and SQLite persistence, alongside an
            optional matching{' '}
            <strong className="font-semibold text-ink">
              FastAPI + SQLAlchemy + ReportLab
            </strong>{' '}
            backend in <code className="font-mono text-xs text-burgundy">/backend_python/</code>.
          </p>
          <div className="rounded-[2px] bg-stone/60 border border-hairline p-4 font-mono text-xs text-ink space-y-1.5 overflow-x-auto">
            <p className="text-ink-muted"># Node.js Full-Stack on Windows 11 (PowerShell)</p>
            <p>npm install</p>
            <p>npm run dev</p>
            <p className="text-ink-muted pt-2"># Optional Python ReportLab API</p>
            <p>cd backend_python &amp;&amp; python -m venv .venv</p>
            <p>.venv\Scripts\activate &amp;&amp; pip install -r requirements.txt</p>
            <p>uvicorn main:app --host 0.0.0.0 --port 8000 --reload</p>
          </div>
        </div>
      </section>
    </div>
  );
}
