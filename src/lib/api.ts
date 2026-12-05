import type {
  ActiveSimulationRecord,
  AlertStatus,
  AssetCategory,
  BudgetItem,
  ConditionLevel,
  ElectricitySupplyStatus,
  InfrastructureAsset,
  PriorityLevel,
  ProjectStatus,
  SmartAlert,
  TransformerUnit,
  VillageProfile,
  VillageSnapshot,
  WasteRecord,
  WaterSimulationInput,
  WaterSimulationResult,
  WaterSupplyStatus,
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

export async function fetchInfrastructureAsset(idOrCode: number | string): Promise<{
  ok: boolean;
  syncVersion: number;
  asset: InfrastructureAsset;
  relatedAlerts: SmartAlert[];
}> {
  return requestJSON(`/api/infrastructure/${encodeURIComponent(String(idOrCode))}`);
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
  waterStatus?: WaterSupplyStatus;
  electricityStatus?: ElectricitySupplyStatus;
  wardName?: string;
  occupants?: number;
  hasSolarRoof?: boolean;
  capacityLabel: string;
  utilizationPct: number;
  latitude?: number;
  longitude?: number;
  sceneX?: number;
  sceneZ?: number;
  notes: string;
  expectedVersion?: number;
}

export async function createInfrastructure(
  payload: InfrastructurePayload,
): Promise<{ id: number; version: number; asset: InfrastructureAsset | null; snapshot: VillageSnapshot }> {
  return requestJSON('/api/infrastructure', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateInfrastructure(
  idOrCode: number | string,
  payload: Partial<InfrastructurePayload>,
): Promise<{ version: number; asset: InfrastructureAsset | null; snapshot: VillageSnapshot }> {
  return requestJSON(`/api/infrastructure/${encodeURIComponent(String(idOrCode))}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export async function deleteInfrastructure(
  idOrCode: number | string,
): Promise<{ id: number; code: string; version: number; snapshot: VillageSnapshot }> {
  return requestJSON(`/api/infrastructure/${encodeURIComponent(String(idOrCode))}`, {
    method: 'DELETE',
  });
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

export async function runBackendWaterSimulation(
  payload: WaterSimulationInput & { label?: string },
): Promise<{
  ok: boolean;
  simulationId: number;
  version: number;
  result: WaterSimulationResult;
  activeWaterSimulation: ActiveSimulationRecord | null;
  snapshot: VillageSnapshot;
}> {
  return requestJSON('/api/simulations/run', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function clearActiveWaterSimulation(): Promise<{
  ok: boolean;
  version: number;
  snapshot: VillageSnapshot;
}> {
  return requestJSON('/api/simulations/active', {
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
