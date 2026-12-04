import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBudgetSummary,
  computeVillageKPIs,
  projectPopulationAtYear,
  runPopulationProjection,
  runWaterSimulation,
} from './simulation';
import { generateDeterministicVillageAnalysis } from './ruleEngine';
import type { BudgetItem, InfrastructureAsset, VillageProfile } from './types';

test('projectPopulationAtYear follows compound growth formula P0 * (1 + r)^t', () => {
  assert.equal(projectPopulationAtYear(4000, 2.0, 0), 4000);
  assert.equal(projectPopulationAtYear(4000, 2.0, 5), Math.round(4000 * Math.pow(1.02, 5)));
  assert.equal(projectPopulationAtYear(4000, 2.0, 10), Math.round(4000 * Math.pow(1.02, 10)));
  assert.equal(projectPopulationAtYear(4000, 2.0, 20), Math.round(4000 * Math.pow(1.02, 20)));
});

test('runWaterSimulation calculates exact demand, effective supply, loss, and shortage', () => {
  const result = runWaterSimulation(
    {
      population: 5000,
      consumptionPerPersonLpd: 70,
      availableSupplyLpd: 350000,
      distributionLossPct: 20,
      annualGrowthRatePct: 2.0,
    },
    2026,
  );

  // Net demand = 5000 * 70 = 350,000 L/day
  assert.equal(result.netDailyDemandLpd, 350000);
  // Effective supply = 350,000 * 0.8 = 280,000 L/day
  assert.equal(result.effectiveSupplyLpd, 280000);
  // Loss volume = 70,000 L/day
  assert.equal(result.lossVolumeLpd, 70000);
  // Daily shortage = 70,000 L/day
  assert.equal(result.dailyShortageLpd, 70000);
  assert.equal(result.dailySurplusLpd, 0);
  // Availability = 280,000 / 350,000 * 100 = 80.0%
  assert.equal(result.waterAvailabilityPct, 80.0);
  assert.equal(result.stressCategory, 'Stressed');
  assert.equal(result.forecasts.length, 4);
  assert.ok(result.recommendations.length >= 2);
});

test('runWaterSimulation detects surplus and secure status when effective supply exceeds demand', () => {
  const result = runWaterSimulation({
    population: 3000,
    consumptionPerPersonLpd: 60,
    availableSupplyLpd: 250000,
    distributionLossPct: 10,
    annualGrowthRatePct: 1.5,
  });

  // Net demand = 180,000; effective = 225,000 -> surplus 45,000; availability = 125%
  assert.equal(result.dailyShortageLpd, 0);
  assert.equal(result.dailySurplusLpd, 45000);
  assert.equal(result.waterAvailabilityPct, 125);
  assert.equal(result.stressCategory, 'Secure');
});

test('runPopulationProjection returns 5, 10, 20 year milestones and monotonically rising series', () => {
  const proj = runPopulationProjection(4850, 1040, 1.85, 70, 2026);
  assert.equal(proj.currentPopulation, 4850);
  assert.ok(proj.year5Population > proj.currentPopulation);
  assert.ok(proj.year10Population > proj.year5Population);
  assert.ok(proj.year20Population > proj.year10Population);
  assert.equal(proj.series[0].year, 2026);
  assert.equal(proj.series[proj.series.length - 1].year, 2046);
});

test('calculateBudgetSummary computes accurate line totals, shares, and cost-benefit metrics', () => {
  const items: BudgetItem[] = [
    {
      id: 1,
      villageId: 1,
      scenarioName: 'Baseline',
      sector: 'Water Supply',
      itemName: 'HDPE Distribution Pipe',
      unit: 'km',
      quantity: 4,
      unitPriceInr: 250000,
      expectedBenefitScore: 90,
      isEstimate: true,
      notes: '',
    },
    {
      id: 2,
      villageId: 1,
      scenarioName: 'Smart Growth',
      sector: 'Energy & Solar',
      itemName: 'Solar Microgrid Expansion',
      unit: 'kW',
      quantity: 20,
      unitPriceInr: 50000,
      expectedBenefitScore: 80,
      isEstimate: true,
      notes: '',
    },
  ];
  const summary = calculateBudgetSummary(items, 5000);
  assert.equal(summary.totalBudgetInr, 2000000);
  assert.equal(summary.costPerBeneficiaryInr, 400);
  assert.equal(summary.weightedBenefitScore, 85);
  assert.equal(summary.sectorBreakdown.length, 2);
  assert.equal(summary.scenarioTotals.length, 2);
});

test('computeVillageKPIs and deterministic AI analyst ground outputs strictly in real inputs', () => {
  const village: VillageProfile = {
    id: 1,
    name: 'Sundarpur Model Village',
    district: 'Anand',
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
    dailyEnergyDemandKwh: 3200,
    solarGenerationKwh: 1440,
    updatedAt: '2026-12-04T00:00:00Z',
  };
  const assets: InfrastructureAsset[] = [
    {
      id: 1,
      villageId: 1,
      code: 'WTR-01',
      name: 'North Overhead Water Tank',
      category: 'water',
      condition: 'Critical',
      conditionScore: 42,
      priority: 'Urgent',
      status: 'Maintenance Required',
      capacityLabel: '120,000 L',
      utilizationPct: 94,
      latitude: 22.566,
      longitude: 72.927,
      sceneX: -12,
      sceneZ: -10,
      notes: 'Riser valve leakage',
      lastInspected: '2026-11-20',
    },
  ];

  const kpis = computeVillageKPIs(village, assets, [60, 80]);
  assert.equal(kpis.criticalAssetCount, 1);
  assert.equal(kpis.solarSharePct, 45);
  assert.ok(kpis.villageDevelopmentScore > 0 && kpis.villageDevelopmentScore <= 100);

  const report = generateDeterministicVillageAnalysis('Explain water shortage and losses', {
    village,
    infrastructure: assets,
    projects: [],
    budgetItems: [],
    scenarios: [],
  });
  assert.ok(report.includes('Sundarpur Model Village'));
  assert.ok(report.includes('19.5%'));
  assert.ok(report.includes('demonstration dataset'));
});
