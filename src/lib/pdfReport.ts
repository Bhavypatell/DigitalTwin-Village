import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  calculateBudgetSummary,
  compareScenarios,
  computeVillageKPIs,
  formatInr,
  runPopulationProjection,
  runWaterSimulation,
} from './simulation';
import { generateDeterministicVillageAnalysis } from './ruleEngine';
import type { VillageSnapshot, WaterSimulationInput } from './types';

export function generateVillagePdfReport(
  snapshot: VillageSnapshot,
  activeWaterSim: WaterSimulationInput,
): string {
  const { village, infrastructure, developmentProjects, budgetItems, scenarios, recommendations } =
    snapshot;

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
  const scenMatrix = compareScenarios(scenarios);

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(11, 21, 38);
  doc.rect(0, 0, pageWidth, 86, 'F');
  doc.setTextColor(34, 211, 238);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('DIGITALTWIN VILLAGE  |  SMART VILLAGE DEVELOPMENT REPORT', 40, 30);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text(`${village.name} (${village.district}, ${village.state})`, 40, 54);

  doc.setTextColor(148, 163, 184);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Generated: ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC  |  Note: Demonstration Dataset & Planning Cost Estimates`,
    40,
    72,
  );

  // 1. Village Overview
  let cursorY = 108;
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('1. Village Executive Overview', 40, cursorY);

  autoTable(doc, {
    startY: cursorY + 10,
    theme: 'grid',
    headStyles: { fillColor: [14, 116, 144], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: [30, 41, 59] },
    head: [['Metric', 'Measured Value', 'Context / Formula']],
    body: [
      [
        'Total Population / Households',
        `${village.totalPopulation.toLocaleString('en-IN')} / ${village.totalHouseholds.toLocaleString('en-IN')}`,
        `Annual growth ${village.annualGrowthRatePct}% | Area ${village.areaSqKm} sq. km`,
      ],
      [
        'Water Availability & Demand',
        `${water.waterAvailabilityPct}% (${water.stressCategory})`,
        `Net demand ${water.netDailyDemandLpd.toLocaleString('en-IN')} L/d | Shortage ${water.dailyShortageLpd.toLocaleString('en-IN')} L/d`,
      ],
      [
        'Energy & Solar Share',
        `${village.dailyEnergyDemandKwh.toLocaleString('en-IN')} kWh/day`,
        `Solar generation ${village.solarGenerationKwh.toLocaleString('en-IN')} kWh/d (${kpis.solarSharePct}%)`,
      ],
      [
        'Infrastructure Health Index',
        `${kpis.infrastructureHealthPct}%`,
        `${infrastructure.length} tracked assets (${kpis.criticalAssetCount} critical/urgent)`,
      ],
      [
        'Village Development Score',
        `${kpis.villageDevelopmentScore} / 100`,
        'Weighted: Infra 35% + Water 30% + Solar 20% + Projects 15%',
      ],
    ],
  });

  // 2. Population Analysis
  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('2. Population Prediction Analysis (Compound Model)', 40, cursorY);

  autoTable(doc, {
    startY: cursorY + 10,
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    head: [['Horizon', 'Year', 'Projected Population', 'Est. Households', 'Net Water Need (L/day)']],
    body: [
      ['Current Baseline', '2026', pop.currentPopulation.toLocaleString('en-IN'), pop.currentHouseholds.toLocaleString('en-IN'), Math.round(pop.currentPopulation * village.perCapitaWaterLiters).toLocaleString('en-IN')],
      ['5-Year Forecast', '2031', pop.year5Population.toLocaleString('en-IN'), pop.year5Households.toLocaleString('en-IN'), Math.round(pop.year5Population * village.perCapitaWaterLiters).toLocaleString('en-IN')],
      ['10-Year Forecast', '2036', pop.year10Population.toLocaleString('en-IN'), pop.year10Households.toLocaleString('en-IN'), Math.round(pop.year10Population * village.perCapitaWaterLiters).toLocaleString('en-IN')],
      ['20-Year Forecast', '2046', pop.year20Population.toLocaleString('en-IN'), pop.year20Households.toLocaleString('en-IN'), Math.round(pop.year20Population * village.perCapitaWaterLiters).toLocaleString('en-IN')],
    ],
  });

  // 3. Water Management Analysis
  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('3. Water Management Simulation Analysis', 40, cursorY);

  autoTable(doc, {
    startY: cursorY + 10,
    theme: 'grid',
    headStyles: { fillColor: [14, 116, 144], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    head: [['Parameter', 'Value', 'Calculated Output', 'Value']],
    body: [
      ['Simulated Population', water.inputs.population.toLocaleString('en-IN'), 'Net Daily Demand', `${water.netDailyDemandLpd.toLocaleString('en-IN')} L/day`],
      ['Per-Capita Consumption', `${water.inputs.consumptionPerPersonLpd} LPCD`, 'Effective Supply', `${water.effectiveSupplyLpd.toLocaleString('en-IN')} L/day`],
      ['Available Gross Supply', `${water.inputs.availableSupplyLpd.toLocaleString('en-IN')} L/day`, 'Distribution Loss', `${water.lossVolumeLpd.toLocaleString('en-IN')} L/day`],
      ['Distribution Loss Rate', `${water.inputs.distributionLossPct}%`, 'Daily Shortage', `${water.dailyShortageLpd.toLocaleString('en-IN')} L/day`],
    ],
  });

  // Page 2: Infrastructure, Budget, Scenarios & Recommendations
  doc.addPage();
  cursorY = 48;
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('4. Infrastructure Condition Registry', 40, cursorY);

  autoTable(doc, {
    startY: cursorY + 10,
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    head: [['Code', 'Asset Name', 'Category', 'Condition', 'Score', 'Priority', 'Status']],
    body: infrastructure.map((a) => [
      a.code,
      a.name,
      a.category,
      a.condition,
      `${a.conditionScore}/100`,
      a.priority,
      a.status,
    ]),
  });

  // 5. Budget Estimates
  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`5. Capital Budget Estimates (Total Est.: ${formatInr(budget.totalBudgetInr)})`, 40, cursorY);

  autoTable(doc, {
    startY: cursorY + 10,
    theme: 'grid',
    headStyles: { fillColor: [14, 116, 144], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    head: [['Scenario', 'Sector', 'Item (Estimate)', 'Qty', 'Unit Price (INR)', 'Line Total (Est.)']],
    body: budgetItems.map((b) => [
      b.scenarioName,
      b.sector,
      b.itemName,
      `${b.quantity} ${b.unit}`,
      `INR ${b.unitPriceInr.toLocaleString('en-IN')}`,
      formatInr(b.quantity * b.unitPriceInr),
    ]),
  });

  // 6. Scenario Comparison
  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;
  if (cursorY > 680) {
    doc.addPage();
    cursorY = 48;
  }
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('6. Development Scenario Comparison', 40, cursorY);

  autoTable(doc, {
    startY: cursorY + 10,
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    head: [['Scenario Name', 'Availability %', 'Daily Shortage', 'Est. CAPEX', 'Cost-Efficiency Index']],
    body: scenMatrix.map((s) => [
      s.name,
      `${s.availabilityPct}%`,
      `${s.dailyShortageLpd.toLocaleString('en-IN')} L/day`,
      formatInr(s.estimatedCapexInr),
      String(s.efficiencyIndex),
    ]),
  });

  // 7. Grounded Development Recommendations
  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;
  if (cursorY > 660) {
    doc.addPage();
    cursorY = 48;
  }
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('7. Grounded Development Recommendations', 40, cursorY);

  const summaryText =
    recommendations[0]?.response ||
    generateDeterministicVillageAnalysis('Generate executive development summary', {
      village,
      infrastructure,
      projects: developmentProjects,
      budgetItems,
      scenarios,
      latestWaterSimulation: activeWaterSim,
    });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  const wrapped = doc.splitTextToSize(summaryText, pageWidth - 80);
  doc.text(wrapped, 40, cursorY + 16);

  const filename = `DigitalTwin_Village_Report_${village.name.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
  return filename;
}
