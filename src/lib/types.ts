export type NavSection =
  | 'dashboard'
  | 'village3d'
  | 'geomap'
  | 'population'
  | 'water'
  | 'electricity'
  | 'infrastructure'
  | 'waste'
  | 'budget'
  | 'simulator'
  | 'assistant'
  | 'alerts'
  | 'reports'
  | 'settings';

export type AssetCategory =
  | 'water'
  | 'education'
  | 'healthcare'
  | 'energy'
  | 'roads'
  | 'housing'
  | 'agriculture'
  | 'civic'
  | 'waste';

export type ConditionLevel = 'Optimal' | 'Good' | 'Moderate' | 'Critical';
export type PriorityLevel = 'Low' | 'Medium' | 'High' | 'Urgent';
export type ProjectStatus = 'Operational' | 'Planned' | 'In Progress' | 'Maintenance Required';
export type WaterSupplyStatus = 'Available' | 'Low Pressure' | 'Shortage' | 'Disconnected';
export type ElectricitySupplyStatus = 'Connected' | 'Solar Backup' | 'Voltage Drop' | 'Outage';
export type AlertSeverity = 'Critical' | 'Warning' | 'Info';
export type AlertStatus = 'Open' | 'Acknowledged' | 'Resolved';
export type ConnectionStatus = 'Connected' | 'Reconnecting' | 'Offline';

export type RealtimeEventType =
  | 'sync.connected'
  | 'infrastructure.created'
  | 'infrastructure.updated'
  | 'infrastructure.deleted'
  | 'water.updated'
  | 'electricity.updated'
  | 'population.updated'
  | 'simulation.completed'
  | 'alert.created'
  | 'alert.resolved'
  | 'snapshot.reset';

export interface RealtimeEventEnvelope<TPayload = Record<string, unknown>> {
  eventId: number;
  type: RealtimeEventType;
  version: number;
  timestamp: string;
  payload: TPayload;
}

export interface ActiveSimulationRecord {
  id: number;
  villageId: number;
  simulationType: 'water' | 'electricity' | 'whatif';
  label: string;
  isSimulated: true;
  inputs: WaterSimulationInput | Record<string, unknown>;
  outputs: WaterSimulationResult | Record<string, unknown>;
  createdAt: string;
}

export interface VillageProfile {
  id: number;
  name: string;
  district: string;
  state: string;
  isDemoData: boolean;
  areaSqKm: number;
  totalPopulation: number;
  totalHouseholds: number;
  annualGrowthRatePct: number;
  latitude: number;
  longitude: number;
  dailyWaterSupplyLiters: number;
  perCapitaWaterLiters: number;
  distributionLossPct: number;
  waterStorageCapacityLiters: number;
  currentWaterStorageLiters: number;
  dailyEnergyDemandKwh: number;
  solarGenerationKwh: number;
  gridSupplyKwh: number;
  outageSimulated: boolean;
  allocatedBudgetInr: number;
  dailyWasteKg: number;
  wasteRecycledPct: number;
  syncVersion: number;
  updatedAt: string;
}

export interface HouseholdWardRecord {
  id: number;
  villageId: number;
  wardName: string;
  householdCount: number;
  pipedWaterConnected: number;
  solarRooftopCount: number;
  avgMembers: number;
}

export interface InfrastructureAsset {
  id: number;
  villageId: number;
  code: string;
  name: string;
  category: AssetCategory;
  condition: ConditionLevel;
  conditionScore: number; // 0 - 100
  priority: PriorityLevel;
  status: ProjectStatus;
  waterStatus: WaterSupplyStatus;
  electricityStatus: ElectricitySupplyStatus;
  wardName: string;
  occupants: number;
  hasSolarRoof: boolean;
  capacityLabel: string;
  utilizationPct: number;
  latitude: number;
  longitude: number;
  sceneX: number;
  sceneZ: number;
  notes: string;
  lastInspected: string;
  version: number;
  updatedAt: string;
}

export interface WaterResource {
  id: number;
  villageId: number;
  name: string;
  sourceType: 'Overhead Tank' | 'Borewell' | 'Check Dam' | 'Rainwater Pond' | 'Filtration Plant';
  capacityLiters: number;
  dailyYieldLiters: number;
  qualityStatus: 'Potable' | 'Needs Filtration' | 'Seasonal';
  condition: ConditionLevel;
  latitude: number;
  longitude: number;
}

export interface EnergyResource {
  id: number;
  villageId: number;
  name: string;
  sourceType: 'Solar Microgrid' | 'Grid Feeder' | 'Solar Streetlights' | 'Biogas Unit';
  capacityKw: number;
  dailyOutputKwh: number;
  uptimePct: number;
  condition: ConditionLevel;
}

export interface TransformerUnit {
  id: number;
  villageId: number;
  code: string;
  name: string;
  zone: string;
  capacityKva: number;
  loadPct: number;
  temperatureC: number;
  status: 'Operational' | 'Overloaded' | 'Fault' | 'Offline';
  condition: ConditionLevel;
  householdsServed: number;
  lastServiced: string;
}

export interface WasteRecord {
  id: number;
  villageId: number;
  wardName: string;
  dailyWasteKg: number;
  wetCompostKg: number;
  dryRecycledKg: number;
  landfillKg: number;
  collectionCoveragePct: number;
  segregationScore: number; // 0 - 100
  status: 'Optimal' | 'Attention Needed' | 'Overloaded';
  updatedAt: string;
}

export interface SmartAlert {
  id: number;
  villageId: number;
  code: string;
  title: string;
  detail: string;
  severity: AlertSeverity;
  category: string;
  relatedAssetId: number | null;
  relatedAssetCode: string | null;
  status: AlertStatus;
  createdAt: string;
  updatedAt: string;
}

export interface PopulationRecord {
  id: number;
  villageId: number;
  year: number;
  population: number;
  households: number;
  growthRatePct: number;
  isProjected: boolean;
}

export interface DevelopmentProject {
  id: number;
  villageId: number;
  name: string;
  sector: string;
  status: 'Planned' | 'In Progress' | 'Completed' | 'Delayed';
  progressPct: number;
  estimatedCostInr: number;
  targetBeneficiaries: number;
  targetCompletion: string;
}

export interface BudgetItem {
  id: number;
  villageId: number;
  scenarioName: string;
  sector: 'Water Supply' | 'Energy & Solar' | 'Roads & Drainage' | 'Education & Health' | 'Digital & Civic';
  itemName: string;
  unit: string;
  quantity: number;
  unitPriceInr: number;
  expectedBenefitScore: number; // 1 - 100 impact rating
  isEstimate: boolean;
  notes: string;
}

export interface WaterSimulationInput {
  population: number;
  consumptionPerPersonLpd: number;
  availableSupplyLpd: number;
  distributionLossPct: number;
  annualGrowthRatePct: number;
}

export interface WaterForecastPoint {
  horizonYears: number;
  year: number;
  projectedPopulation: number;
  requiredGrossLpd: number;
  netDemandLpd: number;
  effectiveSupplyLpd: number;
  shortageLpd: number;
  availabilityPct: number;
}

export interface WaterSimulationResult {
  inputs: WaterSimulationInput;
  netDailyDemandLpd: number;
  grossRequiredSupplyLpd: number;
  effectiveSupplyLpd: number;
  lossVolumeLpd: number;
  dailyShortageLpd: number;
  dailySurplusLpd: number;
  waterAvailabilityPct: number;
  stressCategory: 'Secure' | 'Watch' | 'Stressed' | 'Critical Deficit';
  forecasts: WaterForecastPoint[];
  recommendations: string[];
}

export interface HouseholdWaterBreakdown {
  wardName: string;
  householdCount: number;
  pipedWaterConnected: number;
  pipedCoveragePct: number;
  estimatedDailyDemandLpd: number;
  estimatedSupplyLpd: number;
  litersPerHouseholdDay: number;
  shortageRisk: 'Secure' | 'Watch' | 'Deficit';
}

export interface ElectricitySimulationInput {
  households: number;
  householdDailyKwh: number;
  civicAndAgriDemandKwh: number;
  solarGenerationKwh: number;
  gridSupplyKwh: number;
  outageSimulated: boolean;
  transformers?: TransformerUnit[];
}

export interface ElectricitySimulationResult {
  totalDemandKwh: number;
  householdDemandKwh: number;
  civicAndAgriDemandKwh: number;
  kwhPerHouseholdDay: number;
  effectiveSolarKwh: number;
  effectiveGridKwh: number;
  totalAvailableKwh: number;
  shortageKwh: number;
  surplusKwh: number;
  availabilityPct: number;
  renewableSharePct: number;
  outageActive: boolean;
  peakTransformerLoadPct: number;
  overloadedTransformers: number;
  statusCategory: 'Stable' | 'Tight Reserve' | 'Shortage' | 'Grid Outage';
  hourlyProfile: Array<{
    hour: string;
    demandKw: number;
    solarKw: number;
    gridKw: number;
  }>;
  recommendations: string[];
}

export interface WasteSimulationResult {
  totalDailyWasteKg: number;
  perCapitaWasteKg: number;
  wetCompostKg: number;
  dryRecycledKg: number;
  landfillKg: number;
  diversionRatePct: number;
  avgCollectionCoveragePct: number;
  performanceScore: number; // 0 - 100
  excessiveWasteAlert: boolean;
  overloadedWards: string[];
  recommendations: string[];
}

export interface WhatIfScenarioInput {
  populationGrowthPct: number; // e.g. 0 to 50% growth shock or projection
  waterSupplyCapacityLpd: number;
  electricityGenerationKwh: number;
  householdCount: number;
  solarPanelCapacityKw: number;
  developmentBudgetInr: number;
}

export interface WhatIfScenarioResult {
  inputs: WhatIfScenarioInput;
  baseline: {
    population: number;
    households: number;
    waterDemandLpd: number;
    waterEffectiveSupplyLpd: number;
    waterShortageLpd: number;
    electricityDemandKwh: number;
    electricityAvailableKwh: number;
    electricityShortageKwh: number;
    solarGenerationKwh: number;
  };
  projected: {
    population: number;
    households: number;
    waterDemandLpd: number;
    waterEffectiveSupplyLpd: number;
    waterShortageLpd: number;
    waterAvailabilityPct: number;
    electricityDemandKwh: number;
    electricityAvailableKwh: number;
    electricityShortageKwh: number;
    electricityAvailabilityPct: number;
    solarGenerationKwh: number;
    renewableSharePct: number;
  };
  infrastructureRequirements: {
    extraWaterTanks: number;
    extraTransformers: number;
    extraClassrooms: number;
    extraHealthBeds: number;
    extraCompostUnits: number;
    extraSolarKw: number;
  };
  financials: {
    estimatedExpensesInr: number;
    budgetAllocatedInr: number;
    remainingBudgetInr: number;
    isOverBudget: boolean;
    breakdown: Array<{ label: string; costInr: number }>;
  };
  comparisonSeries: Array<{
    metric: string;
    current: number;
    scenario: number;
    unit: string;
  }>;
  summaryNotes: string[];
}

export interface PopulationProjectionResult {
  currentPopulation: number;
  currentHouseholds: number;
  avgHouseholdSize: number;
  annualGrowthRatePct: number;
  year5Population: number;
  year10Population: number;
  year20Population: number;
  year5Households: number;
  year10Households: number;
  year20Households: number;
  series: Array<{
    year: number;
    yearsAhead: number;
    population: number;
    households: number;
    projectedWaterDemandLpd: number;
  }>;
}

export interface SimulationScenario {
  id: number;
  villageId: number;
  name: string;
  description: string;
  populationInput: number;
  consumptionPerPersonLpd: number;
  availableSupplyLpd: number;
  distributionLossPct: number;
  annualGrowthRatePct: number;
  estimatedCapexInr: number;
  dailyDemandLpd: number;
  dailyShortageLpd: number;
  availabilityPct: number;
  createdAt: string;
}

export interface AIRecommendationRecord {
  id: number;
  villageId: number;
  prompt: string;
  response: string;
  engine: 'gemini' | 'rule-based';
  modelName: string;
  createdAt: string;
}

export interface ActivityLogItem {
  id: string;
  timestamp: string;
  category: string;
  title: string;
  detail: string;
  severity: 'info' | 'warning' | 'critical' | 'positive';
}

export interface VillageSnapshot {
  syncVersion: number;
  village: VillageProfile;
  households: HouseholdWardRecord[];
  infrastructure: InfrastructureAsset[];
  waterResources: WaterResource[];
  energyResources: EnergyResource[];
  transformers: TransformerUnit[];
  wasteRecords: WasteRecord[];
  alerts: SmartAlert[];
  populationRecords: PopulationRecord[];
  developmentProjects: DevelopmentProject[];
  budgetItems: BudgetItem[];
  scenarios: SimulationScenario[];
  activeWaterSimulation: ActiveSimulationRecord | null;
  recommendations: AIRecommendationRecord[];
  runtime: {
    databaseEngine: string;
    geminiConfigured: boolean;
    demoDataNotice: string;
  };
}
