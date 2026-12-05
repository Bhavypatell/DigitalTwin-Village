import type { Request, Response } from 'express';
import type { RealtimeEventEnvelope, RealtimeEventType } from '../src/lib/types';

interface SSEClient {
  id: number;
  res: Response;
  connectedAt: number;
}

const MAX_REPLAY_BUFFER = 120;
const HEARTBEAT_MS = 20_000;

class RealtimeEventBroker {
  private clients = new Map<number, SSEClient>();
  private nextClientId = 1;
  private nextEventId = 1;
  private replayBuffer: RealtimeEventEnvelope[] = [];
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.startHeartbeat();
  }

  private startHeartbeat() {
    if (this.heartbeatTimer) return;
    this.heartbeatTimer = setInterval(() => {
      const ping = `: heartbeat ${new Date().toISOString()}\n\n`;
      for (const [clientId, client] of this.clients.entries()) {
        try {
          if (client.res.writableEnded) {
            this.clients.delete(clientId);
            continue;
          }
          client.res.write(ping);
        } catch {
          this.clients.delete(clientId);
        }
      }
    }, HEARTBEAT_MS);
    if (typeof this.heartbeatTimer.unref === 'function') {
      this.heartbeatTimer.unref();
    }
  }

  public getLastEventId(): number {
    return this.nextEventId - 1;
  }

  public getClientCount(): number {
    return this.clients.size;
  }

  private formatSSE(event: RealtimeEventEnvelope): string {
    return `id: ${event.eventId}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
  }

  public handleConnection(req: Request, res: Response, currentVersion: number): void {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') {
      res.flushHeaders();
    }

    const clientId = this.nextClientId++;
    this.clients.set(clientId, { id: clientId, res, connectedAt: Date.now() });

    // Advise browser EventSource retry delay (2 seconds)
    res.write('retry: 2000\n\n');

    // Replay missed events if client reconnected with Last-Event-ID
    const lastIdRaw = req.header('last-event-id') ?? (typeof req.query.lastEventId === 'string' ? req.query.lastEventId : undefined);
    const lastId = lastIdRaw ? Number(lastIdRaw) : NaN;
    if (Number.isFinite(lastId) && lastId > 0) {
      const missed = this.replayBuffer.filter((ev) => ev.eventId > lastId);
      for (const ev of missed) {
        try {
          res.write(this.formatSSE(ev));
        } catch {
          this.clients.delete(clientId);
          return;
        }
      }
    }

    // Send immediate sync.connected handshake with authoritative version
    const handshake: RealtimeEventEnvelope<{ connectedClients: number; lastEventId: number }> = {
      eventId: this.nextEventId++,
      type: 'sync.connected',
      version: currentVersion,
      timestamp: new Date().toISOString(),
      payload: {
        connectedClients: this.clients.size,
        lastEventId: this.getLastEventId(),
      },
    };
    try {
      res.write(this.formatSSE(handshake));
    } catch {
      this.clients.delete(clientId);
      return;
    }

    req.on('close', () => {
      this.clients.delete(clientId);
    });
  }

  public broadcast<TPayload extends Record<string, unknown>>(
    type: RealtimeEventType,
    version: number,
    payload: TPayload,
  ): RealtimeEventEnvelope<TPayload> {
    const event: RealtimeEventEnvelope<TPayload> = {
      eventId: this.nextEventId++,
      type,
      version,
      timestamp: new Date().toISOString(),
      payload,
    };

    this.replayBuffer.push(event);
    if (this.replayBuffer.length > MAX_REPLAY_BUFFER) {
      this.replayBuffer.splice(0, this.replayBuffer.length - MAX_REPLAY_BUFFER);
    }

    const wire = this.formatSSE(event);
    for (const [clientId, client] of this.clients.entries()) {
      try {
        if (client.res.writableEnded) {
          this.clients.delete(clientId);
          continue;
        }
        client.res.write(wire);
      } catch {
        this.clients.delete(clientId);
      }
    }

    return event;
  }
}

export const realtimeBroker = new RealtimeEventBroker();
