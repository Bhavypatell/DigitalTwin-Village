import {
  calculateBudgetSummary,
  computeVillageKPIs,
  formatInr,
  runPopulationProjection,
  runWaterSimulation,
} from './simulation';
import type {
  BudgetItem,
  DevelopmentProject,
  InfrastructureAsset,
  SimulationScenario,
  VillageProfile,
} from './types';

export interface RuleAnalysisContext {
  village: VillageProfile;
  infrastructure: InfrastructureAsset[];
  projects: DevelopmentProject[];
  budgetItems: BudgetItem[];
  scenarios: SimulationScenario[];
  latestWaterSimulation?: {
    population: number;
    consumptionPerPersonLpd: number;
    availableSupplyLpd: number;
    distributionLossPct: number;
    annualGrowthRatePct: number;
  };
}

/**
 * Deterministic rule-based Village Analyst.
 * Never invents statistics: every single number cited is computed directly from the database snapshot.
 */
export function generateDeterministicVillageAnalysis(
  question: string,
  ctx: RuleAnalysisContext,
): string {
  const q = question.toLowerCase();
  const waterInput = ctx.latestWaterSimulation ?? {
    population: ctx.village.totalPopulation,
    consumptionPerPersonLpd: ctx.village.perCapitaWaterLiters,
    availableSupplyLpd: ctx.village.dailyWaterSupplyLiters,
    distributionLossPct: ctx.village.distributionLossPct,
    annualGrowthRatePct: ctx.village.annualGrowthRatePct,
  };

  const water = runWaterSimulation(waterInput);
  const pop = runPopulationProjection(
    ctx.village.totalPopulation,
    ctx.village.totalHouseholds,
    ctx.village.annualGrowthRatePct,
    ctx.village.perCapitaWaterLiters,
  );
  const kpis = computeVillageKPIs(
    ctx.village,
    ctx.infrastructure,
    ctx.projects.map((p) => p.progressPct),
  );
  const budget = calculateBudgetSummary(ctx.budgetItems, ctx.village.totalPopulation);

  const criticalAssets = ctx.infrastructure.filter(
    (a) => a.condition === 'Critical' || a.priority === 'Urgent',
  );
  const moderateAssets = ctx.infrastructure.filter((a) => a.condition === 'Moderate');
  const demoDisclaimer = ctx.village.isDemoData
    ? 'Note: Metrics below are calculated from the loaded demonstration dataset for ' +
      ctx.village.name +
      ' (cost figures are planning estimates).'
    : 'Metrics below reflect current village registry records.';

  const sections: string[] = [];

  if (q.includes('water') || q.includes('shortage') || q.includes('supply') || q.includes('loss')) {
    const f10 = water.forecasts.find((f) => f.horizonYears === 10);
    sections.push(
      `Water Balance Analysis (${ctx.village.name})\n` +
        `• Net daily demand: ${water.netDailyDemandLpd.toLocaleString('en-IN')} L/day (${water.inputs.population.toLocaleString('en-IN')} residents × ${water.inputs.consumptionPerPersonLpd} LPCD).\n` +
        `• Effective delivered supply: ${water.effectiveSupplyLpd.toLocaleString('en-IN')} L/day out of ${water.inputs.availableSupplyLpd.toLocaleString('en-IN')} L/day gross (${water.inputs.distributionLossPct}% distribution loss = ${water.lossVolumeLpd.toLocaleString('en-IN')} L/day lost).\n` +
        `• Current status: ${water.stressCategory} — ${water.waterAvailabilityPct}% availability` +
        (water.dailyShortageLpd > 0
          ? ` with a daily shortage of ${water.dailyShortageLpd.toLocaleString('en-IN')} L/day.`
          : ` with a daily surplus of ${water.dailySurplusLpd.toLocaleString('en-IN')} L/day.`) +
        (f10
          ? `\n• 10-year outlook (${f10.year}): projected population ${f10.projectedPopulation.toLocaleString('en-IN')} will need ${f10.requiredGrossLpd.toLocaleString('en-IN')} L/day gross supply (projected shortage ${f10.shortageLpd.toLocaleString('en-IN')} L/day if supply remains unchanged).`
          : ''),
    );
    sections.push(
      `Recommended Water Actions\n` +
        water.recommendations.map((r, i) => `${i + 1}. ${r}`).join('\n'),
    );
  } else if (
    q.includes('infra') ||
    q.includes('gap') ||
    q.includes('critical') ||
    q.includes('priority') ||
    q.includes('health')
  ) {
    sections.push(
      `Infrastructure Condition & Priority Audit\n` +
        `• Average infrastructure health across ${ctx.infrastructure.length} assets: ${kpis.infrastructureHealthPct}%.\n` +
        `• Critical / urgent assets requiring immediate intervention (${criticalAssets.length}):\n` +
        (criticalAssets.length > 0
          ? criticalAssets
              .map(
                (a) =>
                  `  - ${a.name} (${a.code}, ${a.category}): ${a.condition} (${a.conditionScore}/100), Priority: ${a.priority}, Status: ${a.status}.`,
              )
              .join('\n')
          : '  - No assets are currently flagged as Critical or Urgent.') +
        (moderateAssets.length > 0
          ? `\n• Watchlist assets in Moderate condition (${moderateAssets.length}): ${moderateAssets.map((a) => `${a.name} (${a.conditionScore}/100)`).join(', ')}.`
          : ''),
    );
  } else if (
    q.includes('scenario') ||
    q.includes('budget') ||
    q.includes('cost') ||
    q.includes('compare')
  ) {
    const scenLines =
      ctx.scenarios.length > 0
        ? ctx.scenarios
            .map(
              (s) =>
                `• ${s.name}: Availability ${s.availabilityPct}%, Shortage ${s.dailyShortageLpd.toLocaleString('en-IN')} L/day, Loss ${s.distributionLossPct}%, Estimated CAPEX ${formatInr(s.estimatedCapexInr)}.`,
            )
            .join('\n')
        : '• No saved simulation scenarios found yet. Save scenarios in the Water Simulator to compare them side-by-side.';

    const bestScenario = [...ctx.scenarios].sort((a, b) => {
      if (a.dailyShortageLpd !== b.dailyShortageLpd) {
        return a.dailyShortageLpd - b.dailyShortageLpd;
      }
      return a.estimatedCapexInr - b.estimatedCapexInr;
    })[0];

    sections.push(
      `Budget & Scenario Comparison (Estimates)\n` +
        `• Total estimated capital budget across ${ctx.budgetItems.length} line items: ${formatInr(budget.totalBudgetInr)} (${formatInr(budget.costPerBeneficiaryInr)} per resident, weighted impact score ${budget.weightedBenefitScore}/100).\n` +
        `• Largest sector allocation: ${budget.sectorBreakdown[0]?.sector ?? 'N/A'} (${budget.sectorBreakdown[0]?.sharePct ?? 0}% — ${formatInr(budget.sectorBreakdown[0]?.totalInr ?? 0)}).\n` +
        `\nSaved Simulation Scenarios:\n${scenLines}` +
        (bestScenario
          ? `\n• Lowest-deficit scenario: "${bestScenario.name}" achieves ${bestScenario.availabilityPct}% water availability with estimated CAPEX of ${formatInr(bestScenario.estimatedCapexInr)}.`
          : ''),
    );
  } else if (q.includes('population') || q.includes('growth') || q.includes('forecast')) {
    sections.push(
      `Population Growth Projection (${ctx.village.name})\n` +
        `• Current baseline: ${pop.currentPopulation.toLocaleString('en-IN')} residents across ${pop.currentHouseholds.toLocaleString('en-IN')} households (${pop.avgHouseholdSize} persons/household) at ${pop.annualGrowthRatePct}% annual growth.\n` +
        `• 5-year projection: ${pop.year5Population.toLocaleString('en-IN')} residents (${pop.year5Households.toLocaleString('en-IN')} households).\n` +
        `• 10-year projection: ${pop.year10Population.toLocaleString('en-IN')} residents (${pop.year10Households.toLocaleString('en-IN')} households).\n` +
        `• 20-year projection: ${pop.year20Population.toLocaleString('en-IN')} residents (${pop.year20Households.toLocaleString('en-IN')} households), increasing net daily water demand to ${Math.round(pop.year20Population * ctx.village.perCapitaWaterLiters).toLocaleString('en-IN')} L/day.`,
    );
  } else {
    // Comprehensive development summary
    sections.push(
      `Executive Development Summary — ${ctx.village.name}\n` +
        `• Village Development Score: ${kpis.villageDevelopmentScore}/100 (Infrastructure ${kpis.infrastructureHealthPct}%, Water Security ${kpis.waterAvailabilityPct}%, Clean Solar Share ${kpis.solarSharePct}%).\n` +
        `• Demographics: ${pop.currentPopulation.toLocaleString('en-IN')} residents (${pop.currentHouseholds.toLocaleString('en-IN')} households), projected to reach ${pop.year10Population.toLocaleString('en-IN')} in 10 years at ${pop.annualGrowthRatePct}% annual growth.\n` +
        `• Water System: ${water.stressCategory} — net demand ${water.netDailyDemandLpd.toLocaleString('en-IN')} L/day vs effective supply ${water.effectiveSupplyLpd.toLocaleString('en-IN')} L/day (${water.dailyShortageLpd > 0 ? `deficit ${water.dailyShortageLpd.toLocaleString('en-IN')} L/day` : `surplus ${water.dailySurplusLpd.toLocaleString('en-IN')} L/day`}).\n` +
        `• Priority Infrastructure Gaps: ${criticalAssets.length} critical/urgent asset(s) — ${criticalAssets.map((a) => a.name).join(', ') || 'None'}.\n` +
        `• Estimated Development Budget: ${formatInr(budget.totalBudgetInr)} across ${ctx.budgetItems.length} estimated items.`,
    );
    sections.push(
      `Top 3 Data-Backed Priorities\n` +
        `1. Rehabilitate critical assets first: ${criticalAssets.slice(0, 2).map((a) => `${a.name} (${a.conditionScore}/100)`).join(' and ') || 'Maintain routine preventive inspections'}.\n` +
        `2. ${water.recommendations[0]}\n` +
        `3. Expand solar microgrid output (currently ${ctx.village.solarGenerationKwh.toLocaleString('en-IN')} kWh/day covering ${kpis.solarSharePct}% of the ${ctx.village.dailyEnergyDemandKwh.toLocaleString('en-IN')} kWh/day load) to lower pumping costs.`,
    );
  }

  return `${sections.join('\n\n')}\n\n${demoDisclaimer}`;
}
