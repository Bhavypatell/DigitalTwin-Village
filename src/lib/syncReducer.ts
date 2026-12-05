import type {
  ActiveSimulationRecord,
  ConnectionStatus,
  InfrastructureAsset,
  RealtimeEventEnvelope,
  SmartAlert,
  VillageProfile,
  VillageSnapshot,
} from './types';

export interface VillageSyncState {
  snapshot: VillageSnapshot | null;
  syncVersion: number;
  seenEventIds: number[];
  connectionStatus: ConnectionStatus;
  lastSyncedAt: string | null;
  lastError: string | null;
}

const MAX_SEEN_EVENT_IDS = 300;

export function createInitialSyncState(): VillageSyncState {
  return {
    snapshot: null,
    syncVersion: 0,
    seenEventIds: [],
    connectionStatus: 'Reconnecting',
    lastSyncedAt: null,
    lastError: null,
  };
}

function recordEventId(seen: number[], eventId: number): number[] {
  const next = [...seen, eventId];
  return next.length > MAX_SEEN_EVENT_IDS ? next.slice(next.length - MAX_SEEN_EVENT_IDS) : next;
}

function upsertAsset(
  list: InfrastructureAsset[],
  asset: InfrastructureAsset,
): InfrastructureAsset[] {
  const idx = list.findIndex((a) => a.id === asset.id || a.code === asset.code);
  if (idx === -1) {
    return [...list, asset].sort(
      (a, b) => a.conditionScore - b.conditionScore || a.code.localeCompare(b.code),
    );
  }
  const existing = list[idx];
  // Reject stale per-asset version overwrite
  if (asset.version < existing.version) {
    return list;
  }
  const copy = [...list];
  copy[idx] = asset;
  return copy;
}

function upsertAlert(list: SmartAlert[], alert: SmartAlert): SmartAlert[] {
  const idx = list.findIndex((a) => a.id === alert.id || a.code === alert.code);
  if (idx === -1) {
    return [alert, ...list];
  }
  const copy = [...list];
  copy[idx] = alert;
  return copy;
}

/** Determines whether an incoming SSE event should be processed (dedup + monotonic version guard) */
export function shouldProcessRealtimeEvent(
  state: VillageSyncState,
  event: RealtimeEventEnvelope,
): boolean {
  if (!Number.isFinite(event.eventId) || event.eventId <= 0) return false;
  if (state.seenEventIds.includes(event.eventId)) return false;
  if (event.type === 'snapshot.reset' || event.type === 'sync.connected') return true;
  // Ignore stale updates from older backend state versions
  if (event.version < state.syncVersion) return false;
  return true;
}

/** Replaces the authoritative snapshot when incoming version is newer (or forced on reconnect/reset) */
export function applyAuthoritativeSnapshot(
  state: VillageSyncState,
  snapshot: VillageSnapshot,
  force = false,
): VillageSyncState {
  const incomingVersion = Number(snapshot.syncVersion ?? snapshot.village.syncVersion ?? 1);
  if (!force && state.snapshot && incomingVersion < state.syncVersion) {
    return state;
  }
  return {
    ...state,
    snapshot,
    syncVersion: incomingVersion,
    lastSyncedAt: new Date().toISOString(),
    lastError: null,
  };
}

/** Applies a typed SSE event incrementally to normalized snapshot state without remounting consumers */
export function applyRealtimeEvent(
  state: VillageSyncState,
  event: RealtimeEventEnvelope,
): VillageSyncState {
  if (!shouldProcessRealtimeEvent(state, event)) {
    return state;
  }

  const nextSeen = recordEventId(state.seenEventIds, event.eventId);

  if (event.type === 'sync.connected') {
    return {
      ...state,
      seenEventIds: nextSeen,
      connectionStatus: 'Connected',
      lastSyncedAt: event.timestamp,
      lastError: null,
    };
  }

  const payload = (event.payload ?? {}) as Record<string, unknown>;

  if (event.type === 'snapshot.reset' && payload.snapshot) {
    const snap = payload.snapshot as VillageSnapshot;
    return {
      ...state,
      snapshot: snap,
      syncVersion: snap.syncVersion ?? event.version,
      seenEventIds: nextSeen,
      lastSyncedAt: event.timestamp,
      lastError: null,
    };
  }

  if (!state.snapshot) {
    if (payload.snapshot) {
      const snap = payload.snapshot as VillageSnapshot;
      return {
        ...state,
        snapshot: snap,
        syncVersion: Math.max(state.syncVersion, event.version),
        seenEventIds: nextSeen,
        lastSyncedAt: event.timestamp,
      };
    }
    return { ...state, seenEventIds: nextSeen };
  }

  // If event carries a complete updated snapshot (e.g. village baseline / waste / budget update)
  if (payload.snapshot) {
    const snap = payload.snapshot as VillageSnapshot;
    return {
      ...state,
      snapshot: snap,
      syncVersion: Math.max(state.syncVersion, snap.syncVersion ?? event.version),
      seenEventIds: nextSeen,
      lastSyncedAt: event.timestamp,
      lastError: null,
    };
  }

  let nextSnap: VillageSnapshot = {
    ...state.snapshot,
    syncVersion: Math.max(state.syncVersion, event.version),
  };

  if (payload.village) {
    nextSnap = { ...nextSnap, village: payload.village as VillageProfile };
  }
  if (Array.isArray(payload.alerts)) {
    nextSnap = { ...nextSnap, alerts: payload.alerts as SmartAlert[] };
  }

  switch (event.type) {
    case 'infrastructure.created':
    case 'infrastructure.updated': {
      const asset = payload.asset as InfrastructureAsset | undefined;
      if (asset) {
        nextSnap = {
          ...nextSnap,
          infrastructure: upsertAsset(nextSnap.infrastructure, asset),
        };
      }
      break;
    }
    case 'infrastructure.deleted': {
      const delId = Number(payload.id);
      const delCode = typeof payload.code === 'string' ? payload.code : '';
      nextSnap = {
        ...nextSnap,
        infrastructure: nextSnap.infrastructure.filter(
          (a) => a.id !== delId && (delCode ? a.code !== delCode : true),
        ),
        alerts: Array.isArray(payload.alerts)
          ? (payload.alerts as SmartAlert[])
          : nextSnap.alerts.filter((al) => al.relatedAssetId !== delId && al.relatedAssetCode !== delCode),
      };
      break;
    }
    case 'water.updated':
    case 'electricity.updated': {
      const asset = payload.asset as InfrastructureAsset | undefined;
      if (asset) {
        nextSnap = {
          ...nextSnap,
          infrastructure: upsertAsset(nextSnap.infrastructure, asset),
        };
      }
      break;
    }
    case 'population.updated': {
      if (payload.village) {
        nextSnap = { ...nextSnap, village: payload.village as VillageProfile };
      }
      break;
    }
    case 'simulation.completed': {
      if ('activeWaterSimulation' in payload) {
        nextSnap = {
          ...nextSnap,
          activeWaterSimulation: (payload.activeWaterSimulation as ActiveSimulationRecord | null) ?? null,
        };
      }
      break;
    }
    case 'alert.created':
    case 'alert.resolved': {
      const alert = payload.alert as SmartAlert | undefined;
      if (alert) {
        nextSnap = {
          ...nextSnap,
          alerts: upsertAlert(nextSnap.alerts, alert),
        };
      }
      break;
    }
    default:
      break;
  }

  return {
    ...state,
    snapshot: nextSnap,
    syncVersion: Math.max(state.syncVersion, event.version),
    seenEventIds: nextSeen,
    lastSyncedAt: event.timestamp,
    lastError: null,
  };
}

/** Optimistically patches a single infrastructure asset while retaining rollback capability */
export function applyOptimisticAssetUpdate(
  state: VillageSyncState,
  assetId: number,
  patch: Partial<InfrastructureAsset>,
): VillageSyncState {
  if (!state.snapshot) return state;
  const idx = state.snapshot.infrastructure.findIndex((a) => a.id === assetId);
  if (idx === -1) return state;
  const nextInfra = [...state.snapshot.infrastructure];
  nextInfra[idx] = { ...nextInfra[idx], ...patch };
  return {
    ...state,
    snapshot: {
      ...state.snapshot,
      infrastructure: nextInfra,
    },
  };
}

/** Rolls back optimistic state cleanly if an API mutation fails */
export function rollbackOptimisticState(
  previousState: VillageSyncState,
  errorMessage: string,
): VillageSyncState {
  return {
    ...previousState,
    lastError: errorMessage,
  };
}
