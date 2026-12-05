import type {
  AlertStatus,
  AssetCategory,
  BudgetItem,
  ConditionLevel,
  PriorityLevel,
  ProjectStatus,
  TransformerUnit,
  VillageProfile,
  VillageSnapshot,
  WasteRecord,
  WaterSimulationInput,
} from './types';

async function requestJSON<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchVillageSnapshot(): Promise<VillageSnapshot> {
  return requestJSON<VillageSnapshot>('/api/snapshot');
}

export async function updateVillageProfile(
  payload: Partial<
    Pick<
      VillageProfile,
      | 'name'
      | 'district'
      | 'state'
      | 'totalPopulation'
      | 'totalHouseholds'
      | 'annualGrowthRatePct'
      | 'dailyWaterSupplyLiters'
      | 'perCapitaWaterLiters'
      | 'distributionLossPct'
      | 'waterStorageCapacityLiters'
      | 'currentWaterStorageLiters'
      | 'dailyEnergyDemandKwh'
      | 'solarGenerationKwh'
      | 'gridSupplyKwh'
      | 'outageSimulated'
      | 'allocatedBudgetInr'
      | 'dailyWasteKg'
      | 'wasteRecycledPct'
    >
  >,
): Promise<VillageSnapshot> {
  return requestJSON<VillageSnapshot>('/api/village', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export interface InfrastructurePayload {
  code?: string;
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
}

export async function createInfrastructure(
  payload: InfrastructurePayload,
): Promise<{ id: number; snapshot: VillageSnapshot }> {
  return requestJSON('/api/infrastructure', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateInfrastructure(
  id: number,
  payload: Partial<InfrastructurePayload>,
): Promise<{ snapshot: VillageSnapshot }> {
  return requestJSON(`/api/infrastructure/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteInfrastructure(id: number): Promise<{ snapshot: VillageSnapshot }> {
  return requestJSON(`/api/infrastructure/${id}`, { method: 'DELETE' });
}

export async function updateTransformer(
  id: number,
  payload: Partial<Pick<TransformerUnit, 'loadPct' | 'temperatureC' | 'status' | 'condition'>>,
): Promise<{ snapshot: VillageSnapshot }> {
  return requestJSON(`/api/transformers/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function createWasteRecord(payload: {
  wardName: string;
  dailyWasteKg: number;
  wetCompostKg: number;
  dryRecycledKg: number;
  collectionCoveragePct: number;
  segregationScore: number;
}): Promise<{ snapshot: VillageSnapshot }> {
  return requestJSON('/api/waste', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateWasteRecord(
  id: number,
  payload: Partial<
    Pick<
      WasteRecord,
      'dailyWasteKg' | 'wetCompostKg' | 'dryRecycledKg' | 'collectionCoveragePct' | 'segregationScore' | 'status'
    >
  >,
): Promise<{ snapshot: VillageSnapshot }> {
  return requestJSON(`/api/waste/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function updateAlertStatus(
  id: number,
  status: AlertStatus,
): Promise<{ snapshot: VillageSnapshot }> {
  return requestJSON(`/api/alerts/${id}`, {
    method: 'PUT',
    body: JSON.stringify({ status }),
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
  return requestJSON('/api/simulations', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteSimulationScenario(id: number): Promise<{ snapshot: VillageSnapshot }> {
  return requestJSON(`/api/simulations/${id}`, { method: 'DELETE' });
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
): Promise<{ snapshot: VillageSnapshot }> {
  return requestJSON('/api/budget', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteBudgetItem(id: number): Promise<{ snapshot: VillageSnapshot }> {
  return requestJSON(`/api/budget/${id}`, { method: 'DELETE' });
}

export async function resetDemoData(): Promise<{ snapshot: VillageSnapshot }> {
  return requestJSON('/api/settings/reset-demo', { method: 'POST' });
}

export async function askVillageAssistant(payload: {
  prompt: string;
  mode: 'auto' | 'rule-based';
  reportMode?: boolean;
  waterSimulation?: WaterSimulationInput;
}): Promise<{
  id: number;
  prompt: string;
  response: string;
  engine: 'gemini' | 'rule-based';
  modelName: string;
  fallbackReason?: string;
  createdAt: string;
  snapshot: VillageSnapshot;
}> {
  return requestJSON('/api/ai/analyze', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
