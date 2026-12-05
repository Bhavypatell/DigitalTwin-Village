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
      <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between border-b border-slate-800/80 pb-6">
        <div>
          <p className="text-xs font-medium text-teal-300/90">
            Data-Grounded Village Analyst ·{' '}
            {snapshot.runtime.geminiConfigured
              ? 'Server Gemini AI Enabled + Deterministic Fallback'
              : 'Deterministic Rule Engine Active (Zero Paid API Required)'}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-white">
            AI Smart Village Assistant
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Strictly grounded in live SQLite telemetry — water tank reserves, electricity grid load,
            waste diversion, smart alerts, asset conditions, and capital budgets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            disabled={loading}
            onClick={handleGenerateExecutiveReport}
            className="inline-flex items-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50 transition-colors whitespace-nowrap"
          >
            <FileSpreadsheet className="h-4 w-4" />
            Generate AI Village Report
          </button>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0E1A2E] border border-slate-800">
            <button
              type="button"
              onClick={() => setMode('auto')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'auto'
                  ? 'bg-teal-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" /> Auto (Gemini / Rules)
            </button>
            <button
              type="button"
              onClick={() => setMode('rule-based')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'rule-based'
                  ? 'bg-teal-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Cpu className="h-3.5 w-3.5" /> Rule Engine
            </button>
          </div>
        </div>
      </section>

      {notice && (
        <div className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-200">
          {errorMsg}
        </div>
      )}

      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Grounded Data Context Sidebar */}
        <div className="xl:col-span-4 space-y-5">
          <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-white">
              Live Grounding Telemetry
            </h2>
            <p className="text-xs text-slate-400">
              Verified SQLite metrics passed into every analysis:
            </p>
            <dl className="divide-y divide-slate-800/70 text-xs">
              <div className="py-2 flex justify-between">
                <dt className="text-slate-400">Population / Households</dt>
                <dd className="font-mono text-white tabular-nums">
                  {waterResult.inputs.population.toLocaleString('en-IN')} /{' '}
                  {snapshot.village.totalHouseholds.toLocaleString('en-IN')}
                </dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-400">Water Availability & Tank</dt>
                <dd className="font-mono text-cyan-300 tabular-nums">
                  {waterResult.waterAvailabilityPct}% · ESR {kpis.waterStoragePct}%
                </dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-400">Electricity & Solar</dt>
                <dd className="font-mono text-emerald-300 tabular-nums">
                  {kpis.electricityAvailabilityPct}% ({kpis.energySupplyRatioPct}% solar)
                </dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-400">Waste Diversion</dt>
                <dd className="font-mono text-teal-300 tabular-nums">
                  {kpis.wasteDiversionPct}% ({kpis.wastePerformancePct}/100)
                </dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-400">Critical Assets / Alerts</dt>
                <dd className="font-mono text-amber-300 tabular-nums">
                  {kpis.criticalInfrastructureCount} assets · {kpis.openAlertsCount} alerts
                </dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-400">BOQ vs Fiscal Budget</dt>
                <dd className="font-mono text-white tabular-nums">
                  {formatInr(totalBudget)} / {formatInr(snapshot.village.allocatedBudgetInr)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5 space-y-2.5">
            <h2 className="font-display text-sm font-semibold text-white">
              Diagnostic Questions
            </h2>
            {PRESET_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => submitPrompt(q)}
                className="w-full text-left rounded-lg bg-[#08101E] border border-slate-800 hover:border-teal-400/50 px-3.5 py-2.5 text-xs text-slate-300 hover:text-white transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Analyst Feed & Input */}
        <div className="xl:col-span-8 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 flex flex-col justify-between min-h-[580px]">
          <div className="space-y-5 overflow-y-auto max-h-[480px] pr-1">
            {snapshot.recommendations.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <Bot className="h-8 w-8 text-teal-400 mx-auto" />
                <p className="text-sm font-medium text-white">
                  Ready to analyze {snapshot.village.name}
                </p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Select a diagnostic question on the left, click Generate AI Village Report, or ask
                  about water storage, +15% population growth, electricity savings, or maintenance.
                </p>
              </div>
            ) : (
              snapshot.recommendations.map((rec) => (
                <article
                  key={rec.id}
                  className="border-b border-slate-800/80 pb-5 last:border-b-0 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-teal-300">{rec.prompt}</span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {rec.engine === 'gemini' ? `Gemini (${rec.modelName})` : rec.modelName} ·{' '}
                      {rec.createdAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[#08101E] border border-slate-800/90 p-4 text-sm text-slate-200 whitespace-pre-line leading-relaxed">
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
            className="mt-5 pt-4 border-t border-slate-800/80 flex gap-3"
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
              className="flex-1 rounded-lg bg-[#08101E] border border-slate-700 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-teal-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-teal-400 disabled:opacity-50 transition-colors whitespace-nowrap"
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
