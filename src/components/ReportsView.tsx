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

  const { village, infrastructure, developmentProjects, budgetItems, scenarios } = snapshot;
  const kpis = computeVillageKPIs(
    village,
    infrastructure,
    developmentProjects.map((p) => p.progressPct),
  );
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
    <div className="space-y-8">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-slate-800/80 pb-6">
        <div>
          <p className="text-xs font-medium text-cyan-300/90">
            Instant Client PDF Export + Portable Python ReportLab Backend Included
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-white">
            PDF Report Generation
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Compile a competition-ready PDF dossier containing village overview, population
            forecasts, water simulations, infrastructure condition audit, budget estimates, scenario
            comparisons, and grounded recommendations.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={generating}
          className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-60 transition-colors whitespace-nowrap"
        >
          <Download className="h-4 w-4" />
          {generating ? 'Generating PDF...' : 'Generate & Download PDF Report'}
        </button>
      </section>

      {downloadedFile && (
        <div
          data-testid="pdf-download-confirmation"
          className="rounded-lg bg-teal-500/10 border border-teal-500/30 px-4 py-3 text-xs text-teal-200 flex items-center gap-2"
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
        <div className="xl:col-span-7 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-slate-800 pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                <FileText className="h-4 w-4 text-cyan-400" />
                Live Report Dossier Preview
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                All 7 sections are dynamically populated from the SQLite database & active simulator
              </p>
            </div>
            <span className="font-mono text-xs text-slate-400">A4 Multi-Page PDF</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-lg bg-[#08101E] border border-slate-800/80 p-4 space-y-1">
              <p className="font-medium text-cyan-300">01. Village Overview</p>
              <p className="text-slate-300">
                {village.name} · Score{' '}
                <span className="font-mono tabular-nums">{kpis.villageDevelopmentScore}/100</span>
              </p>
              <p className="text-slate-400">
                {village.totalPopulation.toLocaleString('en-IN')} residents ·{' '}
                {village.totalHouseholds.toLocaleString('en-IN')} households
              </p>
            </div>

            <div className="rounded-lg bg-[#08101E] border border-slate-800/80 p-4 space-y-1">
              <p className="font-medium text-cyan-300">02. Population Projections</p>
              <p className="text-slate-300 font-mono tabular-nums">
                5y: {pop.year5Population.toLocaleString('en-IN')} · 10y:{' '}
                {pop.year10Population.toLocaleString('en-IN')} · 20y:{' '}
                {pop.year20Population.toLocaleString('en-IN')}
              </p>
              <p className="text-slate-400">Compound rate: {pop.annualGrowthRatePct}% / yr</p>
            </div>

            <div className="rounded-lg bg-[#08101E] border border-slate-800/80 p-4 space-y-1">
              <p className="font-medium text-cyan-300">03. Water Balance Analysis</p>
              <p className="text-slate-300 font-mono tabular-nums">
                Availability {water.waterAvailabilityPct}% · Shortage{' '}
                {(water.dailyShortageLpd / 1000).toFixed(1)} kL/d
              </p>
              <p className="text-slate-400">
                {water.recommendations.length} calculated improvement recommendations
              </p>
            </div>

            <div className="rounded-lg bg-[#08101E] border border-slate-800/80 p-4 space-y-1">
              <p className="font-medium text-cyan-300">04. Infrastructure Audit</p>
              <p className="text-slate-300 font-mono tabular-nums">
                {infrastructure.length} assets · Avg Health {kpis.infrastructureHealthPct}%
              </p>
              <p className="text-slate-400">
                {kpis.criticalAssetCount} critical/urgent assets highlighted
              </p>
            </div>

            <div className="rounded-lg bg-[#08101E] border border-slate-800/80 p-4 space-y-1">
              <p className="font-medium text-cyan-300">05. Budget Estimates</p>
              <p className="text-slate-300 font-mono tabular-nums">
                Est. Total {formatInr(budget.totalBudgetInr)} ({budgetItems.length} items)
              </p>
              <p className="text-slate-400">
                Est. ₹{budget.costPerBeneficiaryInr.toLocaleString('en-IN')} per resident
              </p>
            </div>

            <div className="rounded-lg bg-[#08101E] border border-slate-800/80 p-4 space-y-1">
              <p className="font-medium text-cyan-300">06–07. Scenarios & Recommendations</p>
              <p className="text-slate-300 font-mono tabular-nums">
                {scenarios.length} saved scenarios compared side-by-side
              </p>
              <p className="text-slate-400">
                Includes latest AI / deterministic analyst summary
              </p>
            </div>
          </div>
        </div>

        {/* Portable Windows Python FastAPI + ReportLab Guide */}
        <div className="xl:col-span-5 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-teal-400" />
            <h2 className="font-display text-lg font-semibold text-white">
              Portable Windows Python Backend
            </h2>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            In this Google AI Studio cloud preview, the live backend runs on Node.js + Express +
            SQLite so every feature works immediately in the browser. For your local Windows 11
            competition demo, a complete matching{' '}
            <strong className="text-slate-200">
              FastAPI + SQLAlchemy + Pydantic + SQLite + ReportLab
            </strong>{' '}
            backend is bundled in <code className="font-mono text-cyan-300">/backend_python/</code>.
          </p>
          <div className="rounded-lg bg-[#08101E] border border-slate-800 p-4 font-mono text-[11px] text-slate-300 space-y-1.5 overflow-x-auto">
            <p className="text-slate-500"># Run locally on Windows 11 (PowerShell)</p>
            <p>cd backend_python</p>
            <p>python -m venv .venv</p>
            <p>.venv\Scripts\activate</p>
            <p>pip install -r requirements.txt</p>
            <p>uvicorn main:app --host 0.0.0.0 --port 8000 --reload</p>
          </div>
          <p className="text-xs text-slate-400">
            ReportLab PDF endpoint when running Python locally:{' '}
            <code className="font-mono text-teal-300">GET http://localhost:8000/api/reports/pdf</code>
          </p>
        </div>
      </section>
    </div>
  );
}
