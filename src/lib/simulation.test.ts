import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeHouseholdWaterBreakdown,
  computeVillageKPIs,
  computeWaterStorageMetrics,
  evaluateSmartAlerts,
  projectPopulationValue,
  runElectricitySimulation,
  runPopulationProjection,
  runWasteAnalysis,
  runWaterSimulation,
  runWhatIfScenario,
  summarizeBudget,
} from './simulation';
import { runDeterministicVillageAdvisor } from './ruleEngine';
import type { BudgetItem, VillageSnapshot } from './types';

function createMockSnapshot(overrides?: Partial<VillageSnapshot>): VillageSnapshot {
  const base: VillageSnapshot = {
    village: {
      id: 1,
      name: 'Sundarpur Model Village',
      district: 'Anand District',
      state: 'Gujarat',
      isDemoData: true,
      areaSqKm: 6.4,
      totalPopulation: 4850,
      totalHouseholds: 1042,
      annualGrowthRatePct: 1.85,
      latitude: 22.5645,
      longitude: 72.9289,
      dailyWaterSupplyLiters: 365000,
      perCapitaWaterLiters: 70,
      distributionLossPct: 19.5,
      waterStorageCapacityLiters: 185000,
      currentWaterStorageLiters: 74000,
      dailyEnergyDemandKwh: 3240,
      solarGenerationKwh: 1480,
      gridSupplyKwh: 1840,
      outageSimulated: false,
      allocatedBudgetInr: 11000000,
      dailyWasteKg: 1455,
      wasteRecycledPct: 68,
      syncVersion: 1,
      updatedAt: '2026-12-04T00:00:00.000Z',
    },
    syncVersion: 1,
    activeWaterSimulation: null,
    households: [
      { id: 1, villageId: 1, wardName: 'Ward 1 — Central', householdCount: 284, pipedWaterConnected: 268, solarRooftopCount: 44, avgMembers: 4.5 },
      { id: 2, villageId: 1, wardName: 'Ward 2 — North', householdCount: 246, pipedWaterConnected: 224, solarRooftopCount: 38, avgMembers: 4.7 },
      { id: 3, villageId: 1, wardName: 'Ward 3 — East Canal', householdCount: 268, pipedWaterConnected: 212, solarRooftopCount: 29, avgMembers: 4.8 },
      { id: 4, villageId: 1, wardName: 'Ward 4 — South Solar', householdCount: 244, pipedWaterConnected: 232, solarRooftopCount: 62, avgMembers: 4.6 },
    ],
    infrastructure: [
      {
        id: 1, villageId: 1, code: 'WATER-TANK-001', name: 'North Elevated Water Tank', category: 'water',
        condition: 'Critical', conditionScore: 44, priority: 'Urgent', status: 'Maintenance Required',
        waterStatus: 'Available', electricityStatus: 'Connected', wardName: 'Utility Zone', occupants: 0, hasSolarRoof: false,
        capacityLabel: '140,000 L ESR', utilizationPct: 96, latitude: 22.5664, longitude: 72.9272,
        sceneX: -14.5, sceneZ: -31.5, notes: 'Riser leakage', lastInspected: '2026-11-18',
        version: 1, updatedAt: '2026-12-04T00:00:00.000Z',
      },
      {
        id: 2, villageId: 1, code: 'TRANSFORMER-001', name: '11kV Distribution Transformer Substation', category: 'energy',
        condition: 'Moderate', conditionScore: 66, priority: 'High', status: 'Operational',
        waterStatus: 'Available', electricityStatus: 'Connected', wardName: 'Utility Zone', occupants: 0, hasSolarRoof: false,
        capacityLabel: '500 kVA Dual', utilizationPct: 89, latitude: 22.5629, longitude: 72.9316,
        sceneX: 31.0, sceneZ: 28.0, notes: 'High evening peak', lastInspected: '2026-11-26',
        version: 1, updatedAt: '2026-12-04T00:00:00.000Z',
      },
    ],
    waterResources: [],
    energyResources: [],
    transformers: [
      {
        id: 1, villageId: 1, code: 'TX-01', name: 'Main Market 250 kVA Transformer', zone: 'Central & West',
        capacityKva: 250, loadPct: 91, temperatureC: 74, status: 'Overloaded', condition: 'Moderate',
        householdsServed: 540, lastServiced: '2026-10-12',
      },
    ],
    wasteRecords: [
      {
        id: 1, villageId: 1, wardName: 'Ward 1 — Central', dailyWasteKg: 390, wetCompostKg: 195,
        dryRecycledKg: 105, landfillKg: 90, collectionCoveragePct: 94, segregationScore: 81,
        status: 'Optimal', updatedAt: '2026-12-01',
      },
      {
        id: 2, villageId: 1, wardName: 'Ward 3 — East Canal', dailyWasteKg: 420, wetCompostKg: 130,
        dryRecycledKg: 85, landfillKg: 205, collectionCoveragePct: 76, segregationScore: 54,
        status: 'Overloaded', updatedAt: '2026-12-01',
      },
    ],
    alerts: [],
    populationRecords: [],
    developmentProjects: [
      {
        id: 1, villageId: 1, name: 'HDPE Water Leak Rehab', sector: 'Water Supply', status: 'In Progress',
        progressPct: 58, estimatedCostInr: 1850000, targetBeneficiaries: 4850, targetCompletion: '2027-03',
      },
    ],
    budgetItems: [
      {
        id: 1, villageId: 1, scenarioName: 'Resilient', sector: 'Water Supply', itemName: 'HDPE Pipes',
        unit: 'km', quantity: 5, unitPriceInr: 2500000, expectedBenefitScore: 92, isEstimate: true, notes: '',
      },
    ],
    scenarios: [],
    recommendations: [],
    runtime: {
      databaseEngine: 'SQLite',
      geminiConfigured: false,
      demoDataNotice: 'Demo',
    },
  };
  return { ...base, ...overrides };
}

test('runWaterSimulation accurately computes demand, leakage loss, and deficit', () => {
  const res = runWaterSimulation({
    population: 4850,
    consumptionPerPersonLpd: 70,
    availableSupplyLpd: 365000,
    distributionLossPct: 20,
    annualGrowthRatePct: 2,
  });

  assert.equal(res.netDailyDemandLpd, 339500);
  assert.equal(res.effectiveSupplyLpd, 292000);
  assert.equal(res.lossVolumeLpd, 73000);
  assert.equal(res.dailyShortageLpd, 47500);
  assert.equal(res.dailySurplusLpd, 0);
  assert.equal(res.waterAvailabilityPct, 86);
  assert.equal(res.stressCategory, 'Stressed');
  assert.equal(res.forecasts.length, 4);
});

test('runWaterSimulation switches to Secure when leakage is cut and supply increased', () => {
  const res = runWaterSimulation({
    population: 4850,
    consumptionPerPersonLpd: 70,
    availableSupplyLpd: 460000,
    distributionLossPct: 8,
    annualGrowthRatePct: 1.5,
  });

  assert.equal(res.effectiveSupplyLpd, 423200);
  assert.equal(res.dailyShortageLpd, 0);
  assert.equal(res.dailySurplusLpd, 83700);
  assert.equal(res.stressCategory, 'Secure');
});

test('water storage & household breakdown detect low storage and deficit wards', () => {
  const snap = createMockSnapshot();
  const waterSim = runWaterSimulation({
    population: snap.village.totalPopulation,
    consumptionPerPersonLpd: snap.village.perCapitaWaterLiters,
    availableSupplyLpd: snap.village.dailyWaterSupplyLiters,
    distributionLossPct: snap.village.distributionLossPct,
    annualGrowthRatePct: snap.village.annualGrowthRatePct,
  });
  const storage = computeWaterStorageMetrics(snap.village, waterSim);
  assert.equal(storage.storageFillPct, 40);
  assert.equal(storage.isLowStorage, true);
  assert.ok(storage.litersPerHouseholdDay > 200);

  const wards = computeHouseholdWaterBreakdown(snap.village, snap.households, waterSim);
  assert.equal(wards.length, 4);
  const ward3 = wards.find((w) => w.wardName.includes('Ward 3'))!;
  assert.equal(ward3.shortageRisk, 'Deficit');
});

test('runElectricitySimulation accurately models normal operation vs simulated grid outage', () => {
  const normal = runElectricitySimulation({
    households: 1000,
    householdDailyKwh: 2.3,
    civicAndAgriDemandKwh: 900,
    solarGenerationKwh: 1480,
    gridSupplyKwh: 1840,
    outageSimulated: false,
  });

  assert.equal(normal.householdDemandKwh, 2300);
  assert.equal(normal.totalDemandKwh, 3200);
  assert.equal(normal.totalAvailableKwh, 3320);
  assert.equal(normal.shortageKwh, 0);
  assert.equal(normal.statusCategory, 'Tight Reserve');
  assert.equal(normal.hourlyProfile.length, 8);

  const outage = runElectricitySimulation({
    households: 1000,
    householdDailyKwh: 2.3,
    civicAndAgriDemandKwh: 900,
    solarGenerationKwh: 1480,
    gridSupplyKwh: 1840,
    outageSimulated: true,
  });

  assert.equal(outage.effectiveGridKwh, 0);
  assert.equal(outage.totalAvailableKwh, 1480);
  assert.equal(outage.shortageKwh, 1720);
  assert.equal(outage.statusCategory, 'Grid Outage');
});

test('runWasteAnalysis calculates diversion rate and detects overloaded wards', () => {
  const snap = createMockSnapshot();
  const waste = runWasteAnalysis(snap.village, snap.wasteRecords);

  assert.equal(waste.totalDailyWasteKg, 810);
  assert.equal(waste.wetCompostKg, 325);
  assert.equal(waste.dryRecycledKg, 190);
  assert.equal(waste.landfillKg, 295);
  assert.equal(waste.excessiveWasteAlert, true);
  assert.ok(waste.overloadedWards.includes('Ward 3 — East Canal'));
});

test('runWhatIfScenario calculates future shortages, infrastructure needs, and budget overrun', () => {
  const snap = createMockSnapshot();
  const res = runWhatIfScenario(snap, {
    populationGrowthPct: 20,
    waterSupplyCapacityLpd: 420000,
    electricityGenerationKwh: 2000,
    householdCount: 1250,
    solarPanelCapacityKw: 400,
    developmentBudgetInr: 4000000,
  });

  assert.equal(res.projected.population, Math.round(4850 * 1.2));
  assert.ok(res.projected.waterDemandLpd > res.baseline.waterDemandLpd);
  assert.ok(res.projected.electricityDemandKwh > res.baseline.electricityDemandKwh);
  assert.ok(res.infrastructureRequirements.extraClassrooms >= 1);
  assert.ok(res.financials.estimatedExpensesInr > 0);
  assert.equal(res.financials.isOverBudget, true);
  assert.equal(res.comparisonSeries.length, 5);
});

test('evaluateSmartAlerts detects water, electricity, critical asset, waste, and budget overrun alerts', () => {
  const snap = createMockSnapshot();
  const alerts = evaluateSmartAlerts(snap);
  const codes = alerts.map((a) => a.code);

  assert.ok(codes.includes('ALT-WATER-STORAGE'));
  assert.ok(codes.includes('ALT-WATER-SHORTAGE'));
  assert.ok(codes.includes('ALT-ELEC-STRESS'));
  assert.ok(codes.includes('ALT-CRIT-WATER-TANK-001'));
  assert.ok(codes.includes('ALT-WASTE-LOAD'));
  assert.ok(codes.includes('ALT-BUDGET-OVERRUN'));
});

test('runDeterministicVillageAdvisor dynamically computes +15% population shock and executive reports', () => {
  const snap = createMockSnapshot();
  const shockAns = runDeterministicVillageAdvisor(
    'What happens if population increases by 15%?',
    snap,
  );
  assert.equal(shockAns.engine, 'rule-based');
  assert.ok(shockAns.response.includes('+15% Population Increase'));
  assert.ok(shockAns.response.includes(Math.round(4850 * 1.15).toLocaleString()));

  const reportAns = runDeterministicVillageAdvisor('Generate AI village report', snap, undefined, {
    reportMode: true,
  });
  assert.ok(reportAns.response.includes('AI Executive Smart Village Report'));
  assert.ok(reportAns.response.includes('Sundarpur Model Village'));
});

test('projectPopulationValue compounds accurately over 5, 10, and 20 years', () => {
  assert.equal(projectPopulationValue(5000, 2, 0), 5000);
  assert.equal(projectPopulationValue(5000, 2, 10), Math.round(5000 * Math.pow(1.02, 10)));
  const proj = runPopulationProjection(4850, 1042, 2.0, 70);
  assert.equal(proj.year5Population, Math.round(4850 * Math.pow(1.02, 5)));
  assert.equal(proj.series.length, 7);
});

test('summarizeBudget and computeVillageKPIs stay mathematically consistent', () => {
  const items: BudgetItem[] = [
    {
      id: 1, villageId: 1, scenarioName: 'Baseline', sector: 'Water Supply', itemName: 'Pipe',
      unit: 'km', quantity: 4, unitPriceInr: 300000, expectedBenefitScore: 90, isEstimate: true, notes: '',
    },
    {
      id: 2, villageId: 1, scenarioName: 'Resilient', sector: 'Energy & Solar', itemName: 'Solar',
      unit: 'kW', quantity: 50, unitPriceInr: 45000, expectedBenefitScore: 85, isEstimate: true, notes: '',
    },
  ];
  const summary = summarizeBudget(items);
  assert.equal(summary.totalCostInr, 3450000);

  const kpis = computeVillageKPIs(createMockSnapshot());
  assert.ok(kpis.developmentScore >= 0 && kpis.developmentScore <= 100);
  assert.equal(kpis.totalInfrastructureCount, 2);
});
