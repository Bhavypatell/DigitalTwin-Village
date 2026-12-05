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
import { runDeterministicVillageAdvisor } from './ruleEngine';
import type { VillageSnapshot, WaterSimulationInput } from './types';

export function generateVillagePdfReport(
  snapshot: VillageSnapshot,
  activeWaterSim: WaterSimulationInput,
): string {
  const {
    village,
    infrastructure,
    budgetItems,
    scenarios,
    recommendations,
    transformers,
    wasteRecords,
    alerts,
  } = snapshot;

  const kpis = computeVillageKPIs(snapshot);
  const { elecSim, wasteSim, storage } = kpis;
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
  doc.setTextColor(45, 212, 191);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('DIGITALTWIN VILLAGE  |  SMART VILLAGE DIGITAL TWIN REPORT', 40, 30);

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
    headStyles: { fillColor: [13, 148, 136], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9, textColor: [30, 41, 59] },
    head: [['Metric', 'Measured Value', 'Context / Formula']],
    body: [
      [
        'Total Population / Households',
        `${village.totalPopulation.toLocaleString('en-IN')} / ${village.totalHouseholds.toLocaleString('en-IN')}`,
        `Annual growth ${village.annualGrowthRatePct}% | Area ${village.areaSqKm} sq. km`,
      ],
      [
        'Water Availability & Tank Reserve',
        `${water.waterAvailabilityPct}% (${water.stressCategory})`,
        `ESR ${storage.storageFillPct}% (${storage.reserveHours}h reserve) | Shortage ${water.dailyShortageLpd.toLocaleString('en-IN')} L/d`,
      ],
      [
        'Electricity & Solar Microgrid',
        `${elecSim.availabilityPct}% (${elecSim.statusCategory})`,
        `Demand ${elecSim.totalDemandKwh.toLocaleString('en-IN')} kWh/d | Solar ${elecSim.renewableSharePct}% | ${transformers.length} transformers`,
      ],
      [
        'Waste Diversion & Processing',
        `${wasteSim.performanceScore}/100 (${wasteSim.diversionRatePct}% diverted)`,
        `${wasteSim.totalDailyWasteKg.toLocaleString('en-IN')} kg/day across ${wasteRecords.length} wards`,
      ],
      [
        'Infrastructure Health & Alerts',
        `${kpis.infrastructureHealthScore}% (${infrastructure.length} assets)`,
        `${kpis.criticalInfrastructureCount} critical assets | ${kpis.openAlertsCount} open smart alerts`,
      ],
      [
        'Village Development Score',
        `${kpis.developmentScore} / 100`,
        '5-Pillar Composite: Water 28% + Infra 25% + Elec 20% + Waste 14% + Projects 13%',
      ],
    ],
  });

  // 2. Population Analysis
  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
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

  // 3. Water & Electricity Systems
  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('3. Water, Electricity & Waste Telemetry', 40, cursorY);

  autoTable(doc, {
    startY: cursorY + 10,
    theme: 'grid',
    headStyles: { fillColor: [13, 148, 136], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    head: [['Water Parameter', 'Value', 'Electricity & Waste', 'Value']],
    body: [
      ['Net Daily Demand', `${water.netDailyDemandLpd.toLocaleString('en-IN')} L/day`, 'Electricity Demand', `${elecSim.totalDemandKwh.toLocaleString('en-IN')} kWh/day`],
      ['Effective Water Supply', `${water.effectiveSupplyLpd.toLocaleString('en-IN')} L/day`, 'Solar + Grid Supply', `${elecSim.totalAvailableKwh.toLocaleString('en-IN')} kWh/day`],
      ['Distribution Loss Rate', `${water.inputs.distributionLossPct}% (${water.lossVolumeLpd.toLocaleString('en-IN')} L/d)`, 'Peak Transformer Load', `${elecSim.peakTransformerLoadPct}%`],
      ['ESR Current / Capacity', `${storage.currentStorageLiters.toLocaleString('en-IN')} / ${storage.capacityLiters.toLocaleString('en-IN')} L`, 'Daily Waste Diverted', `${wasteSim.diversionRatePct}% (${wasteSim.wetCompostKg + wasteSim.dryRecycledKg} kg/d)`],
    ],
  });

  // Page 2: Infrastructure, Smart Alerts & Budget
  doc.addPage();
  cursorY = 48;
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('4. Infrastructure Condition Registry (SQLite Synced)', 40, cursorY);

  autoTable(doc, {
    startY: cursorY + 10,
    theme: 'striped',
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    head: [['DB ID', 'Code', 'Asset Name', 'Category', 'Condition', 'Score', 'Priority', 'Status']],
    body: infrastructure.map((a) => [
      `#${a.id}`,
      a.code,
      a.name,
      a.category,
      a.condition,
      `${a.conditionScore}/100`,
      a.priority,
      a.status,
    ]),
  });

  // 5. Smart Alerts Audit
  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
  if (cursorY > 650) {
    doc.addPage();
    cursorY = 48;
  }
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`5. Smart Alerts Audit (${kpis.openAlertsCount} Open / ${alerts.length} Tracked)`, 40, cursorY);

  autoTable(doc, {
    startY: cursorY + 10,
    theme: 'grid',
    headStyles: { fillColor: [180, 83, 9], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    head: [['Severity', 'Category', 'Alert Title', 'Related Asset', 'Status']],
    body:
      alerts.length > 0
        ? alerts.map((al) => [
            al.severity,
            al.category,
            al.title,
            al.relatedAssetCode ?? 'Village-Wide',
            al.status,
          ])
        : [['Nominal', 'All', 'No active alerts recorded.', '—', 'Resolved']],
  });

  // 6. Budget Estimates
  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
  if (cursorY > 640) {
    doc.addPage();
    cursorY = 48;
  }
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text(`6. Capital Budget Estimates (Total Est.: ${formatInr(budget.totalBudgetInr)})`, 40, cursorY);

  autoTable(doc, {
    startY: cursorY + 10,
    theme: 'grid',
    headStyles: { fillColor: [13, 148, 136], textColor: 255, fontSize: 8.5 },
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

  // 7. Scenario Comparison
  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
  if (cursorY > 660) {
    doc.addPage();
    cursorY = 48;
  }
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('7. Development Scenario Comparison', 40, cursorY);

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

  // 8. Grounded Recommendations
  cursorY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 22;
  if (cursorY > 630) {
    doc.addPage();
    cursorY = 48;
  }
  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.text('8. Grounded AI & Engineering Recommendations', 40, cursorY);

  const summaryText =
    recommendations[0]?.response ||
    runDeterministicVillageAdvisor(
      'Generate executive smart village development summary',
      snapshot,
      activeWaterSim,
      { reportMode: true },
    ).response;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  const wrapped = doc.splitTextToSize(summaryText, pageWidth - 80);
  doc.text(wrapped.slice(0, 32), 40, cursorY + 16);

  const filename = `DigitalTwin_Village_Report_${village.name.replace(/\s+/g, '_')}_${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(filename);
  return filename;
}
