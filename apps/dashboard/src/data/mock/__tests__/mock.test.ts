import { describe, expect, it } from 'vitest';
import { buildMockUniverse, MOCK_FIRST_SEQ } from '../build';
import { createSimulationContext, createSimulationSteps, flushUpdates, progress } from '../simulation';
import { MockBomvoProvider } from '@/providers/MockBomvoProvider';
import { dataActions, useDataStore } from '@/stores/useDataStore';

const NOW = 1_760_000_000_000;

describe('mock universe', () => {
  const u = buildMockUniverse(NOW);
  const sessionIds = new Set(u.sessions.map((s) => s.id));
  const taskIds = new Set(u.tasks.map((t) => t.id));

  it('is deterministic for the same clock', () => {
    const again = buildMockUniverse(NOW);
    expect(again.events).toEqual(u.events);
    expect(again.tasks).toEqual(u.tasks);
    expect(again.sessions).toEqual(u.sessions);
  });

  it('has several projects, sessions and buildings per planet', () => {
    expect(u.projects.length).toBeGreaterThanOrEqual(3);
    expect(u.sessions.length).toBeGreaterThanOrEqual(4);
    const perSession = new Map<string, number>();
    for (const t of u.tasks) perSession.set(t.sessionId, (perSession.get(t.sessionId) ?? 0) + 1);
    for (const [id, n] of perSession) expect(n, `session ${id}`).toBeGreaterThanOrEqual(2);
  });

  it('contains every required status mix', () => {
    const sessionStatuses = new Set(u.sessions.map((s) => s.status));
    expect(sessionStatuses.has('active')).toBe(true);
    expect(sessionStatuses.has('completed')).toBe(true);
    expect(sessionStatuses.has('disconnected')).toBe(true);

    const taskStatuses = u.tasks.map((t) => t.status);
    for (const s of ['planned', 'working', 'completed', 'failed'] as const) expect(taskStatuses).toContain(s);
    expect(u.tasks.filter((t) => t.status === 'failed').length).toBeGreaterThanOrEqual(1);
    expect(u.tasks.filter((t) => t.status === 'completed').length).toBeGreaterThanOrEqual(1);

    const sizes = new Set(u.tasks.map((t) => t.size));
    expect(sizes.has('small')).toBe(true);
    expect(sizes.has('large')).toBe(true);
  });

  it('keeps every reference consistent', () => {
    const projectIds = new Set(u.projects.map((p) => p.id));
    for (const s of u.sessions) expect(projectIds.has(s.projectId), `session ${s.id} project`).toBe(true);
    for (const t of u.tasks) {
      expect(sessionIds.has(t.sessionId), `task ${t.id} session`).toBe(true);
      expect(projectIds.has(t.projectId)).toBe(true);
      if (t.status === 'completed' || t.status === 'failed') expect(t.completedAt).toBeTypeOf('number');
      if (t.status !== 'planned') expect(t.startedAt).toBeTypeOf('number');
    }
    for (const f of u.fileChanges) expect(sessionIds.has(f.sessionId), `file change ${f.id}`).toBe(true);
    for (const t of u.toolActivity) expect(sessionIds.has(t.sessionId), `tool ${t.id}`).toBe(true);
  });

  it('has a gap-free ascending event log with valid ids', () => {
    expect(u.events.length).toBeGreaterThan(20);
    u.events.forEach((e, i) => {
      expect(e.seq).toBe(MOCK_FIRST_SEQ + i);
      expect(e.id).toBe(`evt-${e.seq}`);
      expect(typeof e.message).toBe('string');
      expect(e.message.length).toBeGreaterThan(0);
      if (e.sessionId) expect(sessionIds.has(e.sessionId)).toBe(true);
      if (e.taskId) expect(taskIds.has(e.taskId)).toBe(true);
    });
    for (let i = 1; i < u.events.length; i++) expect(u.events[i]!.at).toBeGreaterThanOrEqual(u.events[i - 1]!.at);
    expect(u.lastSeq).toBe(u.events[u.events.length - 1]!.seq);
    // Each failed task has an error event; each completed task a completion event.
    for (const t of u.tasks) {
      if (t.status === 'failed') {
        expect(u.events.some((e) => e.taskId === t.id && e.type === 'task_failed')).toBe(true);
        expect(t.errors.length).toBeGreaterThan(0);
      }
      if (t.status === 'completed') expect(u.events.some((e) => e.taskId === t.id && e.type === 'task_completed')).toBe(true);
    }
    // File-change events are mirrored as file change records and vice versa.
    const fileEvents = u.events.filter((e) => e.type.startsWith('file_')).length;
    expect(fileEvents).toBe(u.fileChanges.length);
  });

  it('simulated steps continue the sequence without gaps', () => {
    const ctx = createSimulationContext(
      {
        sessions: new Map(u.sessions.map((s) => [s.id, { ...s }])),
        tasks: new Map(u.tasks.map((t) => [t.id, { ...t }])),
        fileChanges: [...u.fileChanges],
        toolActivity: [...u.toolActivity],
        events: [...u.events],
        nextSeq: u.lastSeq + 1,
      },
      () => NOW,
    );
    const working = u.tasks.find((t) => t.status === 'working')!;
    progress(ctx, working.id, 'checking', 0.5);
    const updates = flushUpdates(ctx);
    const evs = updates.flatMap((x) => (x.type === 'events' ? x.events : []));
    expect(evs.length).toBeGreaterThan(0);
    expect(evs[0]!.seq).toBe(u.lastSeq + 1);
    expect(updates.some((x) => x.type === 'entities' && x.entities.tasks?.some((t) => t.id === working.id))).toBe(true);
    const steps = createSimulationSteps(ctx);
    expect(steps.scripted.length).toBeGreaterThan(3);
    expect(steps.loop.delayMs).toBeGreaterThan(0);
  });
});

describe('MockBomvoProvider', () => {
  it('labels itself as demo and feeds the data store', async () => {
    useDataStore.getState().reset('demo');
    const provider = new MockBomvoProvider({ latencyMs: 0, simulate: false, now: () => NOW });
    expect(provider.mode).toBe('demo');
    const states: string[] = [];
    const unsubscribe = provider.subscribe((u) => {
      if (u.type === 'connection') states.push(u.state.message);
    });
    const snapshot = await provider.connect();
    expect(snapshot.mode).toBe('demo');
    expect(provider.getConnectionState().phase).toBe('connected');
    expect(provider.getConnectionState().message).toMatch(/demo/i);
    expect(states.some((m) => /demo/i.test(m))).toBe(true);
    unsubscribe();

    dataActions.applySnapshot(snapshot);
    const state = useDataStore.getState();
    expect(Object.keys(state.sessions).length).toBe(snapshot.sessions.length);
    expect(Object.keys(state.tasks).length).toBe(snapshot.tasks.length);
    expect(state.status).toBe('ready');
    // newest first
    expect(state.events[0]!.seq).toBe(snapshot.lastSeq);
    expect(state.events[0]!.seq).toBeGreaterThan(state.events[1]!.seq);
    useDataStore.getState().reset('demo');
  });
});
