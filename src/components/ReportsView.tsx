import { useState } from 'react';
import { CheckCircle2, Download, FileText, Terminal } from 'lucide-react';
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

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-olive">
            MODULE 12 // INSTANT CLIENT PDF EXPORT + PORTABLE PYTHON REPORTLAB BACKEND
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
            Executive Reports &amp; PDF Export
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-ink-secondary">
            Compile a competition-ready PDF dossier covering executive KPIs, population forecasts,
            water storage &amp; balance, electricity &amp; solar grid, waste diversion, smart alerts,
            asset audits, and budget schedules.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={generating}
          className="inline-flex items-center gap-2 rounded-[2px] bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest px-5 py-2.5 text-xs font-semibold hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap"
        >
          <Download className="h-4 w-4" />
          {generating ? 'Generating PDF...' : 'Generate & Download PDF Report'}
        </button>
      </section>

      {downloadedFile && (
        <div
          data-testid="pdf-download-confirmation"
          className="rounded-[2px] bg-surface-alt border border-ok px-4 py-3 text-xs text-ok flex items-center gap-2"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            PDF report generated and downloaded:{' '}
            <strong className="font-mono">{downloadedFile}</strong>
          </span>
        </div>
      )}

      {/* Structured Report Preview */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 rounded-[2px] bg-surface border border-hairline p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-hairline pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
                <FileText className="h-4 w-4 text-signal" />
                Live Report Dossier Preview
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                All 8 sections are dynamically populated from the SQLite database &amp; active simulators
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
              A4 MULTI-PAGE PDF
            </span>
          </div>

          <div className="border border-hairline bg-hairline grid grid-cols-1 sm:grid-cols-2 gap-px rounded-[2px] overflow-hidden text-xs">
            <div className="bg-surface-alt p-4 space-y-1">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-signal">
                01. Village Overview
              </p>
              <p className="text-ink font-medium">
                {village.name} · Score{' '}
                <span className="font-mono tabular-nums">{kpis.developmentScore}/100</span>
              </p>
              <p className="text-ink-muted">
                {village.totalPopulation.toLocaleString('en-IN')} residents ·{' '}
                {village.totalHouseholds.toLocaleString('en-IN')} households
              </p>
            </div>

            <div className="bg-surface-alt p-4 space-y-1">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-signal">
                02. Population Projections
              </p>
              <p className="text-ink font-mono tabular-nums">
                5y: {pop.year5Population.toLocaleString('en-IN')} · 10y:{' '}
                {pop.year10Population.toLocaleString('en-IN')} · 20y:{' '}
                {pop.year20Population.toLocaleString('en-IN')}
              </p>
              <p className="text-ink-muted">Compound rate: {pop.annualGrowthRatePct}% / yr</p>
            </div>

            <div className="bg-surface-alt p-4 space-y-1">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-signal">
                03. Water, Electricity &amp; Waste
              </p>
              <p className="text-ink font-mono tabular-nums">
                Water {water.waterAvailabilityPct}% · Elec {kpis.electricityAvailabilityPct}% ·
                Waste {kpis.wasteDiversionPct}%
              </p>
              <p className="text-ink-muted">
                ESR Storage {kpis.waterStoragePct}% · Solar Share {kpis.energySupplyRatioPct}%
              </p>
            </div>

            <div className="bg-surface-alt p-4 space-y-1">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-signal">
                04. Infrastructure &amp; Smart Alerts
              </p>
              <p className="text-ink font-mono tabular-nums">
                {infrastructure.length} assets ({kpis.infrastructureHealthScore}% health)
              </p>
              <p className="text-ink-muted">
                {kpis.openAlertsCount} open alerts out of {alerts.length} tracked rules
              </p>
            </div>

            <div className="bg-surface-alt p-4 space-y-1">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-signal">
                05–06. Budget Estimates
              </p>
              <p className="text-ink font-mono tabular-nums">
                Est. Total {formatInr(budget.totalBudgetInr)} ({budgetItems.length} items)
              </p>
              <p className="text-ink-muted">
                Est. ₹{budget.costPerBeneficiaryInr.toLocaleString('en-IN')} per resident
              </p>
            </div>

            <div className="bg-surface-alt p-4 space-y-1">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-signal">
                07–08. Scenarios &amp; AI Advisory
              </p>
              <p className="text-ink font-mono tabular-nums">
                {scenarios.length} saved scenarios compared side-by-side
              </p>
              <p className="text-ink-muted">
                Includes latest AI / deterministic executive recommendations
              </p>
            </div>
          </div>
        </div>

        {/* Portable Windows Python FastAPI + ReportLab Guide */}
        <div className="xl:col-span-5 rounded-[2px] bg-surface border border-hairline p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-hairline pb-3">
            <h2 className="font-display text-lg font-semibold text-ink flex items-center gap-2">
              <Terminal className="h-4 w-4 text-olive" />
              Local Windows 11 Setup
            </h2>
            <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
              RUNTIME GUIDE
            </span>
          </div>
          <p className="text-xs text-ink-secondary leading-relaxed">
            Runs out-of-the-box on Windows 11 with Node.js + Express + SQLite WAL persistence, plus
            an optional matching{' '}
            <strong className="text-ink">
              FastAPI + SQLAlchemy + Pydantic + SQLite + ReportLab
            </strong>{' '}
            backend in <code className="font-mono text-signal">/backend_python/</code>.
          </p>
          <div className="rounded-[2px] bg-surface-alt border border-hairline p-4 font-mono text-[11px] text-ink space-y-1.5 overflow-x-auto">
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
