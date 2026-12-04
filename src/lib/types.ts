export type NavSection =
  | 'dashboard'
  | 'village3d'
  | 'geomap'
  | 'water'
  | 'population'
  | 'infrastructure'
  | 'budget'
  | 'assistant'
  | 'reports';

export type AssetCategory =
  | 'water'
  | 'education'
  | 'healthcare'
  | 'energy'
  | 'roads'
  | 'housing'
  | 'agriculture'
  | 'civic';

export type ConditionLevel = 'Optimal' | 'Good' | 'Moderate' | 'Critical';
export type PriorityLevel = 'Low' | 'Medium' | 'High' | 'Urgent';
export type ProjectStatus = 'Operational' | 'Planned' | 'In Progress' | 'Maintenance Required';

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
  dailyEnergyDemandKwh: number;
  solarGenerationKwh: number;
  updatedAt: string;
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
  capacityLabel: string;
  utilizationPct: number;
  latitude: number;
  longitude: number;
  sceneX: number;
  sceneZ: number;
  notes: string;
  lastInspected: string;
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
  village: VillageProfile;
  infrastructure: InfrastructureAsset[];
  waterResources: WaterResource[];
  energyResources: EnergyResource[];
  populationRecords: PopulationRecord[];
  developmentProjects: DevelopmentProject[];
  budgetItems: BudgetItem[];
  scenarios: SimulationScenario[];
  recommendations: AIRecommendationRecord[];
  runtime: {
    databaseEngine: string;
    geminiConfigured: boolean;
    demoDataNotice: string;
  };
}
