import type {
  ActivityLogItem,
  AlertSeverity,
  BudgetItem,
  ElectricitySimulationInput,
  ElectricitySimulationResult,
  HouseholdWardRecord,
  HouseholdWaterBreakdown,
  InfrastructureAsset,
  PopulationProjectionResult,
  VillageProfile,
  VillageSnapshot,
  WasteRecord,
  WasteSimulationResult,
  WaterForecastPoint,
  WaterSimulationInput,
  WaterSimulationResult,
  WhatIfScenarioInput,
  WhatIfScenarioResult,
} from './types';

export const BASE_YEAR = 2026;

export function roundTo(value: number, decimals = 1): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function projectPopulationValue(
  basePopulation: number,
  annualGrowthRatePct: number,
  yearsAhead: number,
): number {
  const rate = Math.max(-5, Math.min(15, annualGrowthRatePct)) / 100;
  return Math.round(basePopulation * Math.pow(1 + rate, yearsAhead));
}

export function runWaterSimulation(
  input: WaterSimulationInput,
  baseYear = BASE_YEAR,
): WaterSimulationResult {
  const population = Math.max(100, Math.round(input.population));
  const consumptionPerPersonLpd = Math.max(20, Math.min(250, input.consumptionPerPersonLpd));
  const availableSupplyLpd = Math.max(1000, Math.round(input.availableSupplyLpd));
  const distributionLossPct = Math.max(0, Math.min(60, input.distributionLossPct));
  const annualGrowthRatePct = Math.max(-2, Math.min(10, input.annualGrowthRatePct));

  const lossFraction = distributionLossPct / 100;
  const netDailyDemandLpd = Math.round(population * consumptionPerPersonLpd);
  const effectiveSupplyLpd = Math.round(availableSupplyLpd * (1 - lossFraction));
  const lossVolumeLpd = availableSupplyLpd - effectiveSupplyLpd;
  const grossRequiredSupplyLpd = Math.round(
    netDailyDemandLpd / Math.max(0.1, 1 - lossFraction),
  );

  const dailyShortageLpd = Math.max(0, netDailyDemandLpd - effectiveSupplyLpd);
  const dailySurplusLpd = Math.max(0, effectiveSupplyLpd - netDailyDemandLpd);
  const waterAvailabilityPct =
    netDailyDemandLpd > 0 ? roundTo((effectiveSupplyLpd / netDailyDemandLpd) * 100, 1) : 100;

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
    const projectedPopulation = projectPopulationValue(
      population,
      annualGrowthRatePct,
      horizonYears,
    );
    const netDemand = Math.round(projectedPopulation * consumptionPerPersonLpd);
    const requiredGross = Math.round(netDemand / Math.max(0.1, 1 - lossFraction));
    const shortage = Math.max(0, netDemand - effectiveSupplyLpd);
    const availPct = netDemand > 0 ? roundTo((effectiveSupplyLpd / netDemand) * 100, 1) : 100;
    return {
      horizonYears,
      year: baseYear + horizonYears,
      projectedPopulation,
      requiredGrossLpd: requiredGross,
      netDemandLpd: netDemand,
      effectiveSupplyLpd,
      shortageLpd: shortage,
      availabilityPct: availPct,
    };
  });

  const recommendations: string[] = [];
  if (distributionLossPct > 15) {
    const targetLoss = 10;
    const savedLiters = Math.round(availableSupplyLpd * ((distributionLossPct - targetLoss) / 100));
    recommendations.push(
      `Reducing pipeline leakage from ${distributionLossPct}% to ${targetLoss}% recovers ~${savedLiters.toLocaleString()} L/day without drilling new borewells.`,
    );
  }
  if (dailyShortageLpd > 0) {
    const extraGrossNeeded = Math.round(dailyShortageLpd / Math.max(0.1, 1 - lossFraction));
    recommendations.push(
      `Current net shortage is ${dailyShortageLpd.toLocaleString()} L/day; add ~${extraGrossNeeded.toLocaleString()} L/day gross yield or combine leak repair with rainwater recharge.`,
    );
  } else {
    recommendations.push(
      `Present water supply covers current demand with a ${dailySurplusLpd.toLocaleString()} L/day operational buffer.`,
    );
  }

  const f10 = forecasts.find((f) => f.horizonYears === 10);
  if (f10 && f10.shortageLpd > 0) {
    recommendations.push(
      `By ${f10.year} (10-year horizon), projected population (${f10.projectedPopulation.toLocaleString()}) creates a ${f10.shortageLpd.toLocaleString()} L/day deficit unless storage and supply expand.`,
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

export function computeWaterStorageMetrics(
  village: VillageProfile,
  waterSim: WaterSimulationResult,
): {
  capacityLiters: number;
  currentStorageLiters: number;
  storageFillPct: number;
  reserveHours: number;
  litersPerHouseholdDay: number;
  isLowStorage: boolean;
} {
  const capacityLiters = Math.max(10000, village.waterStorageCapacityLiters || 185000);
  const currentStorageLiters = Math.max(
    0,
    Math.min(capacityLiters, village.currentWaterStorageLiters ?? Math.round(capacityLiters * 0.62)),
  );
  const storageFillPct = roundTo((currentStorageLiters / capacityLiters) * 100, 1);
  const hourlyDemand = Math.max(1, waterSim.netDailyDemandLpd / 24);
  const reserveHours = roundTo(currentStorageLiters / hourlyDemand, 1);
  const litersPerHouseholdDay = Math.round(
    waterSim.effectiveSupplyLpd / Math.max(1, village.totalHouseholds),
  );
  const isLowStorage = storageFillPct < 45 || reserveHours < 6;

  return {
    capacityLiters,
    currentStorageLiters,
    storageFillPct,
    reserveHours,
    litersPerHouseholdDay,
    isLowStorage,
  };
}

export function computeHouseholdWaterBreakdown(
  village: VillageProfile,
  households: HouseholdWardRecord[],
  waterSim: WaterSimulationResult,
): HouseholdWaterBreakdown[] {
  const totalWardHouseholds = households.reduce((acc, w) => acc + w.householdCount, 0) || village.totalHouseholds || 1;
  return households.map((ward) => {
    const share = ward.householdCount / totalWardHouseholds;
    const wardPop = Math.round(ward.householdCount * ward.avgMembers);
    const estimatedDailyDemandLpd = Math.round(wardPop * waterSim.inputs.consumptionPerPersonLpd);
    const pipedCoveragePct = roundTo((ward.pipedWaterConnected / Math.max(1, ward.householdCount)) * 100, 1);
    // Wards with lower piped coverage receive slightly less reliable pressurized supply
    const deliveryEfficiency = 0.85 + (pipedCoveragePct / 100) * 0.15;
    const estimatedSupplyLpd = Math.round(waterSim.effectiveSupplyLpd * share * deliveryEfficiency);
    const litersPerHouseholdDay = Math.round(estimatedSupplyLpd / Math.max(1, ward.householdCount));
    const ratio = estimatedDailyDemandLpd > 0 ? estimatedSupplyLpd / estimatedDailyDemandLpd : 1;
    const shortageRisk: HouseholdWaterBreakdown['shortageRisk'] =
      ratio < 0.88 || pipedCoveragePct < 82 ? 'Deficit' : ratio < 0.98 ? 'Watch' : 'Secure';
    return {
      wardName: ward.wardName,
      householdCount: ward.householdCount,
      pipedWaterConnected: ward.pipedWaterConnected,
      pipedCoveragePct,
      estimatedDailyDemandLpd,
      estimatedSupplyLpd,
      litersPerHouseholdDay,
      shortageRisk,
    };
  });
}

export function runElectricitySimulation(
  input: ElectricitySimulationInput,
): ElectricitySimulationResult {
  const households = Math.max(10, Math.round(input.households));
  const householdDailyKwh = Math.max(0.5, Math.min(20, input.householdDailyKwh));
  const civicAndAgriDemandKwh = Math.max(0, Math.round(input.civicAndAgriDemandKwh));
  const solarGenerationKwh = Math.max(0, Math.round(input.solarGenerationKwh));
  const gridSupplyKwh = Math.max(0, Math.round(input.gridSupplyKwh));
  const outageActive = Boolean(input.outageSimulated);

  const householdDemandKwh = Math.round(households * householdDailyKwh);
  const totalDemandKwh = householdDemandKwh + civicAndAgriDemandKwh;

  // During a simulated grid outage, only solar microgrid & battery reserve stays online
  const transformers = input.transformers ?? [];
  const faultedCount = transformers.filter(
    (t) => t.status === 'Fault' || t.status === 'Offline',
  ).length;
  const transformerDerate =
    transformers.length > 0 && faultedCount > 0
      ? Math.max(0.35, 1 - (faultedCount / transformers.length) * 0.45)
      : 1;

  const effectiveGridKwh = outageActive ? 0 : Math.round(gridSupplyKwh * transformerDerate);
  const effectiveSolarKwh = solarGenerationKwh;
  const totalAvailableKwh = effectiveSolarKwh + effectiveGridKwh;

  const shortageKwh = Math.max(0, totalDemandKwh - totalAvailableKwh);
  const surplusKwh = Math.max(0, totalAvailableKwh - totalDemandKwh);
  const availabilityPct =
    totalDemandKwh > 0 ? roundTo(Math.min(125, (totalAvailableKwh / totalDemandKwh) * 100), 1) : 100;
  const renewableSharePct =
    totalDemandKwh > 0 ? roundTo(Math.min(100, (effectiveSolarKwh / totalDemandKwh) * 100), 1) : 0;

  const peakTransformerLoadPct =
    transformers.length > 0
      ? Math.max(...transformers.map((t) => (outageActive ? 0 : t.loadPct)))
      : roundTo(Math.min(115, (totalDemandKwh / Math.max(1, totalAvailableKwh)) * 82), 1);
  const overloadedTransformers = transformers.filter(
    (t) => t.status === 'Overloaded' || t.status === 'Fault' || t.loadPct >= 88,
  ).length;

  let statusCategory: ElectricitySimulationResult['statusCategory'] = 'Stable';
  if (outageActive) {
    statusCategory = 'Grid Outage';
  } else if (shortageKwh > 0 || availabilityPct < 95) {
    statusCategory = 'Shortage';
  } else if (availabilityPct < 106 || peakTransformerLoadPct >= 88) {
    statusCategory = 'Tight Reserve';
  }

  // Deterministic 24-hour load & generation profile (sampled at 8 3-hour blocks)
  const demandCurve = [0.55, 0.48, 0.92, 1.08, 1.02, 1.18, 1.42, 0.85];
  const solarCurve = [0, 0, 0.25, 0.95, 1.25, 0.82, 0.08, 0];
  const hours = ['00:00', '03:00', '06:00', '09:00', '12:00', '15:00', '18:00', '21:00'];
  const avgDemandKw = totalDemandKwh / 24;
  const solarSum = solarCurve.reduce((a, b) => a + b, 0);
  const demandSum = demandCurve.reduce((a, b) => a + b, 0);

  const hourlyProfile = hours.map((hour, idx) => {
    const demandKw = roundTo((avgDemandKw * 8 * demandCurve[idx]) / demandSum, 1);
    const solarKw = roundTo(((effectiveSolarKwh / 3) * solarCurve[idx]) / Math.max(0.1, solarSum), 1);
    const gridCapKw = effectiveGridKwh / 24;
    const gridKw = outageActive ? 0 : roundTo(Math.min(gridCapKw * 1.35, Math.max(0, demandKw - solarKw)), 1);
    return { hour, demandKw, solarKw, gridKw };
  });

  const recommendations: string[] = [];
  if (outageActive) {
    recommendations.push(
      `Grid feeder outage simulated: Solar microgrid sustains ${renewableSharePct}% of village load (${effectiveSolarKwh.toLocaleString()} kWh/day). Prioritize PHC cold-chain, water pumps, and emergency LEDs.`,
    );
  }
  if (shortageKwh > 0) {
    const extraSolarKw = Math.ceil(shortageKwh / 4.6);
    recommendations.push(
      `Daily power deficit of ${shortageKwh.toLocaleString()} kWh/day detected; adding ~${extraSolarKw} kW solar PV + LiFePO4 battery storage closes the gap.`,
    );
  }
  if (peakTransformerLoadPct >= 85 || overloadedTransformers > 0) {
    recommendations.push(
      `Peak transformer load at ${peakTransformerLoadPct}% — shift agricultural pumping to midday solar peak (10:00–15:00) or install a secondary 250 kVA distribution transformer.`,
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      `Electricity supply is balanced (${availabilityPct}% availability, ${renewableSharePct}% solar share). Expand net-metered home rooftops to cut evening grid dependency.`,
    );
  }

  return {
    totalDemandKwh,
    householdDemandKwh,
    civicAndAgriDemandKwh,
    kwhPerHouseholdDay: roundTo(householdDemandKwh / households, 2),
    effectiveSolarKwh,
    effectiveGridKwh,
    totalAvailableKwh,
    shortageKwh,
    surplusKwh,
    availabilityPct,
    renewableSharePct,
    outageActive,
    peakTransformerLoadPct,
    overloadedTransformers,
    statusCategory,
    hourlyProfile,
    recommendations,
  };
}

export function buildDefaultElectricityInput(snapshot: VillageSnapshot): ElectricitySimulationInput {
  const { village, transformers } = snapshot;
  const households = Math.max(1, village.totalHouseholds);
  // ~72% of village energy is household consumption, ~28% civic/agriculture/pumps
  const householdDailyKwh = roundTo((village.dailyEnergyDemandKwh * 0.72) / households, 2);
  const civicAndAgriDemandKwh = Math.round(village.dailyEnergyDemandKwh * 0.28);
  return {
    households,
    householdDailyKwh,
    civicAndAgriDemandKwh,
    solarGenerationKwh: village.solarGenerationKwh,
    gridSupplyKwh: village.gridSupplyKwh || 1840,
    outageSimulated: village.outageSimulated,
    transformers,
  };
}

export function runWasteAnalysis(
  village: VillageProfile,
  wasteRecords: WasteRecord[],
): WasteSimulationResult {
  const totalDailyWasteKg =
    wasteRecords.length > 0
      ? roundTo(wasteRecords.reduce((acc, w) => acc + w.dailyWasteKg, 0), 1)
      : village.dailyWasteKg || 1455;
  const wetCompostKg =
    wasteRecords.length > 0
      ? roundTo(wasteRecords.reduce((acc, w) => acc + w.wetCompostKg, 0), 1)
      : roundTo(totalDailyWasteKg * 0.44, 1);
  const dryRecycledKg =
    wasteRecords.length > 0
      ? roundTo(wasteRecords.reduce((acc, w) => acc + w.dryRecycledKg, 0), 1)
      : roundTo(totalDailyWasteKg * 0.24, 1);
  const landfillKg =
    wasteRecords.length > 0
      ? roundTo(wasteRecords.reduce((acc, w) => acc + w.landfillKg, 0), 1)
      : roundTo(Math.max(0, totalDailyWasteKg - wetCompostKg - dryRecycledKg), 1);

  const perCapitaWasteKg = roundTo(totalDailyWasteKg / Math.max(1, village.totalPopulation), 3);
  const diversionRatePct =
    totalDailyWasteKg > 0
      ? roundTo(((wetCompostKg + dryRecycledKg) / totalDailyWasteKg) * 100, 1)
      : village.wasteRecycledPct;
  const avgCollectionCoveragePct =
    wasteRecords.length > 0
      ? roundTo(
          wasteRecords.reduce((acc, w) => acc + w.collectionCoveragePct, 0) / wasteRecords.length,
          1,
        )
      : 86;

  const avgSegregation =
    wasteRecords.length > 0
      ? wasteRecords.reduce((acc, w) => acc + w.segregationScore, 0) / wasteRecords.length
      : 72;

  const performanceScore = Math.round(
    Math.min(100, diversionRatePct * 0.48 + avgCollectionCoveragePct * 0.3 + avgSegregation * 0.22),
  );

  const overloadedWards = wasteRecords
    .filter((w) => w.status === 'Overloaded' || w.landfillKg / Math.max(1, w.dailyWasteKg) > 0.42)
    .map((w) => w.wardName);

  // Rural benchmark: >0.35 kg/person/day or >36% landfill share triggers excessive-waste attention
  const landfillPct = totalDailyWasteKg > 0 ? (landfillKg / totalDailyWasteKg) * 100 : 0;
  const excessiveWasteAlert =
    perCapitaWasteKg > 0.35 || landfillPct > 36 || overloadedWards.length > 0;

  const recommendations: string[] = [];
  if (overloadedWards.length > 0) {
    recommendations.push(
      `High unsegregated landfill load in ${overloadedWards.join(', ')} — deploy twin-bin door-to-door collection and add a local NADEP compost pit.`,
    );
  }
  if (diversionRatePct < 75) {
    recommendations.push(
      `Current waste diversion (compost + recycling) is ${diversionRatePct}%. Expanding wet-waste composting to 80% reduces landfill disposal by ~${Math.round(landfillKg * 0.4)} kg/day.`,
    );
  } else {
    recommendations.push(
      `Strong waste diversion at ${diversionRatePct}% — convert compost output into cooperative organic manure revenue for village farms.`,
    );
  }

  return {
    totalDailyWasteKg,
    perCapitaWasteKg,
    wetCompostKg,
    dryRecycledKg,
    landfillKg,
    diversionRatePct,
    avgCollectionCoveragePct,
    performanceScore,
    excessiveWasteAlert,
    overloadedWards,
    recommendations,
  };
}

export function runWhatIfScenario(
  snapshot: VillageSnapshot,
  input: WhatIfScenarioInput,
): WhatIfScenarioResult {
  const { village } = snapshot;
  const growthPct = Math.max(-10, Math.min(60, input.populationGrowthPct));
  const projectedPopulation = Math.round(village.totalPopulation * (1 + growthPct / 100));
  const projectedHouseholds = Math.max(100, Math.round(input.householdCount));

  // Baseline calculations
  const baseWater = runWaterSimulation({
    population: village.totalPopulation,
    consumptionPerPersonLpd: village.perCapitaWaterLiters,
    availableSupplyLpd: village.dailyWaterSupplyLiters,
    distributionLossPct: village.distributionLossPct,
    annualGrowthRatePct: village.annualGrowthRatePct,
  });
  const baseElec = runElectricitySimulation(buildDefaultElectricityInput(snapshot));

  // Scenario water calculations
  const lossFraction = village.distributionLossPct / 100;
  const projectedWaterDemandLpd = Math.round(projectedPopulation * village.perCapitaWaterLiters);
  const projectedWaterEffectiveSupplyLpd = Math.round(
    Math.max(10000, input.waterSupplyCapacityLpd) * (1 - lossFraction),
  );
  const projectedWaterShortageLpd = Math.max(
    0,
    projectedWaterDemandLpd - projectedWaterEffectiveSupplyLpd,
  );
  const projectedWaterAvailabilityPct =
    projectedWaterDemandLpd > 0
      ? roundTo((projectedWaterEffectiveSupplyLpd / projectedWaterDemandLpd) * 100, 1)
      : 100;

  // Scenario electricity calculations (each kW solar yields ~4.6 kWh/day in Gujarat/rural India)
  const baseKwhPerHh = baseElec.kwhPerHouseholdDay;
  const civicAgriScale = projectedPopulation / Math.max(1, village.totalPopulation);
  const projectedElecDemandKwh = Math.round(
    projectedHouseholds * baseKwhPerHh + baseElec.civicAndAgriDemandKwh * civicAgriScale,
  );
  const projectedSolarKwh = Math.round(Math.max(0, input.solarPanelCapacityKw) * 4.6);
  const projectedElecAvailableKwh = Math.round(
    Math.max(0, input.electricityGenerationKwh) + projectedSolarKwh,
  );
  const projectedElecShortageKwh = Math.max(0, projectedElecDemandKwh - projectedElecAvailableKwh);
  const projectedElecAvailabilityPct =
    projectedElecDemandKwh > 0
      ? roundTo(Math.min(130, (projectedElecAvailableKwh / projectedElecDemandKwh) * 100), 1)
      : 100;
  const projectedRenewableSharePct =
    projectedElecDemandKwh > 0
      ? roundTo(Math.min(100, (projectedSolarKwh / projectedElecDemandKwh) * 100), 1)
      : 0;

  // Infrastructure expansion requirements
  const extraPop = Math.max(0, projectedPopulation - village.totalPopulation);
  const extraHouseholds = Math.max(0, projectedHouseholds - village.totalHouseholds);
  const extraWaterCapacity = Math.max(0, input.waterSupplyCapacityLpd - village.dailyWaterSupplyLiters);
  const baseSolarKw = Math.round(village.solarGenerationKwh / 4.6);
  const extraSolarKw = Math.max(0, Math.round(input.solarPanelCapacityKw - baseSolarKw));

  const extraWaterTanks =
    projectedWaterShortageLpd > 0
      ? Math.ceil(projectedWaterShortageLpd / 100000)
      : extraWaterCapacity > 70000
        ? Math.ceil(extraWaterCapacity / 100000)
        : 0;
  const extraTransformers =
    projectedElecShortageKwh > 0 || extraHouseholds > 120
      ? Math.max(1, Math.ceil(Math.max(projectedElecShortageKwh / 650, extraHouseholds / 220)))
      : 0;
  const extraClassrooms = Math.ceil((extraPop * 0.14) / 35);
  const extraHealthBeds = Math.ceil(extraPop / 350);
  const extraCompostUnits = Math.ceil(extraPop / 800);

  // Transparent illustrative CAPEX estimate (INR)
  const waterInfraCost =
    extraWaterTanks * 2100000 + Math.round(extraWaterCapacity * 14);
  const solarInstallCost = extraSolarKw * 46000;
  const gridUpgradeCost = extraTransformers * 950000;
  const socialInfraCost = extraClassrooms * 650000 + extraHealthBeds * 280000 + extraCompostUnits * 220000;
  const estimatedExpensesInr = Math.round(
    waterInfraCost + solarInstallCost + gridUpgradeCost + socialInfraCost,
  );
  const budgetAllocatedInr = Math.max(0, Math.round(input.developmentBudgetInr));
  const remainingBudgetInr = budgetAllocatedInr - estimatedExpensesInr;
  const isOverBudget = remainingBudgetInr < 0;

  const breakdown = [
    { label: 'Water Supply & ESR Storage', costInr: waterInfraCost },
    { label: 'Solar PV & Storage Expansion', costInr: solarInstallCost },
    { label: 'Transformers & Feeder Upgrades', costInr: gridUpgradeCost },
    { label: 'Classrooms, PHC Beds & Waste Units', costInr: socialInfraCost },
  ].filter((item) => item.costInr > 0);

  const summaryNotes: string[] = [];
  if (projectedWaterShortageLpd > 0) {
    summaryNotes.push(
      `Water deficit of ${projectedWaterShortageLpd.toLocaleString()} L/day under +${growthPct}% population growth; add ${extraWaterTanks} elevated tank(s) or cut distribution loss.`,
    );
  } else {
    summaryNotes.push(
      `Water supply covers projected demand (${projectedWaterAvailabilityPct}% availability).`,
    );
  }
  if (projectedElecShortageKwh > 0) {
    summaryNotes.push(
      `Electricity shortfall of ${projectedElecShortageKwh.toLocaleString()} kWh/day; add ~${Math.ceil(projectedElecShortageKwh / 4.6)} kW solar or expand grid capacity.`,
    );
  } else {
    summaryNotes.push(
      `Electricity supply meets projected demand with ${projectedRenewableSharePct}% solar renewable contribution.`,
    );
  }
  if (isOverBudget) {
    summaryNotes.push(
      `Estimated CAPEX exceeds development budget by ₹${Math.abs(remainingBudgetInr).toLocaleString('en-IN')} — phase construction across two fiscal years.`,
    );
  } else {
    summaryNotes.push(
      `Estimated CAPEX stays within allocated budget with ₹${remainingBudgetInr.toLocaleString('en-IN')} remaining reserve.`,
    );
  }

  return {
    inputs: input,
    baseline: {
      population: village.totalPopulation,
      households: village.totalHouseholds,
      waterDemandLpd: baseWater.netDailyDemandLpd,
      waterEffectiveSupplyLpd: baseWater.effectiveSupplyLpd,
      waterShortageLpd: baseWater.dailyShortageLpd,
      electricityDemandKwh: baseElec.totalDemandKwh,
      electricityAvailableKwh: baseElec.totalAvailableKwh,
      electricityShortageKwh: baseElec.shortageKwh,
      solarGenerationKwh: village.solarGenerationKwh,
    },
    projected: {
      population: projectedPopulation,
      households: projectedHouseholds,
      waterDemandLpd: projectedWaterDemandLpd,
      waterEffectiveSupplyLpd: projectedWaterEffectiveSupplyLpd,
      waterShortageLpd: projectedWaterShortageLpd,
      waterAvailabilityPct: projectedWaterAvailabilityPct,
      electricityDemandKwh: projectedElecDemandKwh,
      electricityAvailableKwh: projectedElecAvailableKwh,
      electricityShortageKwh: projectedElecShortageKwh,
      electricityAvailabilityPct: projectedElecAvailabilityPct,
      solarGenerationKwh: projectedSolarKwh,
      renewableSharePct: projectedRenewableSharePct,
    },
    infrastructureRequirements: {
      extraWaterTanks,
      extraTransformers,
      extraClassrooms,
      extraHealthBeds,
      extraCompostUnits,
      extraSolarKw,
    },
    financials: {
      estimatedExpensesInr,
      budgetAllocatedInr,
      remainingBudgetInr,
      isOverBudget,
      breakdown,
    },
    comparisonSeries: [
      {
        metric: 'Water Demand (kL/d)',
        current: roundTo(baseWater.netDailyDemandLpd / 1000, 1),
        scenario: roundTo(projectedWaterDemandLpd / 1000, 1),
        unit: 'kL/d',
      },
      {
        metric: 'Water Supply (kL/d)',
        current: roundTo(baseWater.effectiveSupplyLpd / 1000, 1),
        scenario: roundTo(projectedWaterEffectiveSupplyLpd / 1000, 1),
        unit: 'kL/d',
      },
      {
        metric: 'Elec Demand (100 kWh)',
        current: roundTo(baseElec.totalDemandKwh / 100, 1),
        scenario: roundTo(projectedElecDemandKwh / 100, 1),
        unit: '×100 kWh',
      },
      {
        metric: 'Elec Supply (100 kWh)',
        current: roundTo(baseElec.totalAvailableKwh / 100, 1),
        scenario: roundTo(projectedElecAvailableKwh / 100, 1),
        unit: '×100 kWh',
      },
      {
        metric: 'Solar Output (100 kWh)',
        current: roundTo(village.solarGenerationKwh / 100, 1),
        scenario: roundTo(projectedSolarKwh / 100, 1),
        unit: '×100 kWh',
      },
    ],
    summaryNotes,
  };
}

export interface EvaluatedSmartAlert {
  code: string;
  title: string;
  detail: string;
  severity: AlertSeverity;
  category: string;
  relatedAssetId: number | null;
  relatedAssetCode: string | null;
}

export function evaluateSmartAlerts(snapshot: VillageSnapshot): EvaluatedSmartAlert[] {
  const { village, infrastructure, budgetItems, wasteRecords } = snapshot;
  const waterSim = runWaterSimulation({
    population: village.totalPopulation,
    consumptionPerPersonLpd: village.perCapitaWaterLiters,
    availableSupplyLpd: village.dailyWaterSupplyLiters,
    distributionLossPct: village.distributionLossPct,
    annualGrowthRatePct: village.annualGrowthRatePct,
  });
  const storage = computeWaterStorageMetrics(village, waterSim);
  const elecSim = runElectricitySimulation(buildDefaultElectricityInput(snapshot));
  const wasteSim = runWasteAnalysis(village, wasteRecords);
  const budget = summarizeBudget(budgetItems);

  const findAsset = (...codes: string[]) =>
    infrastructure.find((a) => codes.includes(a.code)) ?? null;
  const alerts: EvaluatedSmartAlert[] = [];

  // 1. Low water storage
  if (storage.isLowStorage) {
    const esr = findAsset('WATER-TANK-001', 'WTR-01');
    alerts.push({
      code: 'ALT-WATER-STORAGE',
      title: 'Low Elevated Water Tank Reserve',
      detail: `Current tank storage is ${storage.currentStorageLiters.toLocaleString()} L (${storage.storageFillPct}% of ${storage.capacityLiters.toLocaleString()} L capacity, ~${storage.reserveHours} hrs reserve).`,
      severity: storage.storageFillPct < 35 ? 'Critical' : 'Warning',
      category: 'Water',
      relatedAssetId: esr?.id ?? null,
      relatedAssetCode: esr?.code ?? 'WATER-TANK-001',
    });
  }

  // 2. Water shortage (baseline)
  if (waterSim.dailyShortageLpd > 0) {
    const esr = findAsset('WATER-TANK-001', 'WTR-01');
    alerts.push({
      code: 'ALT-WATER-SHORTAGE',
      title: `Daily Water Supply Deficit (${waterSim.dailyShortageLpd.toLocaleString()} L/day)`,
      detail: `Effective supply (${waterSim.effectiveSupplyLpd.toLocaleString()} L/day after ${village.distributionLossPct}% leakage) falls short of ${waterSim.netDailyDemandLpd.toLocaleString()} L/day demand (${waterSim.waterAvailabilityPct}% availability).`,
      severity: waterSim.waterAvailabilityPct < 82 ? 'Critical' : 'Warning',
      category: 'Water',
      relatedAssetId: esr?.id ?? null,
      relatedAssetCode: esr?.code ?? 'WATER-TANK-001',
    });
  }

  // 2b. Active backend water shortage simulation alert
  const activeSim = snapshot.activeWaterSimulation;
  if (activeSim && activeSim.simulationType === 'water') {
    const simOut = activeSim.outputs as Partial<WaterSimulationResult>;
    if (typeof simOut.dailyShortageLpd === 'number' && simOut.dailyShortageLpd > 0) {
      const esr = findAsset('WATER-TANK-001', 'WTR-01');
      alerts.push({
        code: 'ALT-SIM-WATER-SHORTAGE',
        title: `Simulated Water Shortage (${Math.round(simOut.dailyShortageLpd).toLocaleString()} L/day) — ${activeSim.label}`,
        detail: `Active backend simulation projects ${simOut.waterAvailabilityPct ?? 0}% availability (${simOut.stressCategory ?? 'Stressed'}). Simulated value — distinct from measured baseline.`,
        severity: (simOut.waterAvailabilityPct ?? 100) < 80 ? 'Critical' : 'Warning',
        category: 'Simulation',
        relatedAssetId: esr?.id ?? null,
        relatedAssetCode: esr?.code ?? 'WATER-TANK-001',
      });
    }
  }

  // 3. Electricity outage or shortage
  if (elecSim.outageActive) {
    const tx = findAsset('TRANSFORMER-001', 'ELC-01', 'SOLAR-001', 'ENG-01');
    alerts.push({
      code: 'ALT-ELEC-OUTAGE',
      title: 'Active 11kV Grid Power Outage Simulated',
      detail: `Grid supply offline; Solar microgrid supplies ${elecSim.effectiveSolarKwh.toLocaleString()} kWh/day (${elecSim.renewableSharePct}% of load). Deficit: ${elecSim.shortageKwh.toLocaleString()} kWh/day.`,
      severity: 'Critical',
      category: 'Electricity',
      relatedAssetId: tx?.id ?? null,
      relatedAssetCode: tx?.code ?? 'TRANSFORMER-001',
    });
  } else if (elecSim.shortageKwh > 0 || elecSim.overloadedTransformers > 0) {
    const tx = findAsset('TRANSFORMER-001', 'ELC-01', 'SOLAR-001', 'ENG-01');
    alerts.push({
      code: 'ALT-ELEC-STRESS',
      title:
        elecSim.shortageKwh > 0
          ? `Electricity Supply Deficit (${elecSim.shortageKwh.toLocaleString()} kWh/day)`
          : `Transformer Overload Detected (Peak ${elecSim.peakTransformerLoadPct}%)`,
      detail: `Availability ${elecSim.availabilityPct}% with ${elecSim.overloadedTransformers} stressed transformer unit(s). Load balancing or solar battery expansion recommended.`,
      severity: elecSim.shortageKwh > 250 || elecSim.peakTransformerLoadPct >= 92 ? 'Critical' : 'Warning',
      category: 'Electricity',
      relatedAssetId: tx?.id ?? null,
      relatedAssetCode: tx?.code ?? 'TRANSFORMER-001',
    });
  }

  // 4. Critical infrastructure damage
  for (const asset of infrastructure.filter((a) => a.condition === 'Critical')) {
    alerts.push({
      code: `ALT-CRIT-${asset.code}`,
      title: `Critical Condition: ${asset.name}`,
      detail: `${asset.code} scored ${asset.conditionScore}/100 (${asset.status}). ${asset.notes || 'Immediate field inspection required.'}`,
      severity: 'Critical',
      category: 'Infrastructure',
      relatedAssetId: asset.id,
      relatedAssetCode: asset.code,
    });
  }

  // 4b. Per-asset water supply disruptions (synced from SQLite waterStatus)
  for (const asset of infrastructure.filter(
    (a) => a.waterStatus === 'Shortage' || a.waterStatus === 'Disconnected',
  )) {
    alerts.push({
      code: `ALT-WATER-${asset.code}`,
      title: `Water ${asset.waterStatus}: ${asset.code} (${asset.name})`,
      detail: `${asset.code} in ${asset.wardName || 'Village Zone'} reports water status "${asset.waterStatus}". Dispatch water valve inspection crew.`,
      severity: asset.waterStatus === 'Disconnected' ? 'Critical' : 'Warning',
      category: 'Water',
      relatedAssetId: asset.id,
      relatedAssetCode: asset.code,
    });
  }

  // 4c. Per-asset electricity supply disruptions (synced from SQLite electricityStatus)
  for (const asset of infrastructure.filter(
    (a) => a.electricityStatus === 'Outage' || a.electricityStatus === 'Voltage Drop',
  )) {
    alerts.push({
      code: `ALT-ELEC-${asset.code}`,
      title: `Electricity ${asset.electricityStatus}: ${asset.code} (${asset.name})`,
      detail: `${asset.code} in ${asset.wardName || 'Village Zone'} reports electricity status "${asset.electricityStatus}". Inspect service drop and feeder phase.`,
      severity: asset.electricityStatus === 'Outage' ? 'Critical' : 'Warning',
      category: 'Electricity',
      relatedAssetId: asset.id,
      relatedAssetCode: asset.code,
    });
  }

  // 5. Maintenance requirements (non-critical assets flagged Maintenance Required or Moderate & High priority)
  const maintAssets = infrastructure.filter(
    (a) =>
      a.condition !== 'Critical' &&
      (a.status === 'Maintenance Required' || (a.condition === 'Moderate' && (a.priority === 'High' || a.priority === 'Urgent'))),
  );
  if (maintAssets.length > 0) {
    const first = maintAssets[0];
    alerts.push({
      code: 'ALT-MAINT-QUEUE',
      title: `${maintAssets.length} Asset(s) Scheduled for Preventive Maintenance`,
      detail: `${maintAssets.map((m) => `${m.code} (${m.name})`).join(', ')} require priority servicing to prevent degradation.`,
      severity: 'Warning',
      category: 'Maintenance',
      relatedAssetId: first.id,
      relatedAssetCode: first.code,
    });
  }

  // 6. Excessive waste generation / overloaded ward
  if (wasteSim.excessiveWasteAlert) {
    const wasteAsset = findAsset('WASTE-001', 'WST-01');
    alerts.push({
      code: 'ALT-WASTE-LOAD',
      title: 'Excessive Unsegregated Waste Load Detected',
      detail: `Village generates ${wasteSim.totalDailyWasteKg.toLocaleString()} kg/day (${wasteSim.landfillKg} kg/day landfill). ${
        wasteSim.overloadedWards.length > 0
          ? `Overloaded wards: ${wasteSim.overloadedWards.join(', ')}.`
          : 'Expand composting capacity.'
      }`,
      severity: wasteSim.overloadedWards.length >= 2 ? 'Critical' : 'Warning',
      category: 'Waste',
      relatedAssetId: wasteAsset?.id ?? null,
      relatedAssetCode: wasteAsset?.code ?? 'WASTE-001',
    });
  }

  // 7. Budget overrun check
  const allocated = village.allocatedBudgetInr || 11000000;
  if (budget.totalCostInr > allocated) {
    const overrun = budget.totalCostInr - allocated;
    const civic = findAsset('PANCHAYAT-001', 'CIV-01');
    alerts.push({
      code: 'ALT-BUDGET-OVERRUN',
      title: `Development Budget Overrun (+₹${Math.round(overrun).toLocaleString('en-IN')})`,
      detail: `Planned BOQ total (₹${Math.round(budget.totalCostInr).toLocaleString('en-IN')}) exceeds fiscal village grant allocation (₹${Math.round(allocated).toLocaleString('en-IN')}).`,
      severity: overrun > allocated * 0.18 ? 'Critical' : 'Warning',
      category: 'Budget',
      relatedAssetId: civic?.id ?? null,
      relatedAssetCode: civic?.code ?? 'PANCHAYAT-001',
    });
  }

  return alerts;
}

export function runPopulationProjection(
  currentPopulation: number,
  currentHouseholds: number,
  annualGrowthRatePct: number,
  perCapitaWaterLiters: number,
  baseYear = BASE_YEAR,
): PopulationProjectionResult {
  const avgHouseholdSize =
    currentHouseholds > 0 ? roundTo(currentPopulation / currentHouseholds, 2) : 4.65;

  const year5Population = projectPopulationValue(currentPopulation, annualGrowthRatePct, 5);
  const year10Population = projectPopulationValue(currentPopulation, annualGrowthRatePct, 10);
  const year20Population = projectPopulationValue(currentPopulation, annualGrowthRatePct, 20);

  const series = [0, 2, 5, 8, 10, 15, 20].map((yearsAhead) => {
    const pop = projectPopulationValue(currentPopulation, annualGrowthRatePct, yearsAhead);
    return {
      year: baseYear + yearsAhead,
      yearsAhead,
      population: pop,
      households: Math.max(1, Math.round(pop / avgHouseholdSize)),
      projectedWaterDemandLpd: Math.round(pop * perCapitaWaterLiters),
    };
  });

  return {
    currentPopulation,
    currentHouseholds,
    avgHouseholdSize,
    annualGrowthRatePct,
    year5Population,
    year10Population,
    year20Population,
    year5Households: Math.max(1, Math.round(year5Population / avgHouseholdSize)),
    year10Households: Math.max(1, Math.round(year10Population / avgHouseholdSize)),
    year20Households: Math.max(1, Math.round(year20Population / avgHouseholdSize)),
    series,
  };
}

export function summarizeBudget(items: BudgetItem[]): {
  totalCostInr: number;
  bySector: Array<{ sector: string; costInr: number; count: number }>;
  byScenario: Array<{ scenario: string; costInr: number; avgBenefitScore: number; count: number }>;
} {
  const totalCostInr = items.reduce((acc, item) => acc + item.quantity * item.unitPriceInr, 0);

  const sectorMap = new Map<string, { costInr: number; count: number }>();
  const scenarioMap = new Map<string, { costInr: number; benefitSum: number; count: number }>();

  for (const item of items) {
    const lineCost = item.quantity * item.unitPriceInr;
    const s = sectorMap.get(item.sector) ?? { costInr: 0, count: 0 };
    s.costInr += lineCost;
    s.count += 1;
    sectorMap.set(item.sector, s);

    const sc = scenarioMap.get(item.scenarioName) ?? { costInr: 0, benefitSum: 0, count: 0 };
    sc.costInr += lineCost;
    sc.benefitSum += item.expectedBenefitScore;
    sc.count += 1;
    scenarioMap.set(item.scenarioName, sc);
  }

  return {
    totalCostInr,
    bySector: Array.from(sectorMap.entries()).map(([sector, v]) => ({
      sector,
      costInr: Math.round(v.costInr),
      count: v.count,
    })),
    byScenario: Array.from(scenarioMap.entries()).map(([scenario, v]) => ({
      scenario,
      costInr: Math.round(v.costInr),
      avgBenefitScore: v.count > 0 ? roundTo(v.benefitSum / v.count, 1) : 0,
      count: v.count,
    })),
  };
}

export function calculateBudgetSummary(
  items: BudgetItem[],
  totalPopulation: number,
): {
  totalBudgetInr: number;
  costPerBeneficiaryInr: number;
  weightedBenefitScore: number;
  sectorBreakdown: Array<{ sector: string; totalInr: number; avgBenefitScore: number; count: number }>;
  scenarioTotals: Array<{ scenarioName: string; totalInr: number; avgBenefitScore: number; count: number }>;
} {
  const totalBudgetInr = Math.round(
    items.reduce((acc, item) => acc + item.quantity * item.unitPriceInr, 0),
  );
  const costPerBeneficiaryInr =
    totalPopulation > 0 ? Math.round(totalBudgetInr / totalPopulation) : 0;

  let weightedBenefitSum = 0;
  const sectorMap = new Map<string, { totalInr: number; benefitSum: number; count: number }>();
  const scenarioMap = new Map<string, { totalInr: number; benefitSum: number; count: number }>();

  for (const item of items) {
    const lineCost = item.quantity * item.unitPriceInr;
    weightedBenefitSum += lineCost * item.expectedBenefitScore;

    const sec = sectorMap.get(item.sector) ?? { totalInr: 0, benefitSum: 0, count: 0 };
    sec.totalInr += lineCost;
    sec.benefitSum += item.expectedBenefitScore;
    sec.count += 1;
    sectorMap.set(item.sector, sec);

    const sc = scenarioMap.get(item.scenarioName) ?? { totalInr: 0, benefitSum: 0, count: 0 };
    sc.totalInr += lineCost;
    sc.benefitSum += item.expectedBenefitScore;
    sc.count += 1;
    scenarioMap.set(item.scenarioName, sc);
  }

  const weightedBenefitScore =
    totalBudgetInr > 0 ? roundTo(weightedBenefitSum / totalBudgetInr, 1) : 0;

  return {
    totalBudgetInr,
    costPerBeneficiaryInr,
    weightedBenefitScore,
    sectorBreakdown: Array.from(sectorMap.entries()).map(([sector, v]) => ({
      sector,
      totalInr: Math.round(v.totalInr),
      avgBenefitScore: v.count > 0 ? roundTo(v.benefitSum / v.count, 1) : 0,
      count: v.count,
    })),
    scenarioTotals: Array.from(scenarioMap.entries()).map(([scenarioName, v]) => ({
      scenarioName,
      totalInr: Math.round(v.totalInr),
      avgBenefitScore: v.count > 0 ? roundTo(v.benefitSum / v.count, 1) : 0,
      count: v.count,
    })),
  };
}

export function compareScenarios(scenarios: VillageSnapshot['scenarios']): Array<{
  id: number;
  name: string;
  availabilityPct: number;
  dailyShortageLpd: number;
  estimatedCapexInr: number;
  efficiencyIndex: number;
}> {
  return scenarios.map((sc) => {
    const capexLakhs = Math.max(0.5, sc.estimatedCapexInr / 100000);
    const efficiencyIndex = roundTo(sc.availabilityPct / capexLakhs, 2);
    return {
      id: sc.id,
      name: sc.name,
      availabilityPct: sc.availabilityPct,
      dailyShortageLpd: sc.dailyShortageLpd,
      estimatedCapexInr: sc.estimatedCapexInr,
      efficiencyIndex,
    };
  });
}

export function computeVillageKPIs(snapshot: VillageSnapshot) {
  const { village, infrastructure, developmentProjects, wasteRecords, alerts, activeWaterSimulation } = snapshot;

  const baselineWaterSim = runWaterSimulation({
    population: village.totalPopulation,
    consumptionPerPersonLpd: village.perCapitaWaterLiters,
    availableSupplyLpd: village.dailyWaterSupplyLiters,
    distributionLossPct: village.distributionLossPct,
    annualGrowthRatePct: village.annualGrowthRatePct,
  });

  const activeSimulatedWater: WaterSimulationResult | null =
    activeWaterSimulation && activeWaterSimulation.simulationType === 'water'
      ? (activeWaterSimulation.outputs as WaterSimulationResult)
      : null;

  // Use active backend simulation result when present (explicitly flagged via isWaterSimulated), otherwise measured/demo baseline
  const waterSim = activeSimulatedWater ?? baselineWaterSim;
  const isWaterSimulated = Boolean(activeSimulatedWater);

  const storage = computeWaterStorageMetrics(village, waterSim);
  const elecSim = runElectricitySimulation(buildDefaultElectricityInput(snapshot));
  const wasteSim = runWasteAnalysis(village, wasteRecords);

  const avgConditionScore =
    infrastructure.length > 0
      ? roundTo(
          infrastructure.reduce((acc, a) => acc + a.conditionScore, 0) / infrastructure.length,
          1,
        )
      : 0;

  const energySupplyRatioPct = elecSim.renewableSharePct;

  const activeProjectsCount = developmentProjects.filter(
    (p) => p.status === 'In Progress' || p.status === 'Planned',
  ).length;

  const avgProjectProgressPct =
    developmentProjects.length > 0
      ? roundTo(
          developmentProjects.reduce((acc, p) => acc + p.progressPct, 0) /
            developmentProjects.length,
          1,
        )
      : 0;

  const criticalInfrastructureCount = infrastructure.filter(
    (a) => a.condition === 'Critical' || a.priority === 'Urgent',
  ).length;

  const housesCount = infrastructure.filter((a) => a.category === 'housing').length;
  const waterDisruptedAssetsCount = infrastructure.filter(
    (a) => a.waterStatus === 'Shortage' || a.waterStatus === 'Disconnected' || a.waterStatus === 'Low Pressure',
  ).length;
  const electricityDisruptedAssetsCount = infrastructure.filter(
    (a) => a.electricityStatus === 'Outage' || a.electricityStatus === 'Voltage Drop',
  ).length;

  const openAlertsCount = alerts.filter((a) => a.status !== 'Resolved').length;
  const openCriticalAlertsCount = alerts.filter(
    (a) => a.status !== 'Resolved' && a.severity === 'Critical',
  ).length;

  const developmentScore = Math.round(
    Math.min(100, waterSim.waterAvailabilityPct) * 0.28 +
      avgConditionScore * 0.25 +
      Math.min(100, elecSim.availabilityPct) * 0.2 +
      wasteSim.performanceScore * 0.14 +
      avgProjectProgressPct * 0.13,
  );

  return {
    totalPopulation: village.totalPopulation,
    totalHouseholds: village.totalHouseholds,
    totalInfrastructureCount: infrastructure.length,
    housesCount,
    waterDisruptedAssetsCount,
    electricityDisruptedAssetsCount,
    isWaterSimulated,
    activeWaterSimulationLabel: activeWaterSimulation?.label ?? null,
    waterAvailabilityPct: waterSim.waterAvailabilityPct,
    waterStressCategory: waterSim.stressCategory,
    waterStoragePct: storage.storageFillPct,
    litersPerHouseholdDay: storage.litersPerHouseholdDay,
    dailyWaterDemandLpd: waterSim.netDailyDemandLpd,
    dailyWaterShortageLpd: waterSim.dailyShortageLpd,
    infrastructureHealthScore: avgConditionScore,
    infrastructureHealthPct: avgConditionScore,
    energySupplyRatioPct,
    solarSharePct: energySupplyRatioPct,
    electricityAvailabilityPct: elecSim.availabilityPct,
    electricityStatus: elecSim.statusCategory,
    wastePerformancePct: wasteSim.performanceScore,
    wasteDiversionPct: wasteSim.diversionRatePct,
    activeProjectsCount,
    avgProjectProgressPct,
    criticalInfrastructureCount,
    criticalAssetCount: criticalInfrastructureCount,
    openAlertsCount,
    openCriticalAlertsCount,
    developmentScore,
    villageDevelopmentScore: developmentScore,
    waterSim,
    baselineWaterSim,
    elecSim,
    wasteSim,
    storage,
  };
}

export function buildRecentActivities(snapshot: VillageSnapshot): ActivityLogItem[] {
  const items: ActivityLogItem[] = [];

  for (const alert of snapshot.alerts.filter((a) => a.status !== 'Resolved').slice(0, 3)) {
    items.push({
      id: `alert-${alert.id}`,
      timestamp: alert.updatedAt.slice(0, 10),
      category: alert.category,
      title: alert.title,
      detail: alert.detail,
      severity: alert.severity === 'Critical' ? 'critical' : 'warning',
    });
  }

  for (const project of snapshot.developmentProjects.slice(0, 3)) {
    items.push({
      id: `proj-${project.id}`,
      timestamp: project.targetCompletion,
      category: project.sector,
      title: `${project.name} (${project.progressPct}%)`,
      detail: `Status: ${project.status} · Est. ₹${(project.estimatedCostInr / 100000).toFixed(1)}L`,
      severity: project.status === 'Completed' ? 'positive' : 'info',
    });
  }

  for (const sc of snapshot.scenarios.slice(0, 2)) {
    items.push({
      id: `scen-${sc.id}`,
      timestamp: sc.createdAt.slice(0, 10),
      category: 'Simulation',
      title: `Saved scenario: ${sc.name}`,
      detail: `Availability ${sc.availabilityPct}% · Shortage ${sc.dailyShortageLpd.toLocaleString()} L/day`,
      severity: sc.dailyShortageLpd > 0 ? 'warning' : 'positive',
    });
  }

  return items.slice(0, 8);
}

export function formatINR(amount: number): string {
  if (Math.abs(amount) >= 10000000) {
    return `₹${(amount / 10000000).toFixed(2)} Cr`;
  }
  if (Math.abs(amount) >= 100000) {
    return `₹${(amount / 100000).toFixed(2)} L`;
  }
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export const formatInr = formatINR;

export function getConditionColor(condition: InfrastructureAsset['condition']): string {
  switch (condition) {
    case 'Optimal':
      return '#10B981';
    case 'Good':
      return '#14B8A6';
    case 'Moderate':
      return '#F59E0B';
    case 'Critical':
      return '#F43F5E';
  }
}
