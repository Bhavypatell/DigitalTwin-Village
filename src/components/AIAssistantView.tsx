import { useEffect, useRef, useState } from 'react';
import { Bot, Cpu, FileSpreadsheet, Send, Sparkles } from 'lucide-react';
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
          <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-olive">
            MODULE 11 // DATA-GROUNDED VILLAGE ANALYST ·{' '}
            {snapshot.runtime.geminiConfigured
              ? 'SERVER GEMINI AI + DETERMINISTIC FALLBACK'
              : 'DETERMINISTIC RULE ENGINE ACTIVE'}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
            AI Smart Village Assistant
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-ink-secondary">
            Strictly grounded in live SQLite telemetry — water tank reserves, electricity grid load,
            waste diversion, smart alerts, asset conditions, and capital budgets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={handleGenerateExecutiveReport}
            className="inline-flex items-center gap-2 rounded-[2px] bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest px-4 py-2 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Generate AI Village Report
          </button>

          <div className="flex items-center p-0.5 rounded-[2px] bg-surface border border-hairline">
            <button
              type="button"
              onClick={() => setMode('auto')}
              className={`inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'auto'
                  ? 'bg-signal-fill text-warmwhite font-semibold'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" /> Auto (Gemini / Rules)
            </button>
            <button
              type="button"
              onClick={() => setMode('rule-based')}
              className={`inline-flex items-center gap-1.5 rounded-[2px] px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'rule-based'
                  ? 'bg-signal-fill text-warmwhite font-semibold'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" /> Rule Engine
            </button>
          </div>
        </div>
      </section>

      {notice && (
        <div className="rounded-[2px] bg-surface-alt border border-signal px-4 py-3 text-xs text-signal">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-[2px] bg-surface-alt border border-critical px-4 py-3 text-xs text-critical">
          {errorMsg}
        </div>
      )}

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Grounded Data Context Sidebar */}
        <div className="xl:col-span-4 space-y-5">
          <div className="rounded-[2px] bg-surface border border-hairline p-5 space-y-3">
            <div className="flex items-baseline justify-between border-b border-hairline pb-2.5">
              <h2 className="font-display text-base font-semibold text-ink">
                Live Grounding Telemetry
              </h2>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
                SQLITE SNAPSHOT
              </span>
            </div>
            <p className="text-xs text-ink-muted">
              Verified operational parameters injected into every diagnostic prompt:
            </p>
            <dl className="divide-y divide-hairline text-xs">
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-ink-secondary">Population / Households</dt>
                <dd className="font-mono text-ink tabular-nums">
                  {waterResult.inputs.population.toLocaleString('en-IN')} /{' '}
                  {snapshot.village.totalHouseholds.toLocaleString('en-IN')}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-ink-secondary">Water Availability &amp; Tank</dt>
                <dd className="font-mono text-blueprint tabular-nums">
                  {waterResult.waterAvailabilityPct}% · ESR {kpis.waterStoragePct}%
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-ink-secondary">Electricity &amp; Solar</dt>
                <dd className="font-mono text-ok tabular-nums">
                  {kpis.electricityAvailabilityPct}% ({kpis.energySupplyRatioPct}% solar)
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-ink-secondary">Waste Diversion</dt>
                <dd className="font-mono text-ink tabular-nums">
                  {kpis.wasteDiversionPct}% ({kpis.wastePerformancePct}/100)
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-ink-secondary">Critical Assets / Alerts</dt>
                <dd className="font-mono text-signal tabular-nums">
                  {kpis.criticalInfrastructureCount} assets · {kpis.openAlertsCount} alerts
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-ink-secondary">BOQ vs Fiscal Budget</dt>
                <dd className="font-mono text-ink tabular-nums">
                  {formatInr(totalBudget)} / {formatInr(snapshot.village.allocatedBudgetInr)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-[2px] bg-surface border border-hairline p-5 space-y-2.5">
            <div className="flex items-baseline justify-between border-b border-hairline pb-2">
              <h2 className="font-display text-sm font-semibold text-ink">
                Diagnostic Questions
              </h2>
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-olive">
                PRESETS
              </span>
            </div>
            <div className="space-y-2">
              {PRESET_PROMPTS.map((q, idx) => (
                <button
                  key={q}
                  type="button"
                  disabled={loading}
                  onClick={() => submitPrompt(q)}
                  className="w-full text-left rounded-[2px] bg-surface-alt border border-hairline hover:border-signal px-3 py-2.5 text-xs text-ink-secondary hover:text-ink transition-colors disabled:opacity-50 flex items-start gap-2"
                >
                  <span className="font-mono text-[10px] text-olive pt-0.5 shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span>{q}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive Analyst Feed & Input */}
        <div className="xl:col-span-8 rounded-[2px] bg-surface border border-hairline p-5 sm:p-6 flex flex-col justify-between min-h-[580px]">
          <div className="space-y-5 overflow-y-auto max-h-[480px] pr-1">
            {snapshot.recommendations.length === 0 ? (
              <div className="py-16 text-center space-y-2.5">
                <Bot className="h-8 w-8 text-olive mx-auto" />
                <p className="font-display text-sm font-semibold text-ink">
                  Ready to analyze {snapshot.village.name}
                </p>
                <p className="text-xs text-ink-muted max-w-md mx-auto leading-relaxed">
                  Select a diagnostic question on the left, click Generate AI Village Report, or ask
                  about water storage, +15% population growth, electricity savings, or maintenance.
                </p>
              </div>
            ) : (
              snapshot.recommendations.map((rec) => (
                <article
                  key={rec.id}
                  className="border-b border-hairline pb-5 last:border-b-0 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-signal">{rec.prompt}</span>
                    <span className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">
                      {rec.engine === 'gemini' ? `GEMINI (${rec.modelName})` : rec.modelName} ·{' '}
                      {rec.createdAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  <div className="rounded-[2px] bg-surface-alt border border-hairline p-4 text-sm text-ink whitespace-pre-line leading-relaxed">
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
              Ask the AI Village Assistant
            </label>
            <input
              id="ai-prompt-input"
              type="text"
              placeholder="Ask e.g. 'What happens if population increases by 15%?' or 'Is water storage sufficient?'"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={loading}
              className="flex-1 rounded-[2px] bg-surface-alt border border-hairline px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-signal focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="inline-flex items-center justify-center gap-2 rounded-[2px] bg-forest text-warmwhite dark:bg-signal-fill dark:text-forest px-4 py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-50 transition-opacity whitespace-nowrap"
            >
              <Send className="h-4 w-4" />
              {loading ? 'Analyzing...' : 'Analyze'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
