import type {
  AIRecommendationRecord,
  AssetCategory,
  BudgetItem,
  ConditionLevel,
  PriorityLevel,
  ProjectStatus,
  VillageProfile,
  VillageSnapshot,
  WaterSimulationInput,
} from './types';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export async function fetchVillageSnapshot(): Promise<VillageSnapshot> {
  return requestJson<VillageSnapshot>('/api/snapshot');
}

export async function updateVillageProfile(
  patch: Partial<
    Pick<
      VillageProfile,
      | 'totalPopulation'
      | 'totalHouseholds'
      | 'annualGrowthRatePct'
      | 'dailyWaterSupplyLiters'
      | 'perCapitaWaterLiters'
      | 'distributionLossPct'
      | 'dailyEnergyDemandKwh'
      | 'solarGenerationKwh'
    >
  >,
): Promise<VillageSnapshot> {
  return requestJson<VillageSnapshot>('/api/village', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

export interface InfrastructurePayload {
  code: string;
  name: string;
  category: AssetCategory;
  condition: ConditionLevel;
  conditionScore: number;
  priority: PriorityLevel;
  status: ProjectStatus;
  capacityLabel: string;
  utilizationPct: number;
  latitude?: number;
  longitude?: number;
  sceneX?: number;
  sceneZ?: number;
  notes: string;
  lastInspected?: string;
}

export async function createInfrastructure(
  payload: InfrastructurePayload,
): Promise<{ id: number; snapshot: VillageSnapshot }> {
  return requestJson('/api/infrastructure', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateInfrastructure(
  id: number,
  payload: Partial<InfrastructurePayload>,
): Promise<{ snapshot: VillageSnapshot }> {
  return requestJson(`/api/infrastructure/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteInfrastructure(
  id: number,
): Promise<{ snapshot: VillageSnapshot }> {
  return requestJson(`/api/infrastructure/${id}`, {
    method: 'DELETE',
  });
}

export interface BudgetPayload {
  scenarioName: string;
  sector: BudgetItem['sector'];
  itemName: string;
  unit: string;
  quantity: number;
  unitPriceInr: number;
  expectedBenefitScore: number;
  notes: string;
}

export async function createBudgetItem(
  payload: BudgetPayload,
): Promise<{ id: number; snapshot: VillageSnapshot }> {
  return requestJson('/api/budget', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteBudgetItem(
  id: number,
): Promise<{ snapshot: VillageSnapshot }> {
  return requestJson(`/api/budget/${id}`, {
    method: 'DELETE',
  });
}

export async function saveSimulationScenario(payload: {
  name: string;
  description: string;
  population: number;
  consumptionPerPersonLpd: number;
  availableSupplyLpd: number;
  distributionLossPct: number;
  annualGrowthRatePct: number;
  estimatedCapexInr: number;
}): Promise<{ id: number; snapshot: VillageSnapshot }> {
  return requestJson('/api/scenarios', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteSimulationScenario(
  id: number,
): Promise<{ snapshot: VillageSnapshot }> {
  return requestJson(`/api/scenarios/${id}`, {
    method: 'DELETE',
  });
}

export async function askVillageAssistant(payload: {
  prompt: string;
  mode?: 'auto' | 'rule-based';
  waterSimulation?: WaterSimulationInput;
}): Promise<{
  record: AIRecommendationRecord;
  fallbackReason?: string;
  snapshot: VillageSnapshot;
}> {
  return requestJson('/api/ai/analyze', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
