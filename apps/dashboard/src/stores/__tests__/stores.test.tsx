import { beforeEach, describe, expect, it } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { dataActions, useDataStore } from '../useDataStore';
import { useEventsForTask, useFileChangesForTask, useAgentConnection, useSessionList } from '../selectors';
import { useConnection } from '../useConnection';
import { focusActions, useFocusStore } from '../useFocusStore';
import { settingsActions, useSettingsStore, SETTINGS_STORAGE_KEY } from '../useSettingsStore';
import type { ActivityEvent, Session, Task } from '@/types/domain';
import type { Snapshot } from '@/types/provider';

const NOW = 1_760_000_000_000;

const session = (id: string, status: Session['status'], startedAt = NOW - 10_000, lastEventAt?: number): Session => ({
  id,
  projectId: 'prj-1',
  name: `Session ${id}`,
  agentName: 'Agent',
  status,
  startedAt,
  lastEventAt,
});

const task = (id: string, sessionId: string, status: Task['status'] = 'working'): Task => ({
  id,
  sessionId,
  projectId: 'prj-1',
  title: `Task ${id}`,
  status,
  size: 'small',
  errors: [],
  ...(status === 'planned' ? {} : { startedAt: NOW - 5_000 }),
});

const event = (seq: number, extra: Partial<ActivityEvent> = {}): ActivityEvent => ({
  id: `evt-${seq}`,
  seq,
  at: NOW + seq,
  type: 'progress',
  message: `event ${seq}`,
  sessionId: 'ses-1',
  taskId: 'tsk-1',
  ...extra,
});

const snapshot = (events: ActivityEvent[] = []): Snapshot => ({
  mode: 'demo',
  generatedAt: NOW,
  lastSeq: events.at(-1)?.seq ?? null,
  projects: [{ id: 'prj-1', name: 'Project', color: '#ffb454' }],
  sessions: [session('ses-1', 'active'), session('ses-2', 'disconnected', NOW - 50_000, NOW - 40_000), session('ses-3', 'completed', NOW - 90_000)],
  tasks: [task('tsk-1', 'ses-1', 'working'), task('tsk-2', 'ses-1', 'planned'), task('tsk-3', 'ses-2', 'failed')],
  fileChanges: [
    { id: 'fc-1', sessionId: 'ses-1', projectId: 'prj-1', taskId: 'tsk-1', path: 'src/a.ts', kind: 'created', at: NOW - 4_000, insertions: 10 },
  ],
  toolActivity: [{ id: 'ta-1', sessionId: 'ses-1', projectId: 'prj-1', taskId: 'tsk-1', at: NOW - 3_000, kind: 'test', label: 'npm test', exitCode: 0 }],
  events,
});

beforeEach(() => {
  useDataStore.getState().reset('demo');
  localStorage.removeItem(SETTINGS_STORAGE_KEY);
  useSettingsStore.getState().resetSettings();
  settingsActions.setBackend({ mode: 'demo', snapshotUrl: '', eventsUrl: '', replayUrl: '', authToken: '' });
});

describe('useDataStore reducers', () => {
  it('applies a snapshot newest-first and marks the store ready', () => {
    dataActions.applySnapshot(snapshot([event(1), event(2), event(3)]));
    const s = useDataStore.getState();
    expect(s.status).toBe('ready');
    expect(s.mode).toBe('demo');
    expect(s.events.map((e) => e.seq)).toEqual([3, 2, 1]);
    expect(s.lastSeq).toBe(3);
    expect(Object.keys(s.sessions)).toHaveLength(3);
    expect(s.connection.lastEventAt).toBe(NOW + 3);
  });

  it('deduplicates events by sequence and derives entity state from them', () => {
    dataActions.applySnapshot(snapshot([event(1)]));
    expect(dataActions.applyEvent(event(1))).toBe(false); // duplicate
    expect(dataActions.applyEvent(event(0))).toBe(false); // older

    expect(dataActions.applyEvent(event(2, { type: 'file_created', meta: { path: 'src/new.ts', insertions: 5 } }))).toBe(true);
    let s = useDataStore.getState();
    expect(s.events[0]!.seq).toBe(2);
    expect(s.lastSeq).toBe(2);
    expect(Object.values(s.fileChanges).some((f) => f.path === 'src/new.ts' && f.kind === 'created' && f.taskId === 'tsk-1')).toBe(true);
    expect(s.sessions['ses-1']!.lastEventAt).toBe(NOW + 2);

    act(() => {
      dataActions.applyEvent(event(3, { type: 'error', message: 'Type error in b.ts' }));
      dataActions.applyEvent(event(4, { type: 'task_failed', message: 'Failed', meta: { summary: 'Could not fix types' } }));
      dataActions.applyEvent(event(5, { type: 'progress', meta: { progress: 0.4 } }));
      dataActions.applyEvent(event(6, { type: 'session_disconnected' }));
    });
    s = useDataStore.getState();
    const t = s.tasks['tsk-1']!;
    expect(t.status).toBe('failed');
    expect(t.completedAt).toBe(NOW + 4);
    expect(t.summary).toBe('Could not fix types');
    expect(t.errors).toHaveLength(1);
    // A progress event after failure never resurrects the task.
    expect(t.progress).not.toBe(0.4);
    expect(s.sessions['ses-1']!.status).toBe('disconnected');

    act(() => {
      dataActions.applyEvent(event(7, { type: 'task_started', taskId: 'tsk-2' }));
      dataActions.applyEvent(event(8, { type: 'session_ended' }));
      dataActions.applyEvent(event(9, { type: 'progress', taskId: 'tsk-2', meta: { progress: 0.5 } }));
    });
    s = useDataStore.getState();
    expect(s.tasks['tsk-2']!.status).toBe('working');
    expect(s.tasks['tsk-2']!.startedAt).toBe(NOW + 7);
    expect(s.tasks['tsk-2']!.progress).toBe(0.5);
    expect(s.sessions['ses-1']!.status).toBe('completed');
    expect(s.sessions['ses-1']!.endedAt).toBe(NOW + 8);
    expect(s.events).toHaveLength(9);
  });

  it('ignores events referencing unknown entities without crashing', () => {
    dataActions.applySnapshot(snapshot());
    expect(dataActions.applyEvent(event(1, { sessionId: 'nope', taskId: 'nope' }))).toBe(true);
    expect(dataActions.applyEvent(event(2, { sessionId: undefined, taskId: undefined }))).toBe(true);
    const s = useDataStore.getState();
    expect(s.events).toHaveLength(2);
    expect(Object.keys(s.fileChanges)).toHaveLength(1);
  });

  it('upserts entities and routes provider updates', () => {
    dataActions.applySnapshot(snapshot());
    dataActions.applyUpdate({ type: 'entities', entities: { sessions: [session('ses-1', 'completed')], tasks: [task('tsk-9', 'ses-3', 'completed')] } });
    dataActions.applyUpdate({ type: 'connection', state: { ...useDataStore.getState().connection, phase: 'reconnecting', reconnectAttempt: 2 } });
    const s = useDataStore.getState();
    expect(s.sessions['ses-1']!.status).toBe('completed');
    expect(s.tasks['tsk-9']).toBeDefined();
    expect(s.connection.phase).toBe('reconnecting');
    expect(s.connection.reconnectAttempt).toBe(2);
  });

  it('keeps showing data when a later error arrives, but reports it', () => {
    dataActions.beginConnection('live');
    expect(useDataStore.getState().status).toBe('loading');
    dataActions.applySnapshot(snapshot());
    dataActions.setError('stream dropped');
    expect(useDataStore.getState().status).toBe('ready');
    expect(useDataStore.getState().error).toBe('stream dropped');
    useDataStore.getState().reset('demo');
    dataActions.setError('boom');
    expect(useDataStore.getState().status).toBe('error');
  });

  it('caps the event log', () => {
    dataActions.applySnapshot(snapshot(Array.from({ length: 700 }, (_, i) => event(i + 1))));
    expect(useDataStore.getState().events.length).toBeLessThanOrEqual(600);
    expect(useDataStore.getState().events[0]!.seq).toBe(700);
  });
});

describe('selectors', () => {
  it('returns chronological events and files for a task', () => {
    dataActions.applySnapshot(snapshot([event(1), event(2, { type: 'file_modified' }), event(3, { taskId: 'tsk-2' })]));
    const { result: ev } = renderHook(() => useEventsForTask('tsk-1'));
    expect(ev.current.map((e) => e.seq)).toEqual([1, 2]);
    const { result: files } = renderHook(() => useFileChangesForTask('tsk-1'));
    expect(files.current.map((f) => f.path)).toEqual(['src/a.ts']);
    const { result: list } = renderHook(() => useSessionList());
    expect(list.current[0]!.id).toBe('ses-1'); // most recently active first
  });

  it('summarises agent connectivity from reported session statuses only', () => {
    dataActions.applySnapshot(snapshot());
    const { result } = renderHook(() => useAgentConnection());
    expect(result.current).toEqual({ label: '1 active agent', tone: 'warn' });

    act(() => dataActions.applyUpdate({ type: 'entities', entities: { sessions: [{ ...session('ses-1', 'disconnected'), projectId: 'prj-1' }] } }));
    expect(useAgentConnectionResult()).toEqual({ label: '2 disconnected', tone: 'off' });

    useDataStore.getState().reset('demo');
    expect(useAgentConnectionResult()).toEqual({ label: 'No sessions', tone: 'unknown' });
  });

  it('maps connection phases to tones and labels', () => {
    dataActions.applySnapshot(snapshot());
    expect(useConnectionResult()).toMatchObject({ mode: 'demo', phase: 'idle', tone: 'unknown', label: 'Demo data ready', loading: false });

    act(() => dataActions.setConnection({ ...useDataStore.getState().connection, phase: 'connected' }));
    expect(useConnectionResult()).toMatchObject({ tone: 'ok', label: 'Simulated events' });

    act(() => dataActions.setConnection({ ...useDataStore.getState().connection, mode: 'live', phase: 'reconnecting', reconnectAttempt: 3 }));
    expect(useConnectionResult()).toMatchObject({ mode: 'live', tone: 'warn', label: 'Reconnecting (attempt 3)' });

    act(() => dataActions.setConnection({ ...useDataStore.getState().connection, phase: 'error', error: 'nope' }));
    expect(useConnectionResult()).toMatchObject({ tone: 'off', label: 'Unavailable', error: 'nope' });

    act(() => dataActions.setConnection({ ...useDataStore.getState().connection, mode: 'demo', phase: 'connected' }));
    expect(useConnectionResult().label).not.toMatch(/streaming/i);
  });
});

function useConnectionResult() {
  const { result } = renderHook(() => useConnection());
  return result.current;
}

function useAgentConnectionResult() {
  const { result } = renderHook(() => useAgentConnection());
  return result.current;
}

describe('focus store', () => {
  it('bumps the nonce on every focus request, including re-focus', () => {
    const n0 = useFocusStore.getState().focusNonce;
    focusActions.focusSession('ses-1');
    expect(useFocusStore.getState().focus).toEqual({ kind: 'session', sessionId: 'ses-1' });
    expect(useFocusStore.getState().focusNonce).toBe(n0 + 1);
    expect(useFocusStore.getState().transitioning).toBe(true);
    focusActions.focusSession('ses-1');
    expect(useFocusStore.getState().focusNonce).toBe(n0 + 2);
    focusActions.reFocus();
    expect(useFocusStore.getState().focusNonce).toBe(n0 + 3);
    focusActions.setTransitioning(false);
    expect(useFocusStore.getState().transitioning).toBe(false);
    focusActions.requestZoom(0.8);
    expect(useFocusStore.getState().zoomFactor).toBe(0.8);
    focusActions.focusUniverse();
    expect(useFocusStore.getState().focus).toEqual({ kind: 'universe' });
  });

  it('ignores hover no-ops', () => {
    focusActions.setHovered({ kind: 'task', id: 'tsk-1' });
    const hovered = useFocusStore.getState().hovered;
    focusActions.setHovered({ kind: 'task', id: 'tsk-1' });
    expect(useFocusStore.getState().hovered).toBe(hovered);
  });
});

describe('settings store', () => {
  it('persists a versioned schema and keeps the backend mode on reset', () => {
    settingsActions.setTheme('light');
    settingsActions.setCamera({ damping: false });
    settingsActions.setVisualization({ quality: 'low' });
    settingsActions.setBackend({ mode: 'live', snapshotUrl: 'https://x.test/s', eventsUrl: 'wss://x.test/e' });
    settingsActions.reconnect();
    expect(useSettingsStore.getState().backend.reconnectNonce).toBe(1);

    const raw = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) ?? '{}') as { version: number; state: { theme: string; backend: { mode: string } } };
    expect(raw.version).toBe(1);
    expect(raw.state.theme).toBe('light');
    expect(raw.state.backend.mode).toBe('live');

    settingsActions.resetSettings();
    const s = useSettingsStore.getState();
    expect(s.theme).toBe('dark');
    expect(s.camera.damping).toBe(true);
    expect(s.backend.mode).toBe('live');
    expect(s.backend.snapshotUrl).toBe('');
  });

  it('merges partial persisted state over defaults', () => {
    localStorage.setItem(
      SETTINGS_STORAGE_KEY,
      JSON.stringify({ version: 1, state: { theme: 'light', camera: { rotateSpeed: 1.2 } } }),
    );
    expect(useSettingsStore.persist.rehydrate()).toBeDefined();
    const s = useSettingsStore.getState();
    expect(s.theme).toBe('light');
    expect(s.camera.rotateSpeed).toBe(1.2);
    expect(s.camera.damping).toBe(true);
    expect(s.backend.mode).toBe('demo');
  });
});
