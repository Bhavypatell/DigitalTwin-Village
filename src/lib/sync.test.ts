import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyAuthoritativeSnapshot,
  applyOptimisticAssetUpdate,
  applyRealtimeEvent,
  createInitialSyncState,
  rollbackOptimisticState,
  shouldProcessRealtimeEvent,
} from './syncReducer';
import type { InfrastructureAsset, RealtimeEventEnvelope, VillageSnapshot } from './types';

function makeAsset(overrides?: Partial<InfrastructureAsset>): InfrastructureAsset {
  return {
    id: 10,
    villageId: 1,
    code: 'HOUSE-001',
    name: 'North Ward Residence #1',
    category: 'housing',
    condition: 'Good',
    conditionScore: 84,
    priority: 'Low',
    status: 'Operational',
    waterStatus: 'Available',
    electricityStatus: 'Connected',
    wardName: 'Ward 1 (North)',
    occupants: 4,
    hasSolarRoof: true,
    capacityLabel: '4 residents · Ward 1 (North)',
    utilizationPct: 80,
    latitude: 22.565,
    longitude: 72.927,
    sceneX: -41.5,
    sceneZ: -25.5,
    notes: 'Baseline house',
    lastInspected: '2026-12-01',
    version: 1,
    updatedAt: '2026-12-04T00:00:00.000Z',
    ...overrides,
  };
}

function makeSnapshot(version = 1): VillageSnapshot {
  return {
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
      currentWaterStorageLiters: 112000,
      dailyEnergyDemandKwh: 3240,
      solarGenerationKwh: 1480,
      gridSupplyKwh: 1840,
      outageSimulated: false,
      allocatedBudgetInr: 11000000,
      dailyWasteKg: 1455,
      wasteRecycledPct: 68,
      syncVersion: version,
      updatedAt: '2026-12-04T00:00:00.000Z',
    },
    syncVersion: version,
    activeWaterSimulation: null,
    households: [],
    infrastructure: [makeAsset()],
    waterResources: [],
    energyResources: [],
    transformers: [],
    wasteRecords: [],
    alerts: [],
    populationRecords: [],
    developmentProjects: [],
    budgetItems: [],
    scenarios: [],
    recommendations: [],
    runtime: {
      databaseEngine: 'SQLite',
      geminiConfigured: false,
      demoDataNotice: 'Demo',
    },
  };
}

test('syncReducer deduplicates repeated eventIds and ignores stale versions', () => {
  let state = createInitialSyncState();
  state = applyAuthoritativeSnapshot(state, makeSnapshot(5), true);

  const staleEvt: RealtimeEventEnvelope = {
    eventId: 4,
    type: 'infrastructure.updated',
    version: 4,
    timestamp: '2026-12-04T00:01:00.000Z',
    payload: { asset: makeAsset({ waterStatus: 'Shortage', version: 2 }) },
  };
  assert.equal(shouldProcessRealtimeEvent(state, staleEvt), false);
  state = applyRealtimeEvent(state, staleEvt);
  assert.equal(state.snapshot!.infrastructure[0].waterStatus, 'Available');

  const freshEvt: RealtimeEventEnvelope = {
    eventId: 6,
    type: 'infrastructure.updated',
    version: 6,
    timestamp: '2026-12-04T00:02:00.000Z',
    payload: { asset: makeAsset({ waterStatus: 'Shortage', version: 2 }) },
  };
  assert.equal(shouldProcessRealtimeEvent(state, freshEvt), true);
  state = applyRealtimeEvent(state, freshEvt);
  assert.equal(state.syncVersion, 6);
  assert.equal(state.snapshot!.infrastructure[0].waterStatus, 'Shortage');

  // Exact duplicate eventId must be ignored
  assert.equal(shouldProcessRealtimeEvent(state, freshEvt), false);
});

test('syncReducer applies infrastructure.created and infrastructure.deleted consistently', () => {
  let state = applyAuthoritativeSnapshot(createInitialSyncState(), makeSnapshot(1), true);
  const newHouse = makeAsset({ id: 17, code: 'HOUSE-017', name: 'Expansion Residence #17' });

  state = applyRealtimeEvent(state, {
    eventId: 101,
    type: 'infrastructure.created',
    version: 2,
    timestamp: '2026-12-04T00:03:00.000Z',
    payload: { asset: newHouse },
  });
  assert.equal(state.snapshot!.infrastructure.length, 2);
  assert.ok(state.snapshot!.infrastructure.some((a) => a.code === 'HOUSE-017'));

  state = applyRealtimeEvent(state, {
    eventId: 102,
    type: 'infrastructure.deleted',
    version: 3,
    timestamp: '2026-12-04T00:04:00.000Z',
    payload: { id: 17, code: 'HOUSE-017' },
  });
  assert.equal(state.snapshot!.infrastructure.length, 1);
  assert.equal(state.snapshot!.infrastructure.some((a) => a.code === 'HOUSE-017'), false);
});

test('syncReducer supports optimistic update and clean rollback on failure', () => {
  const initial = applyAuthoritativeSnapshot(createInitialSyncState(), makeSnapshot(2), true);
  const optimistic = applyOptimisticAssetUpdate(initial, 10, {
    electricityStatus: 'Outage',
  });
  assert.equal(optimistic.snapshot!.infrastructure[0].electricityStatus, 'Outage');

  const rolledBack = rollbackOptimisticState(initial, 'HTTP 409 conflict');
  assert.equal(rolledBack.snapshot!.infrastructure[0].electricityStatus, 'Connected');
  assert.equal(rolledBack.lastError, 'HTTP 409 conflict');
});
