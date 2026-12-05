import { useEffect, useRef, useState } from 'react';
import { Cpu, FileSpreadsheet, Send } from 'lucide-react';
import { computeVillageKPIs, formatInr, runWaterSimulation } from '../lib/simulation';
import type { VillageSnapshot, WaterSimulationInput } from '../lib/types';

interface AIAssistantViewProps {
  snapshot: VillageSnapshot;
  activeWaterSim: WaterSimulationInput;
  initialPrompt?: string | null;
  onClearInitialPrompt?: () => void;
  onAsk: (payload: {
    prompt: string;
    mode: 'auto' | 'rule-based';
    waterSimulation: WaterSimulationInput;
    reportMode?: boolean;
  }) => Promise<{ fallbackReason?: string }>;
}

const PRESET_PROMPTS = [
  'Which areas are experiencing water shortages?',
  'Which buildings require maintenance?',
  'What happens if population increases by 15%?',
  'How can electricity consumption be reduced?',
  'Which infrastructure projects should be prioritized?',
  'Is the available water storage sufficient?',
];

export function AIAssistantView({
  snapshot,
  activeWaterSim,
  initialPrompt,
  onClearInitialPrompt,
  onAsk,
}: AIAssistantViewProps) {
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState<'auto' | 'rule-based'>('auto');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const consumedPromptRef = useRef<string | null>(null);

  const waterResult = runWaterSimulation(activeWaterSim);
  const kpis = computeVillageKPIs(snapshot);
  const totalBudget = snapshot.budgetItems.reduce(
    (sum, item) => sum + item.quantity * item.unitPriceInr,
    0,
  );

  const submitPrompt = async (text: string, reportMode = false) => {
    const clean = text.trim();
    if (!clean) return;
    setLoading(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await onAsk({
        prompt: clean,
        mode,
        waterSimulation: activeWaterSim,
        reportMode,
      });
      setPrompt('');
      if (res.fallbackReason) {
        setNotice(res.fallbackReason);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate analysis.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPrompt && initialPrompt !== consumedPromptRef.current) {
      consumedPromptRef.current = initialPrompt;
      setPrompt(initialPrompt);
      submitPrompt(initialPrompt, false);
      onClearInitialPrompt?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt]);

  const handleGenerateExecutiveReport = () => {
    submitPrompt(
      'Generate a comprehensive Smart Village Executive Report covering water storage, electricity & solar readiness, critical maintenance priorities, waste diversion, active alerts, and phased budget strategy.',
      true,
    );
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-hairline pb-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
            Planning Advisory Desk · Grounded in Live SQLite Telemetry
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
            AI Assistant
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
            Query village water reserves, electricity load, waste diversion, active alerts,
            infrastructure condition, and capital budgets in plain language.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={handleGenerateExecutiveReport}
            className="inline-flex items-center gap-2 rounded-[2px] bg-burgundy hover:bg-burgundy-hover text-surface px-4 py-2 text-xs font-medium disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Generate Village Summary
          </button>

          <div className="flex items-center p-0.5 rounded-[2px] bg-stone/60 border border-hairline">
            <button
              type="button"
              onClick={() => setMode('auto')}
              className={`inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'auto'
                  ? 'bg-surface text-ink border border-hairline'
                  : 'text-ink-muted hover:text-ink border border-transparent'
              }`}
            >
              Auto (AI / Rules)
            </button>
            <button
              type="button"
              onClick={() => setMode('rule-based')}
              className={`inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'rule-based'
                  ? 'bg-surface text-ink border border-hairline'
                  : 'text-ink-muted hover:text-ink border border-transparent'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" /> Rule Engine
            </button>
          </div>
        </div>
      </section>

      {notice && (
        <div className="rounded-[2px] bg-warning/10 border border-warning/40 px-4 py-3 text-xs text-ink font-medium">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-[2px] bg-critical/8 border border-critical/40 px-4 py-3 text-xs text-critical font-medium">
          {errorMsg}
        </div>
      )}

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Reference Column: Grounded Context + Editorial Prompts */}
        <div className="xl:col-span-4 space-y-6">
          <div className="rounded-[2px] bg-surface border border-hairline p-5 space-y-3">
            <div className="border-b border-hairline pb-3">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                Live Snapshot Context
              </p>
              <h2 className="font-display text-lg font-semibold text-ink">Village Data Context</h2>
            </div>
            <dl className="divide-y divide-hairline text-xs">
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-ink-secondary">Population / Households</dt>
                <dd className="font-mono font-medium text-ink tabular-nums">
                  {waterResult.inputs.population.toLocaleString('en-IN')} /{' '}
                  {snapshot.village.totalHouseholds.toLocaleString('en-IN')}
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-ink-secondary">Water Availability &amp; ESR</dt>
                <dd className="font-mono font-medium text-blueprint tabular-nums">
                  {waterResult.waterAvailabilityPct}% · ESR {kpis.waterStoragePct}%
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-ink-secondary">Electricity &amp; Solar</dt>
                <dd className="font-mono font-medium text-arch-green tabular-nums">
                  {kpis.electricityAvailabilityPct}% ({kpis.energySupplyRatioPct}% solar)
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-ink-secondary">Waste Diversion</dt>
                <dd className="font-mono font-medium text-ink tabular-nums">
                  {kpis.wasteDiversionPct}% ({kpis.wastePerformancePct}/100)
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-ink-secondary">Critical Assets &amp; Alerts</dt>
                <dd className="font-mono font-medium text-burgundy tabular-nums">
                  {kpis.criticalInfrastructureCount} assets · {kpis.openAlertsCount} alerts
                </dd>
              </div>
              <div className="py-2.5 flex justify-between gap-2">
                <dt className="text-ink-secondary">Planned / Allocated</dt>
                <dd className="font-mono font-medium text-ink tabular-nums">
                  {formatInr(totalBudget)} / {formatInr(snapshot.village.allocatedBudgetInr)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-[2px] bg-surface border border-hairline p-5 space-y-3">
            <div className="border-b border-hairline pb-2.5">
              <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-ink-muted mb-1">
                Prepared Inquiries
              </p>
              <h2 className="font-display text-base font-semibold text-ink">
                Suggested Planning Questions
              </h2>
            </div>
            <div className="divide-y divide-hairline">
              {PRESET_PROMPTS.map((q, idx) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => submitPrompt(q)}
                  className="w-full text-left py-2.5 text-xs text-ink-secondary hover:text-burgundy transition-colors disabled:opacity-50 flex items-baseline gap-2.5"
                >
                  <span className="font-mono text-[10px] text-ink-muted shrink-0">
                    0{idx + 1}.
                  </span>
                  <span>{q}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Editorial Advisory Monograph Log */}
        <div className="xl:col-span-8 rounded-[2px] bg-surface border border-hairline p-6 flex flex-col justify-between min-h-[480px] h-[calc(100vh-268px)] max-h-[590px]">
          <div className="space-y-6 overflow-y-auto flex-1 pr-1">
            {snapshot.recommendations.length === 0 ? (
              <div className="py-14 text-center space-y-2.5 max-w-md mx-auto">
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-burgundy">
                  Advisory Ready
                </p>
                <p className="font-display text-xl font-semibold text-ink">
                  Decision Support for {snapshot.village.name}
                </p>
                <p className="text-sm text-ink-muted leading-relaxed">
                  Select a prepared planning inquiry, generate a village executive summary, or
                  submit a custom engineering question below.
                </p>
              </div>
            ) : (
              snapshot.recommendations.map((rec) => (
                <article
                  key={rec.id}
                  className="border-b border-hairline pb-6 last:border-b-0 space-y-3"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-display text-base font-semibold text-ink leading-snug">
                      {rec.prompt}
                    </h3>
                    <span className="font-mono text-[10.5px] uppercase text-ink-muted tabular-nums">
                      {rec.engine === 'gemini' ? `AI (${rec.modelName})` : rec.modelName} ·{' '}
                      {rec.createdAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  <div className="rounded-[2px] bg-stone/45 border border-hairline p-4 text-sm text-ink whitespace-pre-line leading-relaxed">
                    {rec.response}
                  </div>
                </article>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitPrompt(prompt);
            }}
            className="mt-5 pt-4 border-t border-hairline flex flex-col sm:flex-row gap-2.5"
          >
            <label htmlFor="ai-prompt-input" className="sr-only">
              Ask the Village Planning Assistant
            </label>
            <input
              id="ai-prompt-input"
              type="text"
              placeholder="Ask e.g. 'What happens if population increases by 15%?' or 'Is water storage sufficient?'"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={loading}
              className="flex-1 rounded-[2px] bg-stone/40 border border-hairline px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-ink focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-[2px] bg-burgundy hover:bg-burgundy-hover text-surface px-5 py-2.5 text-xs font-medium disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Send className="h-3.5 w-3.5" />
              {loading ? 'Analyzing...' : 'Analyze'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
