import type {
  BudgetItem,
  InfrastructureAsset,
  PopulationProjectionResult,
  SimulationScenario,
  VillageProfile,
  WaterForecastPoint,
  WaterSimulationInput,
  WaterSimulationResult,
} from './types';

/**
 * Pure deterministic simulation & analytics engine for DIGITALTWIN VILLAGE.
 * All formulas are transparent, reproducible, and unit-tested.
 */

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Exponential/compound population model: P(t) = P0 * (1 + r)^t
 */
export function projectPopulationAtYear(
  currentPopulation: number,
  annualGrowthRatePct: number,
  yearsAhead: number,
): number {
  const safePop = Math.max(0, Number.isFinite(currentPopulation) ? currentPopulation : 0);
  const safeRate = clampNumber(annualGrowthRatePct, -5, 15) / 100;
  const safeYears = Math.max(0, Number.isFinite(yearsAhead) ? yearsAhead : 0);
  return Math.round(safePop * Math.pow(1 + safeRate, safeYears));
}

/**
 * Water Management Simulator
 *
 * Transparent formulas:
 * 1. Net Daily Demand (L/day) = Population * Per-Capita Consumption (LPCD)
 * 2. Effective Delivered Supply (L/day) = Available Supply * (1 - Distribution Loss / 100)
 * 3. Distribution Loss Volume (L/day) = Available Supply * (Distribution Loss / 100)
 * 4. Gross Supply Required (L/day) = Net Daily Demand / max(0.05, 1 - Distribution Loss / 100)
 * 5. Daily Shortage (L/day) = max(0, Net Daily Demand - Effective Delivered Supply)
 * 6. Daily Surplus (L/day) = max(0, Effective Delivered Supply - Net Daily Demand)
 * 7. Water Availability (%) = Net Daily Demand === 0 ? 100 : min(150, (Effective Delivered Supply / Net Daily Demand) * 100)
 */
export function runWaterSimulation(
  rawInput: WaterSimulationInput,
  baseYear: number = 2026,
): WaterSimulationResult {
  const population = Math.round(clampNumber(rawInput.population, 100, 500000));
  const consumptionPerPersonLpd = clampNumber(rawInput.consumptionPerPersonLpd, 20, 300);
  const availableSupplyLpd = Math.round(clampNumber(rawInput.availableSupplyLpd, 0, 100000000));
  const distributionLossPct = clampNumber(rawInput.distributionLossPct, 0, 75);
  const annualGrowthRatePct = clampNumber(rawInput.annualGrowthRatePct, -2, 12);

  const deliveryEfficiency = Math.max(0.05, 1 - distributionLossPct / 100);
  const netDailyDemandLpd = Math.round(population * consumptionPerPersonLpd);
  const effectiveSupplyLpd = Math.round(availableSupplyLpd * deliveryEfficiency);
  const lossVolumeLpd = Math.round(availableSupplyLpd - effectiveSupplyLpd);
  const grossRequiredSupplyLpd = Math.round(netDailyDemandLpd / deliveryEfficiency);

  const dailyShortageLpd = Math.max(0, netDailyDemandLpd - effectiveSupplyLpd);
  const dailySurplusLpd = Math.max(0, effectiveSupplyLpd - netDailyDemandLpd);
  const waterAvailabilityPct =
    netDailyDemandLpd === 0
      ? 100
      : Number(Math.min(150, (effectiveSupplyLpd / netDailyDemandLpd) * 100).toFixed(1));

  let stressCategory: WaterSimulationResult['stressCategory'] = 'Secure';
  if (waterAvailabilityPct < 75) {
    stressCategory = 'Critical Deficit';
  } else if (waterAvailabilityPct < 92) {
    stressCategory = 'Stressed';
  } else if (waterAvailabilityPct < 105) {
    stressCategory = 'Watch';
  }

  const horizons = [0, 5, 10, 20];
  const forecasts: WaterForecastPoint[] = horizons.map((horizonYears) => {
    const projectedPopulation = projectPopulationAtYear(
      population,
      annualGrowthRatePct,
      horizonYears,
    );
    const netDemandLpd = Math.round(projectedPopulation * consumptionPerPersonLpd);
    const requiredGrossLpd = Math.round(netDemandLpd / deliveryEfficiency);
    const shortageLpd = Math.max(0, netDemandLpd - effectiveSupplyLpd);
    const availabilityPct =
      netDemandLpd === 0
        ? 100
        : Number(Math.min(150, (effectiveSupplyLpd / netDemandLpd) * 100).toFixed(1));
    return {
      horizonYears,
      year: baseYear + horizonYears,
      projectedPopulation,
      requiredGrossLpd,
      netDemandLpd,
      effectiveSupplyLpd,
      shortageLpd,
      availabilityPct,
    };
  });

  const recommendations: string[] = [];
  if (distributionLossPct > 15) {
    const recoverableLpd = Math.round(
      availableSupplyLpd * ((distributionLossPct - 10) / 100),
    );
    recommendations.push(
      `Pipeline leak rehabilitation reducing loss from ${distributionLossPct.toFixed(1)}% to 10% can recover ${recoverableLpd.toLocaleString('en-IN')} L/day without new extraction.`,
    );
  }
  if (dailyShortageLpd > 0) {
    const extraGrossNeeded = Math.round(dailyShortageLpd / deliveryEfficiency);
    recommendations.push(
      `Expand daily source capacity by at least ${extraGrossNeeded.toLocaleString('en-IN')} L/day gross (overhead storage + rainwater recharge) to eliminate the ${dailyShortageLpd.toLocaleString('en-IN')} L/day deficit.`,
    );
  }
  const tenYearForecast = forecasts.find((f) => f.horizonYears === 10);
  if (tenYearForecast && tenYearForecast.shortageLpd > 0) {
    recommendations.push(
      `By ${tenYearForecast.year}, projected population (${tenYearForecast.projectedPopulation.toLocaleString('en-IN')}) will require ${tenYearForecast.requiredGrossLpd.toLocaleString('en-IN')} L/day gross supply — plan phased storage expansion now.`,
    );
  }
  if (consumptionPerPersonLpd < 55) {
    recommendations.push(
      `Current per-capita allocation (${consumptionPerPersonLpd} LPCD) is below the 55 LPCD Jal Jeevan Mission rural benchmark; target at least 55–70 LPCD for resilient household supply.`,
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      `Current water balance is secure (${waterAvailabilityPct}% availability). Install smart bulk flow meters at main risers to sustain low distribution losses under future growth.`,
    );
  }

  return {
    inputs: {
      population,
      consumptionPerPersonLpd,
      availableSupplyLpd,
      distributionLossPct,
      annualGrowthRatePct,
    },
    netDailyDemandLpd,
    grossRequiredSupplyLpd,
    effectiveSupplyLpd,
    lossVolumeLpd,
    dailyShortageLpd,
    dailySurplusLpd,
    waterAvailabilityPct,
    stressCategory,
    forecasts,
    recommendations,
  };
}

/**
 * Population Prediction Engine (5-year, 10-year, 20-year horizons + annual curve)
 */
export function runPopulationProjection(
  currentPopulation: number,
  currentHouseholds: number,
  annualGrowthRatePct: number,
  perCapitaWaterLpd: number = 70,
  baseYear: number = 2026,
): PopulationProjectionResult {
  const safePop = Math.max(1, Math.round(currentPopulation));
  const safeHH = Math.max(1, Math.round(currentHouseholds));
  const avgHouseholdSize = Number((safePop / safeHH).toFixed(2));
  const safeRate = clampNumber(annualGrowthRatePct, -3, 12);

  const year5Population = projectPopulationAtYear(safePop, safeRate, 5);
  const year10Population = projectPopulationAtYear(safePop, safeRate, 10);
  const year20Population = projectPopulationAtYear(safePop, safeRate, 20);

  const series: PopulationProjectionResult['series'] = [];
  for (let y = 0; y <= 20; y += 2) {
    const pop = projectPopulationAtYear(safePop, safeRate, y);
    series.push({
      year: baseYear + y,
      yearsAhead: y,
      population: pop,
      households: Math.round(pop / avgHouseholdSize),
      projectedWaterDemandLpd: Math.round(pop * perCapitaWaterLpd),
    });
  }

  return {
    currentPopulation: safePop,
    currentHouseholds: safeHH,
    avgHouseholdSize,
    annualGrowthRatePct: safeRate,
    year5Population,
    year10Population,
    year20Population,
    year5Households: Math.round(year5Population / avgHouseholdSize),
    year10Households: Math.round(year10Population / avgHouseholdSize),
    year20Households: Math.round(year20Population / avgHouseholdSize),
    series,
  };
}

/**
 * Budget Planning & Cost-Benefit Engine
 */
export interface BudgetSummary {
  totalBudgetInr: number;
  weightedBenefitScore: number;
  costPerBeneficiaryInr: number;
  sectorBreakdown: Array<{
    sector: string;
    totalInr: number;
    sharePct: number;
    itemCount: number;
    avgBenefitScore: number;
  }>;
  scenarioTotals: Array<{
    scenarioName: string;
    totalInr: number;
    itemCount: number;
    avgBenefitScore: number;
    benefitPerLakhInr: number;
  }>;
}

export function calculateBudgetSummary(
  items: BudgetItem[],
  population: number,
): BudgetSummary {
  const safePop = Math.max(1, population);
  let totalBudgetInr = 0;
  let weightedBenefitAccumulator = 0;

  const sectorMap = new Map<
    string,
    { totalInr: number; itemCount: number; benefitSum: number }
  >();
  const scenarioMap = new Map<
    string,
    { totalInr: number; itemCount: number; benefitSum: number }
  >();

  for (const item of items) {
    const lineTotal = Math.max(0, item.quantity) * Math.max(0, item.unitPriceInr);
    totalBudgetInr += lineTotal;
    weightedBenefitAccumulator += lineTotal * clampNumber(item.expectedBenefitScore, 0, 100);

    const sec = sectorMap.get(item.sector) ?? {
      totalInr: 0,
      itemCount: 0,
      benefitSum: 0,
    };
    sec.totalInr += lineTotal;
    sec.itemCount += 1;
    sec.benefitSum += item.expectedBenefitScore;
    sectorMap.set(item.sector, sec);

    const scen = scenarioMap.get(item.scenarioName) ?? {
      totalInr: 0,
      itemCount: 0,
      benefitSum: 0,
    };
    scen.totalInr += lineTotal;
    scen.itemCount += 1;
    scen.benefitSum += item.expectedBenefitScore;
    scenarioMap.set(item.scenarioName, scen);
  }

  const weightedBenefitScore =
    totalBudgetInr > 0
      ? Number((weightedBenefitAccumulator / totalBudgetInr).toFixed(1))
      : 0;

  const sectorBreakdown = Array.from(sectorMap.entries())
    .map(([sector, data]) => ({
      sector,
      totalInr: Math.round(data.totalInr),
      sharePct:
        totalBudgetInr > 0
          ? Number(((data.totalInr / totalBudgetInr) * 100).toFixed(1))
          : 0,
      itemCount: data.itemCount,
      avgBenefitScore: Number((data.benefitSum / data.itemCount).toFixed(1)),
    }))
    .sort((a, b) => b.totalInr - a.totalInr);

  const scenarioTotals = Array.from(scenarioMap.entries())
    .map(([scenarioName, data]) => {
      const avgBenefitScore = Number((data.benefitSum / data.itemCount).toFixed(1));
      const lakhs = data.totalInr / 100000;
      return {
        scenarioName,
        totalInr: Math.round(data.totalInr),
        itemCount: data.itemCount,
        avgBenefitScore,
        benefitPerLakhInr: lakhs > 0 ? Number((avgBenefitScore / lakhs).toFixed(2)) : 0,
      };
    })
    .sort((a, b) => a.totalInr - b.totalInr);

  return {
    totalBudgetInr: Math.round(totalBudgetInr),
    weightedBenefitScore,
    costPerBeneficiaryInr: Math.round(totalBudgetInr / safePop),
    sectorBreakdown,
    scenarioTotals,
  };
}

/**
 * Village Composite KPI Calculations
 *
 * Village Development Score (0-100) uses a transparent, weighted average of 4 measured components:
 * - Infrastructure Health Index (35%): mean conditionScore across all registered assets
 * - Water Security Index (30%): min(100, waterAvailabilityPct)
 * - Clean Energy Share (20%): min(100, (solarGenerationKwh / dailyEnergyDemandKwh) * 100)
 * - Active Project Execution (15%): mean progressPct across development projects
 */
export interface VillageKPIs {
  infrastructureHealthPct: number;
  criticalAssetCount: number;
  waterAvailabilityPct: number;
  dailyWaterDemandLpd: number;
  dailyWaterShortageLpd: number;
  solarSharePct: number;
  activeProjectCount: number;
  villageDevelopmentScore: number;
  scoreBreakdown: {
    infrastructureWeight: number;
    waterWeight: number;
    energyWeight: number;
    projectsWeight: number;
  };
}

export function computeVillageKPIs(
  village: VillageProfile,
  infrastructure: InfrastructureAsset[],
  projectProgressValues: number[],
): VillageKPIs {
  const waterSim = runWaterSimulation({
    population: village.totalPopulation,
    consumptionPerPersonLpd: village.perCapitaWaterLiters,
    availableSupplyLpd: village.dailyWaterSupplyLiters,
    distributionLossPct: village.distributionLossPct,
    annualGrowthRatePct: village.annualGrowthRatePct,
  });

  const infrastructureHealthPct =
    infrastructure.length === 0
      ? 0
      : Number(
          (
            infrastructure.reduce((acc, a) => acc + clampNumber(a.conditionScore, 0, 100), 0) /
            infrastructure.length
          ).toFixed(1),
        );

  const criticalAssetCount = infrastructure.filter(
    (a) => a.condition === 'Critical' || a.priority === 'Urgent',
  ).length;

  const solarSharePct =
    village.dailyEnergyDemandKwh <= 0
      ? 0
      : Number(
          Math.min(100, (village.solarGenerationKwh / village.dailyEnergyDemandKwh) * 100).toFixed(
            1,
          ),
        );

  const avgProjectProgress =
    projectProgressValues.length === 0
      ? 0
      : projectProgressValues.reduce((acc, p) => acc + clampNumber(p, 0, 100), 0) /
        projectProgressValues.length;

  const waterScore = Math.min(100, waterSim.waterAvailabilityPct);
  const villageDevelopmentScore = Number(
    (
      infrastructureHealthPct * 0.35 +
      waterScore * 0.3 +
      solarSharePct * 0.2 +
      avgProjectProgress * 0.15
    ).toFixed(1),
  );

  return {
    infrastructureHealthPct,
    criticalAssetCount,
    waterAvailabilityPct: waterSim.waterAvailabilityPct,
    dailyWaterDemandLpd: waterSim.netDailyDemandLpd,
    dailyWaterShortageLpd: waterSim.dailyShortageLpd,
    solarSharePct,
    activeProjectCount: projectProgressValues.length,
    villageDevelopmentScore,
    scoreBreakdown: {
      infrastructureWeight: Number((infrastructureHealthPct * 0.35).toFixed(1)),
      waterWeight: Number((waterScore * 0.3).toFixed(1)),
      energyWeight: Number((solarSharePct * 0.2).toFixed(1)),
      projectsWeight: Number((avgProjectProgress * 0.15).toFixed(1)),
    },
  };
}

export function compareScenarios(scenarios: SimulationScenario[]): Array<{
  name: string;
  availabilityPct: number;
  dailyShortageLpd: number;
  estimatedCapexInr: number;
  efficiencyIndex: number;
}> {
  return scenarios.map((s) => {
    const capexLakhs = Math.max(0.5, s.estimatedCapexInr / 100000);
    const efficiencyIndex = Number((s.availabilityPct / capexLakhs).toFixed(2));
    return {
      name: s.name,
      availabilityPct: s.availabilityPct,
      dailyShortageLpd: s.dailyShortageLpd,
      estimatedCapexInr: s.estimatedCapexInr,
      efficiencyIndex,
    };
  });
}

export function formatInr(amount: number): string {
  const rounded = Math.round(amount);
  if (rounded >= 10000000) {
    return `₹${(rounded / 10000000).toFixed(2)} Cr`;
  }
  if (rounded >= 100000) {
    return `₹${(rounded / 100000).toFixed(2)} L`;
  }
  return `₹${rounded.toLocaleString('en-IN')}`;
}
