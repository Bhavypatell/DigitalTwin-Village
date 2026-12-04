import { useState } from 'react';
import { Bot, Cpu, Send, Sparkles } from 'lucide-react';
import { computeVillageKPIs, formatInr, runWaterSimulation } from '../lib/simulation';
import type { VillageSnapshot, WaterSimulationInput } from '../lib/types';

interface AIAssistantViewProps {
  snapshot: VillageSnapshot;
  activeWaterSim: WaterSimulationInput;
  onAsk: (payload: {
    prompt: string;
    mode: 'auto' | 'rule-based';
    waterSimulation: WaterSimulationInput;
  }) => Promise<{ fallbackReason?: string }>;
}

const PRESET_PROMPTS = [
  'Explain current water shortages and quantify what happens if pipeline losses are reduced.',
  'Identify all critical infrastructure gaps and rank top engineering priorities.',
  'Compare saved development scenarios and budget cost-benefit estimates.',
  'Analyze 10-year and 20-year population growth impacts on village utilities.',
  'Generate a concise executive village development summary for competition judges.',
];

export function AIAssistantView({
  snapshot,
  activeWaterSim,
  onAsk,
}: AIAssistantViewProps) {
  const [prompt, setPrompt] = useState('');
  const [mode, setMode] = useState<'auto' | 'rule-based'>('auto');
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const waterResult = runWaterSimulation(activeWaterSim);
  const kpis = computeVillageKPIs(
    snapshot.village,
    snapshot.infrastructure,
    snapshot.developmentProjects.map((p) => p.progressPct),
  );
  const totalBudget = snapshot.budgetItems.reduce(
    (sum, item) => sum + item.quantity * item.unitPriceInr,
    0,
  );

  const submitPrompt = async (text: string) => {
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

  return (
    <div className="space-y-6">
      <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between border-b border-slate-800/80 pb-6">
        <div>
          <p className="text-xs font-medium text-cyan-300/90">
            Data-Grounded Village Analyst ·{' '}
            {snapshot.runtime.geminiConfigured
              ? 'Gemini API Available + Deterministic Rule Fallback'
              : 'Deterministic Rule Engine Active (Zero Paid API Required)'}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-white">
            AI Village Assistant
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-400">
            Every recommendation is strictly grounded in your live SQLite assets, active water
            simulation outputs, and itemized budget estimates — never invented statistics.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0E1A2E] border border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => setMode('auto')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              mode === 'auto'
                ? 'bg-cyan-500 text-slate-950 font-semibold'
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
                ? 'bg-cyan-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Cpu className="h-3.5 w-3.5" /> Rule Engine Only
          </button>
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
              Live Grounding Context
            </h2>
            <p className="text-xs text-slate-400">
              Exact figures passed into the analyst right now:
            </p>
            <dl className="divide-y divide-slate-800/70 text-xs">
              <div className="py-2 flex justify-between">
                <dt className="text-slate-400">Active Sim Population</dt>
                <dd className="font-mono text-white tabular-nums">
                  {waterResult.inputs.population.toLocaleString('en-IN')}
                </dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-400">Water Availability</dt>
                <dd className="font-mono text-cyan-300 tabular-nums">
                  {waterResult.waterAvailabilityPct}% ({waterResult.stressCategory})
                </dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-400">Daily Water Shortage</dt>
                <dd className="font-mono text-rose-300 tabular-nums">
                  {waterResult.dailyShortageLpd.toLocaleString('en-IN')} L/d
                </dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-400">Critical Assets</dt>
                <dd className="font-mono text-amber-300 tabular-nums">
                  {kpis.criticalAssetCount} / {snapshot.infrastructure.length}
                </dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-400">Development Score</dt>
                <dd className="font-mono text-teal-300 tabular-nums">
                  {kpis.villageDevelopmentScore}/100
                </dd>
              </div>
              <div className="py-2 flex justify-between">
                <dt className="text-slate-400">Estimated Budget</dt>
                <dd className="font-mono text-white tabular-nums">
                  {formatInr(totalBudget)}
                </dd>
              </div>
            </dl>
          </div>

          <div className="rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-5 space-y-2.5">
            <h2 className="font-display text-sm font-semibold text-white">
              One-Click Analytical Prompts
            </h2>
            {PRESET_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => submitPrompt(q)}
                className="w-full text-left rounded-lg bg-[#08101E] border border-slate-800 hover:border-cyan-400/50 px-3.5 py-2.5 text-xs text-slate-300 hover:text-white transition-colors disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Interactive Analyst Feed & Input */}
        <div className="xl:col-span-8 rounded-xl bg-[#0E1A2E] border border-slate-800/90 p-6 flex flex-col justify-between min-h-[560px]">
          <div className="space-y-5 overflow-y-auto max-h-[460px] pr-1">
            {snapshot.recommendations.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Bot className="h-8 w-8 text-cyan-400 mx-auto" />
                <p className="text-sm font-medium text-white">
                  Ready to analyze {snapshot.village.name}
                </p>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Select a diagnostic prompt on the left or ask any question about water shortages,
                  infrastructure gaps, population forecasts, or budget trade-offs.
                </p>
              </div>
            ) : (
              snapshot.recommendations.map((rec) => (
                <article
                  key={rec.id}
                  className="border-b border-slate-800/80 pb-5 last:border-b-0 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-cyan-300">{rec.prompt}</span>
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
              placeholder="Ask about water deficits, critical infrastructure, budget priorities, or scenarios..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              disabled={loading}
              className="flex-1 rounded-lg bg-[#08101E] border border-slate-700 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !prompt.trim()}
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-sm font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap"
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
