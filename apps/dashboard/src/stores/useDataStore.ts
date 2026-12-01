import { create } from 'zustand';
import type {
  ActivityEvent,
  FileChange,
  Project,
  Session,
  Task,
  ToolActivity,
} from '@/types/domain';
import type { ConnectionState, EntityUpsert, ProviderMode, ProviderUpdate, Snapshot } from '@/types/provider';

const MAX_EVENTS = 600;

export type DataStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface DataState {
  status: DataStatus;
  error: string | null;
  mode: ProviderMode;
  connection: ConnectionState;
  projects: Record<string, Project>;
  sessions: Record<string, Session>;
  tasks: Record<string, Task>;
  fileChanges: Record<string, FileChange>;
  toolActivity: Record<string, ToolActivity>;
  /** Newest first. */
  events: ActivityEvent[];
  lastSeq: number | null;
}

export const initialConnectionState = (mode: ProviderMode): ConnectionState => ({
  phase: 'idle',
  mode,
  lastEventAt: null,
  lastSeq: null,
  message: mode === 'demo' ? 'Demo mode — simulated data' : 'Live mode — not connected',
  reconnectAttempt: 0,
  gap: null,
});

const emptyData = (mode: ProviderMode): DataState => ({
  status: 'idle',
  error: null,
  mode,
  connection: initialConnectionState(mode),
  projects: {},
  sessions: {},
  tasks: {},
  fileChanges: {},
  toolActivity: {},
  events: [],
  lastSeq: null,
});

function toRecord<T extends { id: string }>(items: readonly T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of items) out[item.id] = item;
  return out;
}

interface DataActions {
  beginConnection: (mode: ProviderMode) => void;
  setConnection: (state: ConnectionState) => void;
  setReady: () => void;
  setError: (message: string) => void;
  applySnapshot: (snapshot: Snapshot) => void;
  applyUpdate: (update: ProviderUpdate) => void;
  upsertEntities: (entities: EntityUpsert) => void;
  /** Applies one event; returns false when it was a duplicate. */
  applyEvent: (event: ActivityEvent) => boolean;
  reset: (mode: ProviderMode) => void;
}

export type DataStore = DataState & DataActions;

export const useDataStore = create<DataStore>()((set, get) => ({
  ...emptyData('demo'),

  beginConnection: (mode) =>
    set({
      mode,
      status: 'loading',
      error: null,
      connection: { ...initialConnectionState(mode), phase: 'connecting', message: 'Connecting…' },
    }),

  setConnection: (state) => set({ connection: state, mode: state.mode }),

  setReady: () => set({ status: 'ready', error: null }),

  setError: (message) =>
    set((s) => ({
      status: s.projects && Object.keys(s.sessions).length ? s.status : 'error',
      error: message,
    })),

  applySnapshot: (snapshot) => {
    const events = [...snapshot.events].sort((a, b) => b.seq - a.seq).slice(0, MAX_EVENTS);
    set({
      status: 'ready',
      error: null,
      mode: snapshot.mode,
      projects: toRecord(snapshot.projects),
      sessions: toRecord(snapshot.sessions),
      tasks: toRecord(snapshot.tasks),
      fileChanges: toRecord(snapshot.fileChanges),
      toolActivity: toRecord(snapshot.toolActivity),
      events,
      lastSeq: snapshot.lastSeq ?? (events[0]?.seq ?? null),
      connection: {
        ...get().connection,
        mode: snapshot.mode,
        lastSeq: snapshot.lastSeq ?? (events[0]?.seq ?? null),
        lastEventAt: events[0]?.at ?? get().connection.lastEventAt,
      },
    });
  },

  applyUpdate: (update) => {
    switch (update.type) {
      case 'snapshot':
        get().applySnapshot(update.snapshot);
        break;
      case 'entities':
        get().upsertEntities(update.entities);
        break;
      case 'events':
        for (const ev of update.events) get().applyEvent(ev);
        break;
      case 'connection':
        get().setConnection(update.state);
        break;
    }
  },

  upsertEntities: (entities) =>
    set((s) => {
      const next: Partial<DataState> = {};
      if (entities.projects?.length) {
        next.projects = { ...s.projects };
        for (const p of entities.projects) next.projects[p.id] = p;
      }
      if (entities.sessions?.length) {
        next.sessions = { ...s.sessions };
        for (const x of entities.sessions) next.sessions[x.id] = x;
      }
      if (entities.tasks?.length) {
        next.tasks = { ...s.tasks };
        for (const x of entities.tasks) next.tasks[x.id] = x;
      }
      if (entities.fileChanges?.length) {
        next.fileChanges = { ...s.fileChanges };
        for (const x of entities.fileChanges) next.fileChanges[x.id] = x;
      }
      if (entities.toolActivity?.length) {
        next.toolActivity = { ...s.toolActivity };
        for (const x of entities.toolActivity) next.toolActivity[x.id] = x;
      }
      return next;
    }),

  applyEvent: (ev) => {
    const s = get();
    if (s.lastSeq !== null && ev.seq <= s.lastSeq) return false;

    const events = [ev, ...s.events].slice(0, MAX_EVENTS);
    const tasks = { ...s.tasks };
    const sessions = { ...s.sessions };
    const fileChanges = { ...s.fileChanges };

    const task = ev.taskId ? tasks[ev.taskId] : undefined;
    if (task) {
      const next: Task = { ...task };
      switch (ev.type) {
        case 'task_started':
          next.status = 'working';
          if (next.startedAt === undefined) next.startedAt = ev.at;
          break;
        case 'task_planned':
          if (next.status === 'planned') next.status = 'planned';
          break;
        case 'task_completed':
          next.status = 'completed';
          next.completedAt = ev.at;
          next.progress = 1;
          if (typeof ev.meta?.summary === 'string') next.summary = ev.meta.summary;
          break;
        case 'task_failed':
          next.status = 'failed';
          next.completedAt = ev.at;
          if (typeof ev.meta?.summary === 'string') next.summary = ev.meta.summary;
          break;
        case 'progress':
          // A late progress event must not alter a task that already finished.
          if (typeof ev.meta?.progress === 'number' && task.status !== 'completed' && task.status !== 'failed') next.progress = ev.meta.progress;
          break;
        case 'error':
          next.errors = [...next.errors, { id: `err-${ev.seq}`, at: ev.at, message: ev.message, detail: typeof ev.meta?.detail === 'string' ? ev.meta.detail : undefined }];
          break;
        default:
          break;
      }
      if (next !== task) tasks[task.id] = next;
    }

    if (ev.sessionId) {
      const session = sessions[ev.sessionId];
      if (session) {
        const next: Session = { ...session, lastEventAt: ev.at };
        if (ev.type === 'session_ended') {
          next.status = 'completed';
          next.endedAt = ev.at;
        } else if (ev.type === 'session_disconnected') {
          next.status = 'disconnected';
        } else if (ev.type === 'session_started' || ev.type === 'session_reconnected') {
          next.status = 'active';
        }
        sessions[session.id] = next;
      }
    }

    if ((ev.type === 'file_created' || ev.type === 'file_modified' || ev.type === 'file_deleted') &&
        ev.sessionId &&
        typeof ev.meta?.path === 'string') {
      const id = `fch-${ev.seq}`;
      if (!fileChanges[id]) {
        fileChanges[id] = {
          id,
          sessionId: ev.sessionId,
          projectId: ev.projectId ?? (task ? task.projectId : ''),
          taskId: ev.taskId,
          path: ev.meta.path,
          kind: ev.type === 'file_created' ? 'created' : ev.type === 'file_modified' ? 'modified' : 'deleted',
          at: ev.at,
          insertions: typeof ev.meta.insertions === 'number' ? ev.meta.insertions : undefined,
          deletions: typeof ev.meta.deletions === 'number' ? ev.meta.deletions : undefined,
        };
      }
    }

    set({
      events,
      tasks,
      sessions,
      fileChanges,
      lastSeq: ev.seq,
      connection: { ...s.connection, lastEventAt: ev.at, lastSeq: ev.seq },
    });
    return true;
  },

  reset: (mode) => set(emptyData(mode)),
}));

/** Stable action object for use outside React selectors. */
export const dataActions = {
  beginConnection: (mode: ProviderMode) => useDataStore.getState().beginConnection(mode),
  setConnection: (state: ConnectionState) => useDataStore.getState().setConnection(state),
  setReady: () => useDataStore.getState().setReady(),
  setError: (message: string) => useDataStore.getState().setError(message),
  applySnapshot: (snapshot: Snapshot) => useDataStore.getState().applySnapshot(snapshot),
  applyUpdate: (update: ProviderUpdate) => useDataStore.getState().applyUpdate(update),
  applyEvent: (event: ActivityEvent) => useDataStore.getState().applyEvent(event),
  reset: (mode: ProviderMode) => useDataStore.getState().reset(mode),
};
