import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  askVillageAssistant,
  clearActiveWaterSimulation,
  createBudgetItem,
  createInfrastructure,
  createWasteRecord,
  deleteBudgetItem,
  deleteInfrastructure,
  deleteSimulationScenario,
  fetchInfrastructureAsset,
  fetchVillageSnapshot,
  resetDemoData,
  runBackendWaterSimulation,
  saveSimulationScenario,
  updateAlertStatus,
  updateInfrastructure,
  updateTransformer,
  updateVillageProfile,
  updateWasteRecord,
  type BudgetPayload,
  type InfrastructurePayload,
} from '../lib/api';
import {
  applyAuthoritativeSnapshot,
  applyOptimisticAssetUpdate,
  applyRealtimeEvent,
  createInitialSyncState,
  rollbackOptimisticState,
  type VillageSyncState,
} from '../lib/syncReducer';
import type {
  AlertStatus,
  ConnectionStatus,
  InfrastructureAsset,
  RealtimeEventEnvelope,
  RealtimeEventType,
  SmartAlert,
  TransformerUnit,
  VillageProfile,
  VillageSnapshot,
  WasteRecord,
  WaterSimulationInput,
} from '../lib/types';

const SSE_EVENT_TYPES: RealtimeEventType[] = [
  'sync.connected',
  'infrastructure.created',
  'infrastructure.updated',
  'infrastructure.deleted',
  'water.updated',
  'electricity.updated',
  'population.updated',
  'simulation.completed',
  'alert.created',
  'alert.resolved',
  'snapshot.reset',
];

export interface VillageStoreContextValue {
  snapshot: VillageSnapshot | null;
  assetsById: Map<number, InfrastructureAsset>;
  assetsByCode: Map<string, InfrastructureAsset>;
  syncVersion: number;
  connectionStatus: ConnectionStatus;
  lastSyncedAt: string | null;
  loading: boolean;
  error: string | null;
  mutationError: string | null;
  clearMutationError: () => void;
  refreshSnapshot: (force?: boolean) => Promise<VillageSnapshot | null>;
  fetchLatestAsset: (
    idOrCode: number | string,
  ) => Promise<{ asset: InfrastructureAsset; relatedAlerts: SmartAlert[] } | null>;
  updateVillage: (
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
  ) => Promise<VillageSnapshot>;
  createAsset: (payload: InfrastructurePayload) => Promise<InfrastructureAsset | null>;
  updateAsset: (id: number, payload: Partial<InfrastructurePayload>) => Promise<void>;
  deleteAsset: (id: number) => Promise<void>;
  runWaterSimulationOnBackend: (
    payload: WaterSimulationInput & { label?: string },
  ) => Promise<VillageSnapshot>;
  clearActiveSimulation: () => Promise<VillageSnapshot>;
  saveScenario: (payload: {
    name: string;
    description: string;
    population: number;
    consumptionPerPersonLpd: number;
    availableSupplyLpd: number;
    distributionLossPct: number;
    annualGrowthRatePct: number;
    estimatedCapexInr: number;
  }) => Promise<void>;
  deleteScenario: (id: number) => Promise<void>;
  updateTransformerUnit: (
    id: number,
    payload: Partial<Pick<TransformerUnit, 'loadPct' | 'temperatureC' | 'status' | 'condition'>>,
  ) => Promise<void>;
  addWasteRecord: (payload: {
    wardName: string;
    dailyWasteKg: number;
    wetCompostKg: number;
    dryRecycledKg: number;
    collectionCoveragePct: number;
    segregationScore: number;
  }) => Promise<void>;
  editWasteRecord: (
    id: number,
    payload: Partial<
      Pick<
        WasteRecord,
        | 'dailyWasteKg'
        | 'wetCompostKg'
        | 'dryRecycledKg'
        | 'collectionCoveragePct'
        | 'segregationScore'
        | 'status'
      >
    >,
  ) => Promise<void>;
  addBudget: (payload: BudgetPayload) => Promise<void>;
  removeBudget: (id: number) => Promise<void>;
  setAlertStatus: (id: number, status: AlertStatus) => Promise<void>;
  askAI: (payload: {
    prompt: string;
    mode: 'auto' | 'rule-based';
    waterSimulation?: WaterSimulationInput;
    reportMode?: boolean;
  }) => Promise<{ fallbackReason?: string }>;
  resetDemo: () => Promise<VillageSnapshot>;
}

const VillageStoreContext = createContext<VillageStoreContextValue | null>(null);

export function VillageStoreProvider({ children }: { children: ReactNode }) {
  const [syncState, setSyncState] = useState<VillageSyncState>(() => createInitialSyncState());
  const [loading, setLoading] = useState(true);
  const [initialError, setInitialError] = useState<string | null>(null);

  const stateRef = useRef<VillageSyncState>(syncState);
  stateRef.current = syncState;

  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryAttemptRef = useRef(0);
  const hasConnectedOnceRef = useRef(false);

  const refreshSnapshot = useCallback(async (force = false): Promise<VillageSnapshot | null> => {
    try {
      const data = await fetchVillageSnapshot();
      setSyncState((prev) => applyAuthoritativeSnapshot(prev, data, force));
      setInitialError(null);
      return data;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to connect to DigitalTwin server.';
      if (!stateRef.current.snapshot) {
        setInitialError(msg);
      } else {
        setSyncState((prev) => ({ ...prev, lastError: msg }));
      }
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  // Persistent SSE connection with automatic reconnect + state recovery
  useEffect(() => {
    let disposed = false;

    const cleanupSource = () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
    };

    const connectSSE = () => {
      if (disposed) return;
      cleanupSource();

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSyncState((prev) => ({ ...prev, connectionStatus: 'Offline' }));
        return;
      }

      setSyncState((prev) => ({
        ...prev,
        connectionStatus: hasConnectedOnceRef.current ? 'Reconnecting' : prev.connectionStatus,
      }));

      const es = new EventSource('/api/events');
      eventSourceRef.current = es;

      const handleTypedEvent = (raw: MessageEvent) => {
        try {
          const parsed = JSON.parse(raw.data) as RealtimeEventEnvelope;
          const wasDisconnected =
            hasConnectedOnceRef.current &&
            stateRef.current.connectionStatus !== 'Connected';

          setSyncState((prev) => applyRealtimeEvent(prev, parsed));

          if (parsed.type === 'sync.connected') {
            retryAttemptRef.current = 0;
            const needResync =
              wasDisconnected ||
              !stateRef.current.snapshot ||
              parsed.version > stateRef.current.syncVersion;
            hasConnectedOnceRef.current = true;
            if (needResync) {
              void refreshSnapshot(true);
            }
          }
        } catch {
          // Ignore malformed keepalive frames
        }
      };

      for (const evtName of SSE_EVENT_TYPES) {
        es.addEventListener(evtName, handleTypedEvent as EventListener);
      }

      es.onopen = () => {
        retryAttemptRef.current = 0;
        setSyncState((prev) => ({ ...prev, connectionStatus: 'Connected' }));
      };

      es.onerror = () => {
        if (disposed) return;
        es.close();
        eventSourceRef.current = null;
        const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
        setSyncState((prev) => ({
          ...prev,
          connectionStatus: isOffline ? 'Offline' : 'Reconnecting',
        }));

        if (!isOffline) {
          const delayMs = Math.min(8000, 1200 * Math.pow(1.6, retryAttemptRef.current));
          retryAttemptRef.current += 1;
          reconnectTimerRef.current = setTimeout(() => {
            if (!disposed) connectSSE();
          }, delayMs);
        }
      };
    };

    const handleOffline = () => {
      cleanupSource();
      setSyncState((prev) => ({ ...prev, connectionStatus: 'Offline' }));
    };

    const handleOnline = () => {
      retryAttemptRef.current = 0;
      setSyncState((prev) => ({ ...prev, connectionStatus: 'Reconnecting' }));
      void refreshSnapshot(true);
      connectSSE();
    };

    void refreshSnapshot(true);
    connectSSE();

    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);

    return () => {
      disposed = true;
      cleanupSource();
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [refreshSnapshot]);

  const fetchLatestAsset = useCallback(async (idOrCode: number | string) => {
    try {
      const res = await fetchInfrastructureAsset(idOrCode);
      if (res.asset) {
        setSyncState((prev) => {
          if (!prev.snapshot) return prev;
          const idx = prev.snapshot.infrastructure.findIndex((a) => a.id === res.asset.id);
          if (idx === -1) return prev;
          const nextInfra = [...prev.snapshot.infrastructure];
          nextInfra[idx] = res.asset;
          return {
            ...prev,
            syncVersion: Math.max(prev.syncVersion, res.syncVersion),
            snapshot: { ...prev.snapshot, infrastructure: nextInfra },
          };
        });
      }
      return { asset: res.asset, relatedAlerts: res.relatedAlerts };
    } catch {
      return null;
    }
  }, []);

  const updateVillage: VillageStoreContextValue['updateVillage'] = useCallback(async (payload) => {
    const updated = await updateVillageProfile(payload);
    setSyncState((prev) => applyAuthoritativeSnapshot(prev, updated, false));
    return updated;
  }, []);

  const createAsset: VillageStoreContextValue['createAsset'] = useCallback(async (payload) => {
    try {
      const res = await createInfrastructure(payload);
      setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, false));
      return res.asset;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to create asset.';
      setSyncState((prev) => ({ ...prev, lastError: msg }));
      throw err;
    }
  }, []);

  const updateAsset: VillageStoreContextValue['updateAsset'] = useCallback(async (id, payload) => {
    const previous = stateRef.current;
    // Optimistic patch for snappy UX — automatically rolled back on API error
    setSyncState((prev) =>
      applyOptimisticAssetUpdate(prev, id, {
        ...(payload.name !== undefined ? { name: payload.name } : {}),
        ...(payload.condition !== undefined ? { condition: payload.condition } : {}),
        ...(payload.conditionScore !== undefined ? { conditionScore: payload.conditionScore } : {}),
        ...(payload.status !== undefined ? { status: payload.status } : {}),
        ...(payload.waterStatus !== undefined ? { waterStatus: payload.waterStatus } : {}),
        ...(payload.electricityStatus !== undefined
          ? { electricityStatus: payload.electricityStatus }
          : {}),
        ...(payload.priority !== undefined ? { priority: payload.priority } : {}),
      }),
    );

    try {
      const res = await updateInfrastructure(id, payload);
      setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, false));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update asset. Restored last valid state.';
      setSyncState(rollbackOptimisticState(previous, msg));
      throw err;
    }
  }, []);

  const deleteAsset: VillageStoreContextValue['deleteAsset'] = useCallback(async (id) => {
    const previous = stateRef.current;
    try {
      const res = await deleteInfrastructure(id);
      setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, false));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete asset. Restored last valid state.';
      setSyncState(rollbackOptimisticState(previous, msg));
      throw err;
    }
  }, []);

  const runWaterSimulationOnBackend: VillageStoreContextValue['runWaterSimulationOnBackend'] =
    useCallback(async (payload) => {
      const res = await runBackendWaterSimulation(payload);
      setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, false));
      return res.snapshot;
    }, []);

  const clearActiveSimulation: VillageStoreContextValue['clearActiveSimulation'] = useCallback(
    async () => {
      const res = await clearActiveWaterSimulation();
      setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, false));
      return res.snapshot;
    },
    [],
  );

  const saveScenario: VillageStoreContextValue['saveScenario'] = useCallback(async (payload) => {
    const res = await saveSimulationScenario(payload);
    setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, false));
  }, []);

  const deleteScenario: VillageStoreContextValue['deleteScenario'] = useCallback(async (id) => {
    const res = await deleteSimulationScenario(id);
    setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, false));
  }, []);

  const updateTransformerUnit: VillageStoreContextValue['updateTransformerUnit'] = useCallback(
    async (id, payload) => {
      const res = await updateTransformer(id, payload);
      setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, false));
    },
    [],
  );

  const addWasteRecord: VillageStoreContextValue['addWasteRecord'] = useCallback(async (payload) => {
    const res = await createWasteRecord(payload);
    setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, false));
  }, []);

  const editWasteRecord: VillageStoreContextValue['editWasteRecord'] = useCallback(
    async (id, payload) => {
      const res = await updateWasteRecord(id, payload);
      setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, false));
    },
    [],
  );

  const addBudget: VillageStoreContextValue['addBudget'] = useCallback(async (payload) => {
    const res = await createBudgetItem(payload);
    setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, false));
  }, []);

  const removeBudget: VillageStoreContextValue['removeBudget'] = useCallback(async (id) => {
    const res = await deleteBudgetItem(id);
    setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, false));
  }, []);

  const setAlertStatus: VillageStoreContextValue['setAlertStatus'] = useCallback(
    async (id, status) => {
      const res = await updateAlertStatus(id, status);
      setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, false));
    },
    [],
  );

  const askAI: VillageStoreContextValue['askAI'] = useCallback(async (payload) => {
    const res = await askVillageAssistant(payload);
    setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, false));
    return { fallbackReason: res.fallbackReason };
  }, []);

  const resetDemo: VillageStoreContextValue['resetDemo'] = useCallback(async () => {
    const res = await resetDemoData();
    setSyncState((prev) => applyAuthoritativeSnapshot(prev, res.snapshot, true));
    return res.snapshot;
  }, []);

  const clearMutationError = useCallback(() => {
    setSyncState((prev) => ({ ...prev, lastError: null }));
  }, []);

  const assetsById = useMemo(() => {
    const map = new Map<number, InfrastructureAsset>();
    if (syncState.snapshot) {
      for (const a of syncState.snapshot.infrastructure) {
        map.set(a.id, a);
      }
    }
    return map;
  }, [syncState.snapshot]);

  const assetsByCode = useMemo(() => {
    const map = new Map<string, InfrastructureAsset>();
    if (syncState.snapshot) {
      for (const a of syncState.snapshot.infrastructure) {
        map.set(a.code, a);
      }
    }
    return map;
  }, [syncState.snapshot]);

  const value: VillageStoreContextValue = {
    snapshot: syncState.snapshot,
    assetsById,
    assetsByCode,
    syncVersion: syncState.syncVersion,
    connectionStatus: syncState.connectionStatus,
    lastSyncedAt: syncState.lastSyncedAt,
    loading,
    error: initialError,
    mutationError: syncState.lastError,
    clearMutationError,
    refreshSnapshot,
    fetchLatestAsset,
    updateVillage,
    createAsset,
    updateAsset,
    deleteAsset,
    runWaterSimulationOnBackend,
    clearActiveSimulation,
    saveScenario,
    deleteScenario,
    updateTransformerUnit,
    addWasteRecord,
    editWasteRecord,
    addBudget,
    removeBudget,
    setAlertStatus,
    askAI,
    resetDemo,
  };

  return <VillageStoreContext.Provider value={value}>{children}</VillageStoreContext.Provider>;
}

export function useVillageStore(): VillageStoreContextValue {
  const ctx = useContext(VillageStoreContext);
  if (!ctx) {
    throw new Error('useVillageStore must be used inside a VillageStoreProvider');
  }
  return ctx;
}
