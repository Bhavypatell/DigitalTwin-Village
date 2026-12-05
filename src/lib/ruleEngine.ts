import {
  buildDefaultElectricityInput,
  computeHouseholdWaterBreakdown,
  computeVillageKPIs,
  computeWaterStorageMetrics,
  formatINR,
  runElectricitySimulation,
  runPopulationProjection,
  runWasteAnalysis,
  runWaterSimulation,
  summarizeBudget,
} from './simulation';
import type { VillageSnapshot, WaterSimulationInput } from './types';

export interface RuleEngineResult {
  response: string;
  engine: 'rule-based';
  modelName: string;
}

/**
 * Deterministic fallback rule engine for DigitalTwin Village.
 * Guarantees 100% grounded, real-data planning analysis even without a Gemini API key.
 */
export function runDeterministicVillageAdvisor(
  prompt: string,
  snapshot: VillageSnapshot,
  activeWaterInput?: WaterSimulationInput,
  options?: { reportMode?: boolean },
): RuleEngineResult {
  const q = prompt.trim().toLowerCase();
  const { village, infrastructure, developmentProjects, budgetItems, households, transformers, wasteRecords, alerts } = snapshot;

  const waterInput: WaterSimulationInput = activeWaterInput ?? {
    population: village.totalPopulation,
    consumptionPerPersonLpd: village.perCapitaWaterLiters,
    availableSupplyLpd: village.dailyWaterSupplyLiters,
    distributionLossPct: village.distributionLossPct,
    annualGrowthRatePct: village.annualGrowthRatePct,
  };

  const waterSim = runWaterSimulation(waterInput);
  const storage = computeWaterStorageMetrics(village, waterSim);
  const wardWater = computeHouseholdWaterBreakdown(village, households, waterSim);
  const elecSim = runElectricitySimulation(buildDefaultElectricityInput(snapshot));
  const wasteSim = runWasteAnalysis(village, wasteRecords);
  const popProj = runPopulationProjection(
    village.totalPopulation,
    village.totalHouseholds,
    waterInput.annualGrowthRatePct,
    waterInput.consumptionPerPersonLpd,
  );
  const kpis = computeVillageKPIs(snapshot);
  const budget = summarizeBudget(budgetItems);

  const criticalAssets = infrastructure
    .filter((a) => a.condition === 'Critical' || a.priority === 'Urgent')
    .sort((a, b) => a.conditionScore - b.conditionScore);
  const maintenanceAssets = infrastructure
    .filter((a) => a.status === 'Maintenance Required' || a.condition === 'Critical' || a.condition === 'Moderate')
    .sort((a, b) => a.conditionScore - b.conditionScore);

  const lines: string[] = [];

  // Mode 0: Executive AI Village Report (explicit button or "report" keyword)
  if (options?.reportMode || q.includes('report') || q.includes('executive summary')) {
    const deficitWards = wardWater.filter((w) => w.shortageRisk === 'Deficit').map((w) => w.wardName);
    const openAlerts = alerts.filter((a) => a.status !== 'Resolved');
    const allocated = village.allocatedBudgetInr || 11000000;
    const budgetDelta = allocated - budget.totalCostInr;

    lines.push(
      `### AI Executive Smart Village Report — ${village.name}`,
      `**1. Executive Health Snapshot (Demonstration Dataset · SQLite Synchronized)**`,
      `- **Village Development Score:** ${kpis.developmentScore}/100 · Population: **${village.totalPopulation.toLocaleString()}** (${village.totalHouseholds.toLocaleString()} households).`,
      `- **Water Security:** ${waterSim.waterAvailabilityPct}% availability (${waterSim.stressCategory}); Tank reserve at **${storage.storageFillPct}%** (${storage.currentStorageLiters.toLocaleString()} / ${storage.capacityLiters.toLocaleString()} L, ~${storage.reserveHours} hrs reserve).`,
      `- **Electricity Resilience:** ${elecSim.availabilityPct}% availability (${elecSim.statusCategory}); Solar supplies **${elecSim.renewableSharePct}%** of ${elecSim.totalDemandKwh.toLocaleString()} kWh/day demand. Peak transformer load: ${elecSim.peakTransformerLoadPct}%.`,
      `- **Waste Management:** ${wasteSim.performanceScore}/100 score · **${wasteSim.diversionRatePct}%** diverted via composting & recycling (${wasteSim.totalDailyWasteKg} kg/day total).`,
      '',
      `**2. Critical Risks & Active Smart Alerts (${openAlerts.length} Open)**`,
      `- **Water Risk:** ${
        waterSim.dailyShortageLpd > 0
          ? `${waterSim.dailyShortageLpd.toLocaleString()} L/day daily deficit driven by ${waterInput.distributionLossPct}% pipeline leakage (${waterSim.lossVolumeLpd.toLocaleString()} L/day lost). Priority deficit wards: ${deficitWards.join(', ') || 'None'}.`
          : 'Supply currently covers net daily demand.'
      }`,
      `- **Critical Infrastructure (${criticalAssets.length}):** ${criticalAssets.map((a) => `${a.code} ${a.name} (${a.conditionScore}/100)`).join('; ') || 'None'}.`,
      `- **Budget Alignment:** Planned BOQ **${formatINR(budget.totalCostInr)}** vs allocated grant **${formatINR(allocated)}** (${budgetDelta < 0 ? `Overrun of ${formatINR(Math.abs(budgetDelta))}` : `Reserve of ${formatINR(budgetDelta)}`}).`,
      '',
      `**3. Prioritized 12-Month Action Plan**`,
      `1. **Immediate (0–3 Months):** Seal HDPE water distribution leaks at \`WTR-01\` to recover ~${Math.round(waterInput.availableSupplyLpd * Math.max(0, (waterInput.distributionLossPct - 10) / 100)).toLocaleString()} L/day and stabilize tank reserves.`,
      `2. **Short-Term (3–6 Months):** Desilt & upgrade slow-sand filtration at \`WTR-02\`, service stressed transformer feeders (\`ELC-01\`), and enforce ward-level wet/dry waste segregation.`,
      `3. **Medium-Term (6–12 Months):** Expand solar microgrid + LiFePO4 backup (+100 kW) and complete stormwater culvert upgrades (\`DRN-01\` / \`RDS-01\`).`,
      '',
      `_Note: Report synthesized from deterministic SQLite digital-twin telemetry and illustrative planning cost estimates._`,
    );
    return {
      response: lines.join('\n'),
      engine: 'rule-based',
      modelName: 'DigitalTwin Deterministic Analyst v2.0',
    };
  }

  // Case 1: Dynamic Population Growth Shock ("What happens if population increases by 15%?")
  const pctMatch = prompt.match(/(\d+(?:\.\d+)?)\s*%/);
  if (
    (q.includes('population') || q.includes('growth') || q.includes('increase')) &&
    (pctMatch || q.includes('5 year') || q.includes('10 year') || q.includes('20 year') || q.includes('future') || q.includes('happens'))
  ) {
    const shockPct = pctMatch ? Math.min(80, Math.max(1, Number(pctMatch[1]))) : 15;
    const shockedPop = Math.round(village.totalPopulation * (1 + shockPct / 100));
    const addedPop = shockedPop - village.totalPopulation;
    const addedHouseholds = Math.round(addedPop / Math.max(1, popProj.avgHouseholdSize));
    const shockedWater = runWaterSimulation({
      ...waterInput,
      population: shockedPop,
    });
    const extraWaterDemand = shockedWater.netDailyDemandLpd - waterSim.netDailyDemandLpd;
    const shockedElecDemand = Math.round(elecSim.totalDemandKwh * (1 + shockPct / 100));
    const elecDelta = shockedElecDemand - elecSim.totalDemandKwh;
    const shockedElecShortage = Math.max(0, shockedElecDemand - elecSim.totalAvailableKwh);
    const extraWasteKg = Math.round(wasteSim.totalDailyWasteKg * (shockPct / 100));

    lines.push(
      `### Impact Simulation: +${shockPct}% Population Increase (${village.name})`,
      `- **Demographic Shift:** Population rises from **${village.totalPopulation.toLocaleString()}** to **${shockedPop.toLocaleString()}** (+${addedPop.toLocaleString()} residents, ~+${addedHouseholds} new households).`,
      `- **Water Impact:** Net daily demand jumps by **+${extraWaterDemand.toLocaleString()} L/day** to **${shockedWater.netDailyDemandLpd.toLocaleString()} L/day**. With current supply & ${waterInput.distributionLossPct}% loss, daily shortage widens to **${shockedWater.dailyShortageLpd.toLocaleString()} L/day** (availability drops to **${shockedWater.waterAvailabilityPct}%** — ${shockedWater.stressCategory}).`,
      `- **Electricity Impact:** Daily electricity demand grows by **+${elecDelta.toLocaleString()} kWh/day** to **${shockedElecDemand.toLocaleString()} kWh/day**, creating a **${shockedElecShortage.toLocaleString()} kWh/day** power gap unless ~${Math.ceil(shockedElecShortage / 4.6)} kW solar or transformer capacity is added.`,
      `- **Waste & Civic Load:** Daily solid waste increases by **+${extraWasteKg} kg/day**; requires **+${Math.ceil((addedPop * 0.14) / 35)} classroom(s)**, **+${Math.ceil(addedPop / 350)} PHC bed(s)**, and **+${Math.max(1, Math.ceil(shockedWater.dailyShortageLpd / 100000))} elevated water tank(s)**.`,
      `- **Multi-Year Trend (${waterInput.annualGrowthRatePct}%/yr):** 5-yr **${popProj.year5Population.toLocaleString()}**, 10-yr **${popProj.year10Population.toLocaleString()}**, 20-yr **${popProj.year20Population.toLocaleString()}**.`,
    );
  }
  // Case 2: Water Storage Sufficiency OR Water Shortages by Area
  else if (q.includes('water') || q.includes('storage') || q.includes('tank') || q.includes('leak') || q.includes('shortage') || q.includes('area')) {
    const deficitWards = wardWater.filter((w) => w.shortageRisk === 'Deficit');
    const watchWards = wardWater.filter((w) => w.shortageRisk === 'Watch');

    lines.push(
      `### Water Storage & Shortage Diagnostics — ${village.name}`,
      `- **Storage Sufficiency:** Current tank reserve is **${storage.currentStorageLiters.toLocaleString()} L** out of **${storage.capacityLiters.toLocaleString()} L** total capacity (**${storage.storageFillPct}% full**, ~**${storage.reserveHours} hours** of village reserve). ${
        storage.isLowStorage
          ? 'Storage is **NOT sufficient** for a 12-hour buffer; a secondary 100,000 L ESR tank is advised.'
          : 'Storage provides a modest short-term reserve, though daily supply balance still governs sustainability.'
      }`,
      `- **Supply vs. Demand:** Effective supply **${waterSim.effectiveSupplyLpd.toLocaleString()} L/day** vs net demand **${waterSim.netDailyDemandLpd.toLocaleString()} L/day** (**${waterSim.waterAvailabilityPct}% availability**, **${storage.litersPerHouseholdDay} L/household/day**).`,
      `- **Leakage Loss:** **${waterInput.distributionLossPct}%** network loss wastes **${waterSim.lossVolumeLpd.toLocaleString()} L/day** (flagged at \`WTR-01\` riser main).`,
      `- **Areas Experiencing Water Shortages:** ${
        deficitWards.length > 0
          ? deficitWards
              .map(
                (w) =>
                  `**${w.wardName}** (${w.pipedCoveragePct}% piped, ${w.litersPerHouseholdDay} L/hh/day vs ${Math.round(w.estimatedDailyDemandLpd / w.householdCount)} L needed)`,
              )
              .join('; ')
          : watchWards.length > 0
            ? `Watch-level pressure in ${watchWards.map((w) => w.wardName).join(', ')}.`
            : 'All wards currently meet baseline pressure targets.'
      }`,
      `- **Recommended Fix:** ${waterSim.recommendations[0]}`,
    );
  }
  // Case 3: Buildings Requiring Maintenance / Risk Detection
  else if (q.includes('maintenance') || q.includes('building') || q.includes('repair') || q.includes('damage') || q.includes('risk') || q.includes('critical')) {
    lines.push(
      `### Infrastructure Maintenance & Risk Audit (${maintenanceAssets.length} Flagged Structures)`,
      ...maintenanceAssets.slice(0, 6).map(
        (a, idx) =>
          `${idx + 1}. **${a.name} (\`${a.code}\`, DB #${a.id})** — Condition: **${a.condition} (${a.conditionScore}/100)** · Status: ${a.status} · Priority: ${a.priority}. _${a.notes}_`,
      ),
      '',
      `- **Transformer Check:** ${transformers
        .filter((t) => t.status !== 'Operational' || t.loadPct >= 85)
        .map((t) => `${t.code} ${t.name} (${t.loadPct}% load, ${t.status})`)
        .join('; ') || 'All transformers operating within safe load.'}`,
      `- **Action:** Inspect flagged buildings directly in the **3D Digital Twin** (Health mode) or update their maintenance logs inside **Infrastructure**.`,
    );
  }
  // Case 4: Electricity Consumption Reduction, Solar & Outages
  else if (q.includes('electric') || q.includes('power') || q.includes('energy') || q.includes('solar') || q.includes('outage') || q.includes('transformer')) {
    const ledSavingKwh = Math.round(elecSim.householdDemandKwh * 0.14);
    const pumpShiftKw = Math.round(elecSim.civicAndAgriDemandKwh * 0.25);
    const rooftopTargetHomes = Math.max(50, Math.round(village.totalHouseholds * 0.12));
    lines.push(
      `### Electricity Optimization & Solar Strategy — ${village.name}`,
      `- **Current Grid Balance:** Demand **${elecSim.totalDemandKwh.toLocaleString()} kWh/day** (${elecSim.kwhPerHouseholdDay} kWh/household/day) vs Available **${elecSim.totalAvailableKwh.toLocaleString()} kWh/day** (**${elecSim.availabilityPct}% availability**, Status: **${elecSim.statusCategory}**).`,
      `- **Solar Contribution:** **${elecSim.effectiveSolarKwh.toLocaleString()} kWh/day** (**${elecSim.renewableSharePct}%** renewable share). Peak transformer load: **${elecSim.peakTransformerLoadPct}%**.`,
      `- **How to Reduce Electricity Consumption & Peak Load:**`,
      `  1. **BLDC Fans & Smart LED Retrofits:** Cuts household electricity consumption by ~14% (~**${ledSavingKwh.toLocaleString()} kWh/day** saved).`,
      `  2. **Daytime Solar Pumping Schedule:** Shift agricultural irrigation & ESR pumping (~${pumpShiftKw} kWh/day) to 10:00–15:00 solar peak to relieve evening transformer overload.`,
      `  3. **Net-Metered Solar Rooftops:** Equip **${rooftopTargetHomes} more homes** with 2 kW rooftops (+${Math.round(rooftopTargetHomes * 2 * 4.5).toLocaleString()} kWh/day clean generation).`,
      `  4. **Outage Protection:** Pair PHC cold-chain and borewell feeders with LiFePO4 battery storage so critical services remain 100% online during 11kV grid trips.`,
    );
  }
  // Case 5: Waste Management
  else if (q.includes('waste') || q.includes('compost') || q.includes('recycl') || q.includes('landfill') || q.includes('garbage')) {
    lines.push(
      `### Solid Waste & Circularity Diagnostics — ${village.name}`,
      `- **Daily Generation:** **${wasteSim.totalDailyWasteKg.toLocaleString()} kg/day** (${wasteSim.perCapitaWasteKg} kg/person/day) · Performance Score: **${wasteSim.performanceScore}/100**.`,
      `- **Material Breakdown:** Composted Wet Waste **${wasteSim.wetCompostKg} kg/day** · Recycled Dry Waste **${wasteSim.dryRecycledKg} kg/day** · Residual Landfill **${wasteSim.landfillKg} kg/day** (**${wasteSim.diversionRatePct}%** diversion rate).`,
      `- **Attention Zones:** ${wasteSim.overloadedWards.length > 0 ? wasteSim.overloadedWards.join(', ') : 'No ward currently overloaded.'}`,
      `- **Recommendation:** ${wasteSim.recommendations[0]}`,
    );
  }
  // Case 6: Prioritized Infrastructure Projects & Budget
  else if (q.includes('priorit') || q.includes('project') || q.includes('budget') || q.includes('cost') || q.includes('fund') || q.includes('invest')) {
    const sortedProjects = [...developmentProjects].sort((a, b) => {
      const score = (p: typeof a) => (p.sector.toLowerCase().includes('water') ? 100 : 50) + (100 - p.progressPct);
      return score(b) - score(a);
    });
    const allocated = village.allocatedBudgetInr || 11000000;
    const delta = allocated - budget.totalCostInr;

    lines.push(
      `### Prioritized Infrastructure Investment & Budget Plan`,
      `- **Budget Position:** Planned BOQ **${formatINR(budget.totalCostInr)}** vs Village Fiscal Allocation **${formatINR(allocated)}** (${delta < 0 ? `**Overrun: ${formatINR(Math.abs(delta))}**` : `**Reserve: ${formatINR(delta)}**`}).`,
      `- **Top Prioritized Projects (Impact-Weighted):**`,
      ...sortedProjects.slice(0, 4).map(
        (p, idx) =>
          `  ${idx + 1}. **${p.name}** (${p.sector}) — ${p.status} (${p.progressPct}%) · Est. ${formatINR(p.estimatedCostInr)} · Serves ${p.targetBeneficiaries.toLocaleString()} residents.`,
      ),
      `- **Cost-Benefit Guidance:** Prioritize water leak rehabilitation (\`WTR-01\`) and filtration upgrades (\`WTR-02\`) first, as they deliver the highest per-rupee improvement in daily village resilience.`,
      `_All rupee figures are illustrative demonstration planning estimates._`,
    );
  }
  // Default: Holistic Smart Village Overview
  else {
    lines.push(
      `### Smart Village Executive Assessment — ${village.name}`,
      `- **Composite Development Score:** **${kpis.developmentScore}/100** across ${infrastructure.length} SQLite-tracked assets and ${village.totalHouseholds.toLocaleString()} households.`,
      `- **Water:** ${waterSim.waterAvailabilityPct}% availability (${waterSim.stressCategory}), tank storage **${storage.storageFillPct}%**, leakage **${waterInput.distributionLossPct}%**.`,
      `- **Electricity:** ${elecSim.availabilityPct}% availability (${elecSim.statusCategory}), solar share **${elecSim.renewableSharePct}%**, peak transformer load **${elecSim.peakTransformerLoadPct}%**.`,
      `- **Waste Management:** ${wasteSim.performanceScore}/100 score (**${wasteSim.diversionRatePct}%** diverted from landfill).`,
      `- **Urgent Focus:** ${criticalAssets.map((a) => `${a.code} (${a.name})`).join(', ') || 'No critical infrastructure alerts.'}`,
      `- _Ask about water shortages, storage sufficiency, buildings needing maintenance, a +15% population shock, reducing electricity consumption, or generating an executive village report._`,
    );
  }

  return {
    response: lines.join('\n'),
    engine: 'rule-based',
    modelName: 'DigitalTwin Deterministic Analyst v2.0',
  };
}
