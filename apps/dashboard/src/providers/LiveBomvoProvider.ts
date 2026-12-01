import type { ActivityEvent } from '@/types/domain';
import type {
  BomvoProvider,
  ConnectionState,
  ProviderListener,
  SequenceGap,
  Snapshot,
} from '@/types/provider';
import {
  ContractError,
  parseReplay,
  parseSocketMessage,
  parseSnapshot,
} from './live/contracts';

export interface LiveProviderConfig {
  /** Full HTTP URL returning the snapshot documented in `live/contracts.ts`. */
  snapshotUrl: string;
  /** Full WebSocket URL of the live event stream. */
  eventsUrl: string;
  /** Optional URL template for replay; `{fromSeq}` is replaced with a number. */
  replayUrl?: string;
  /** Optional bearer token sent with snapshot and replay requests. */
  authToken?: string;
  /** Reconnect when no message arrived for this long (default 45 s). */
  idleTimeoutMs?: number;
  /** Upper bound for the exponential back-off (default 30 s). */
  maxReconnectDelayMs?: number;
  /** Base delay for the exponential back-off (default 1 s). */
  baseReconnectDelayMs?: number;
}

const HEARTBEAT_TYPES = new Set(['ping', 'pong', 'heartbeat']);

/** `{}`, `{"type":"ping"}` and friends: not events, not errors. */
function isHeartbeat(raw: unknown): boolean {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return false;
  const r = raw as Record<string, unknown>;
  if (r.events !== undefined || r.entities !== undefined) return false;
  if (typeof r.seq === 'number') return false;
  return r.type === undefined || (typeof r.type === 'string' && HEARTBEAT_TYPES.has(r.type.toLowerCase()));
}

const DEFAULT_IDLE_TIMEOUT = 45_000;
const DEFAULT_MAX_DELAY = 30_000;
const DEFAULT_BASE_DELAY = 1_000;

/**
 * Live provider: HTTP for the initial snapshot, WebSocket for events,
 * exponential back-off reconnection, sequence tracking, de-duplication and
 * replay of missed events where the backend supports it.
 *
 * It never falls back to demo data. Every failure surfaces as a
 * `connection.phase === 'error'` with a readable message.
 */
export class LiveBomvoProvider implements BomvoProvider {
  readonly mode = 'live' as const;

  private readonly config: LiveProviderConfig;
  private readonly listeners = new Set<ProviderListener>();
  private state: ConnectionState;
  private socket: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private watchdog: ReturnType<typeof setInterval> | null = null;
  private lastMessageAt = 0;
  private lastSeq: number | null = null;
  private attempt = 0;
  private manualClose = false;
  private snapshotPromise: Promise<Snapshot> | null = null;

  constructor(config: LiveProviderConfig) {
    this.config = config;
    this.state = {
      phase: 'idle',
      mode: 'live',
      lastEventAt: null,
      lastSeq: null,
      message: 'Live mode — not connected',
      reconnectAttempt: 0,
      gap: null,
    };
  }

  async connect(): Promise<Snapshot> {
    if (this.snapshotPromise) return this.snapshotPromise;
    this.snapshotPromise = this.doConnect().finally(() => {
      this.snapshotPromise = null;
    });
    return this.snapshotPromise;
  }

  private async doConnect(): Promise<Snapshot> {
    this.manualClose = false;
    this.attempt = 0;

    if (!this.config.snapshotUrl || !this.config.eventsUrl) {
      const message =
        'Live backend not configured: set the snapshot URL and the events WebSocket URL in Settings → Backend.';
      this.setState({ ...this.state, phase: 'error', error: message, message });
      throw new Error(message);
    }

    this.setState({ ...this.state, phase: 'connecting', error: undefined, message: 'Fetching snapshot…' });

    let snapshot: Snapshot;
    try {
      snapshot = await this.fetchSnapshot();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.setState({
        ...this.state,
        phase: 'error',
        error: message,
        message: 'Live backend unavailable',
      });
      throw err;
    }

    const maxSeq = snapshot.events.reduce((m, e) => Math.max(m, e.seq), snapshot.lastSeq ?? 0);
    this.lastSeq = maxSeq;
    this.setState({
      ...this.state,
      phase: 'connecting',
      lastSeq: maxSeq,
      lastEventAt: snapshot.events[0]?.at ?? this.state.lastEventAt,
      message: 'Snapshot loaded — opening event stream…',
    });

    this.openSocket();
    return snapshot;
  }

  private async fetchSnapshot(): Promise<Snapshot> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (this.config.authToken) headers.Authorization = `Bearer ${this.config.authToken}`;
    let res: Response;
    try {
      res = await fetch(this.config.snapshotUrl, { headers, cache: 'no-store' });
    } catch (err) {
      throw new Error(
        `Snapshot request to ${this.config.snapshotUrl} failed: ${err instanceof Error ? err.message : 'network error'}`,
      );
    }
    if (!res.ok) throw new Error(`Snapshot request failed (HTTP ${res.status} ${res.statusText || ''})`.trim());
    let raw: unknown;
    try {
      raw = await res.json();
    } catch {
      throw new Error('Snapshot response was not valid JSON');
    }
    try {
      return parseSnapshot(raw);
    } catch (err) {
      if (err instanceof ContractError) throw new Error(`Snapshot does not match the expected contract — ${err.message}`);
      throw err;
    }
  }

  subscribe(listener: ProviderListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getConnectionState(): ConnectionState {
    return this.state;
  }

  async replay(fromSeq: number): Promise<ActivityEvent[]> {
    const url = this.replayUrlFor(fromSeq);
    if (!url) return [];
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (this.config.authToken) headers.Authorization = `Bearer ${this.config.authToken}`;
    const res = await fetch(url, { headers, cache: 'no-store' });
    if (!res.ok) throw new Error(`Replay request failed (HTTP ${res.status})`);
    return parseReplay(await res.json());
  }

  disconnect(): void {
    this.manualClose = true;
    this.clearTimers();
    if (this.socket) {
      const s = this.socket;
      this.socket = null;
      try {
        s.close();
      } catch {
        /* already closed */
      }
    }
    this.setState({ ...this.state, phase: 'disconnected', message: 'Disconnected', reconnectAttempt: 0 });
  }

  // ------------------------------------------------------------------ socket

  private replayUrlFor(fromSeq: number): string | null {
    const tpl = this.config.replayUrl?.trim();
    if (!tpl) return null;
    return tpl.replace('{fromSeq}', String(fromSeq));
  }

  private openSocket(): void {
    if (this.socket) return;
    let socket: WebSocket;
    try {
      socket = new WebSocket(this.config.eventsUrl);
    } catch (err) {
      this.handleError(new Error(`Could not open event stream: ${err instanceof Error ? err.message : 'invalid URL'}`));
      return;
    }
    this.socket = socket;
    socket.onopen = () => {
      if (this.socket !== socket) return;
      this.lastMessageAt = Date.now();
      this.attempt = 0;
      void this.afterOpen();
    };
    socket.onmessage = (message) => {
      if (this.socket !== socket) return;
      this.lastMessageAt = Date.now();
      this.handleMessage(message.data);
    };
    socket.onerror = () => {
      if (this.socket !== socket) return;
      this.handleError(new Error('Event stream error'));
    };
    socket.onclose = (event) => {
      if (this.socket !== socket) return;
      this.socket = null;
      if (this.manualClose) return;
      this.scheduleReconnect(
        event.code === 1000 ? 'Event stream closed by the backend' : `Event stream closed (code ${event.code})`,
      );
    };
    this.startWatchdog();
  }

  private async afterOpen(): Promise<void> {
    // Fill anything missed while we were away, if the backend supports replay.
    if (this.lastSeq !== null && this.replayUrlFor(this.lastSeq)) {
      try {
        const missed = await this.replay(this.lastSeq);
        for (const ev of missed) this.acceptEvent(ev, { allowGap: true });
        if (missed.length) {
          this.setState({ ...this.state, gap: null });
        }
      } catch (err) {
        this.setState({
          ...this.state,
          error: err instanceof Error ? err.message : 'Replay failed',
          message: 'Connected — replay of missed events failed',
        });
      }
    }
    this.setState({
      ...this.state,
      phase: 'connected',
      error: undefined,
      reconnectAttempt: 0,
      reconnectsInMs: undefined,
      message: 'Live — streaming events',
    });
  }

  private handleMessage(data: unknown): void {
    if (typeof data !== 'string') return;
    let raw: unknown;
    try {
      raw = JSON.parse(data);
    } catch {
      this.noteMalformed(new Error('Message was not valid JSON'));
      return;
    }
    let parsed: ReturnType<typeof parseSocketMessage>;
    try {
      parsed = parseSocketMessage(raw);
    } catch (err) {
      // Heartbeat frames (`{}`, `{"type":"ping"}`, …) keep the stream alive and are ignored quietly.
      if (isHeartbeat(raw)) return;
      this.noteMalformed(err instanceof Error ? err : new Error('Malformed message'));
      return;
    }

    if (parsed.kind === 'entities') {
      this.emit({ type: 'entities', entities: parsed.entities });
      return;
    }

    for (const ev of parsed.events) {
      if (this.lastSeq !== null && ev.seq <= this.lastSeq) continue; // duplicate
      const gap = this.lastSeq !== null && ev.seq > this.lastSeq + 1;
      if (gap && this.replayUrlFor(this.lastSeq ?? 0)) {
        void this.fillGap(ev);
        return;
      }
      if (gap) {
        const gapInfo: SequenceGap = { from: (this.lastSeq ?? 0) + 1, to: ev.seq, replayed: false };
        this.setState({ ...this.state, gap: gapInfo });
      }
      this.acceptEvent(ev, {});
    }
  }

  private noteMalformed(err: Error): void {
    this.setState({
      ...this.state,
      error: err.message,
      message: 'Connected — ignored a malformed message',
    });
  }

  private async fillGap(trigger: ActivityEvent): Promise<void> {
    const from = this.lastSeq ?? 0;
    try {
      const missed = await this.replay(from);
      const relevant = missed.filter((e) => e.seq > from && e.seq < trigger.seq);
      for (const ev of relevant) this.acceptEvent(ev, { allowGap: true });
      this.setState({
        ...this.state,
        gap: relevant.length ? { from: from + 1, to: trigger.seq, replayed: true } : null,
      });
      this.acceptEvent(trigger, { allowGap: true });
    } catch (err) {
      this.setState({
        ...this.state,
        gap: { from: from + 1, to: trigger.seq, replayed: false },
        error: err instanceof Error ? err.message : 'Replay failed',
        message: 'Connected — could not replay missed events',
      });
      this.acceptEvent(trigger, { allowGap: true });
    }
  }

  private acceptEvent(ev: ActivityEvent, opts: { allowGap?: boolean }): boolean {
    if (this.lastSeq !== null && ev.seq <= this.lastSeq) return false;
    if (!opts.allowGap && this.lastSeq !== null && ev.seq > this.lastSeq + 1) {
      // Without replay support we still take the event but flag the gap.
      this.setState({
        ...this.state,
        gap: { from: this.lastSeq + 1, to: ev.seq, replayed: false },
      });
    }
    this.lastSeq = ev.seq;
    this.emit({ type: 'events', events: [ev] });
    this.setState({
      ...this.state,
      lastSeq: ev.seq,
      lastEventAt: ev.at,
      phase: this.state.phase === 'reconnecting' ? 'connected' : this.state.phase,
    });
    return true;
  }

  private handleError(err: Error): void {
    if (this.manualClose) return;
    if (this.socket) {
      const s = this.socket;
      this.socket = null;
      try {
        s.close();
      } catch {
        /* ignore */
      }
    }
    this.scheduleReconnect(err.message);
  }

  private scheduleReconnect(reason: string): void {
    if (this.manualClose) return;
    this.attempt += 1;
    const base = this.config.baseReconnectDelayMs ?? DEFAULT_BASE_DELAY;
    const max = this.config.maxReconnectDelayMs ?? DEFAULT_MAX_DELAY;
    const delay = Math.min(max, base * 2 ** (this.attempt - 1)) * (0.75 + Math.random() * 0.5);
    const rounded = Math.round(delay);
    this.setState({
      ...this.state,
      phase: 'reconnecting',
      reconnectAttempt: this.attempt,
      reconnectsInMs: rounded,
      error: this.attempt > 1 ? this.state.error : reason,
      message: `${reason} — reconnecting in ${(rounded / 1000).toFixed(1)}s (attempt ${this.attempt})`,
    });
    this.clearReconnectTimer();
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.manualClose) return;
      this.setState({ ...this.state, message: `Reconnecting (attempt ${this.attempt})…`, reconnectsInMs: undefined });
      this.openSocket();
    }, rounded);
  }

  private startWatchdog(): void {
    this.stopWatchdog();
    const idle = this.config.idleTimeoutMs ?? DEFAULT_IDLE_TIMEOUT;
    this.watchdog = setInterval(() => {
      if (!this.socket || this.manualClose) return;
      if (Date.now() - this.lastMessageAt > idle) {
        this.handleError(new Error(`No events for ${Math.round(idle / 1000)}s`));
      }
    }, 5_000);
  }

  private stopWatchdog(): void {
    if (this.watchdog !== null) {
      clearInterval(this.watchdog);
      this.watchdog = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearReconnectTimer();
    this.stopWatchdog();
  }

  private setState(state: ConnectionState): void {
    this.state = state;
    this.emit({ type: 'connection', state });
  }

  private emit(update: Parameters<ProviderListener>[0]): void {
    for (const listener of this.listeners) listener(update);
  }
}
