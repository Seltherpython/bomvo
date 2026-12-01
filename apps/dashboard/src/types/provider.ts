import type {
  ActivityEvent,
  Project,
  Session,
  Task,
  FileChange,
  ToolActivity,
} from './domain';

export type ProviderMode = 'demo' | 'live';

export type ConnectionPhase =
  | 'idle'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error'
  | 'disconnected';

export interface SequenceGap {
  /** First sequence number that was not received. */
  from: number;
  /** First sequence number received after the gap. */
  to: number;
  /** Whether the gap could be filled through replay. */
  replayed: boolean;
}

export interface ConnectionState {
  phase: ConnectionPhase;
  mode: ProviderMode;
  /** Epoch ms of the last event received from the provider, if any. */
  lastEventAt: number | null;
  lastSeq: number | null;
  /** Human readable explanation of the current phase. */
  message: string;
  /** Error text when phase is `error`. */
  error?: string;
  reconnectAttempt: number;
  /** ms until the next reconnect attempt while reconnecting. */
  reconnectsInMs?: number;
  gap?: SequenceGap | null;
}

/** Full world state, as returned by `BomvoProvider.connect()` and snapshots. */
export interface Snapshot {
  mode: ProviderMode;
  generatedAt: number;
  lastSeq: number | null;
  projects: Project[];
  sessions: Session[];
  tasks: Task[];
  fileChanges: FileChange[];
  toolActivity: ToolActivity[];
  /** Oldest first. */
  events: ActivityEvent[];
}

/** Entities created or updated by a provider after the initial snapshot. */
export interface EntityUpsert {
  projects?: Project[];
  sessions?: Session[];
  tasks?: Task[];
  fileChanges?: FileChange[];
  toolActivity?: ToolActivity[];
}

export type ProviderUpdate =
  | { type: 'snapshot'; snapshot: Snapshot }
  | { type: 'entities'; entities: EntityUpsert }
  | { type: 'events'; events: ActivityEvent[] }
  | { type: 'connection'; state: ConnectionState };

export type ProviderListener = (update: ProviderUpdate) => void;

/**
 * The only data surface the UI talks to. Components never fetch; they read
 * the data store, which is fed by whichever provider is active.
 */
export interface BomvoProvider {
  readonly mode: ProviderMode;
  /** Fetch the initial state and start listening for live updates. */
  connect(): Promise<Snapshot>;
  subscribe(listener: ProviderListener): () => void;
  getConnectionState(): ConnectionState;
  /** Ask the backend for events after `fromSeq` (only where supported). */
  replay?(fromSeq: number): Promise<ActivityEvent[]>;
  /** Close sockets/timers. The provider may be reconnected afterwards. */
  disconnect(): void;
}
