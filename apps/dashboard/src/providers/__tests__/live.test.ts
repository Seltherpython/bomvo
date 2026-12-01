import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LiveBomvoProvider, type LiveProviderConfig } from '../LiveBomvoProvider';
import type { ActivityEvent, Project, Session, Task } from '@/types/domain';
import type { Snapshot } from '@/types/provider';

const NOW = 1_760_000_000_000;

const project: Project = { id: 'prj-1', name: 'Project', color: '#ffb454' };
const session: Session = { id: 'ses-1', projectId: 'prj-1', name: 'Session', agentName: 'Agent', status: 'active', startedAt: NOW };
const task: Task = { id: 'tsk-1', sessionId: 'ses-1', projectId: 'prj-1', title: 'Task', status: 'working', size: 'small', errors: [] };

const ev = (seq: number, type: ActivityEvent['type'] = 'progress'): ActivityEvent => ({
  id: `evt-${seq}`,
  seq,
  at: NOW + seq,
  type,
  sessionId: 'ses-1',
  taskId: 'tsk-1',
  message: `event ${seq}`,
  meta: { progress: 0.1 * seq },
});

function snapshot(lastSeq: number): Snapshot {
  return {
    mode: 'live',
    generatedAt: NOW,
    lastSeq,
    projects: [project],
    sessions: [session],
    tasks: [task],
    fileChanges: [],
    toolActivity: [],
    events: lastSeq > 0 ? [ev(lastSeq)] : [],
  };
}

class FakeSocket {
  static instances: FakeSocket[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((m: { data: unknown }) => void) | null = null;
  onerror: (() => void) | null = null;
  onclose: ((e: { code: number }) => void) | null = null;
  closedByClient = false;
  constructor(public url: string) {
    FakeSocket.instances.push(this);
  }
  send(): void {}
  close(): void {
    this.closedByClient = true;
  }
  open(): void {
    this.onopen?.();
  }
  receive(data: unknown): void {
    this.onmessage?.({ data: typeof data === 'string' ? data : JSON.stringify(data) });
  }
  serverClose(code = 1006): void {
    this.onclose?.({ code });
  }
}

type FetchHandler = (url: string) => { ok: boolean; status: number; json: () => Promise<unknown> };

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const fail = (status: number) => ({ ok: false, status, json: async () => ({}) });

describe('LiveBomvoProvider', () => {
  let handler: FetchHandler;
  let fetchMock: ReturnType<typeof vi.fn>;
  let provider: LiveBomvoProvider | null = null;

  const config = (extra: Partial<LiveProviderConfig> = {}): LiveProviderConfig => ({
    snapshotUrl: 'https://backend.test/snapshot',
    eventsUrl: 'wss://backend.test/events',
    baseReconnectDelayMs: 100,
    maxReconnectDelayMs: 500,
    idleTimeoutMs: 60_000,
    ...extra,
  });

  const updates: Array<{ type: string; events?: ActivityEvent[]; state?: { phase: string; mode?: string; gap?: unknown }; snapshot?: Snapshot }> = [];
  const track = (p: LiveBomvoProvider) =>
    p.subscribe((u) => {
      if (u.type === 'events') updates.push({ type: 'events', events: u.events });
      else if (u.type === 'connection') updates.push({ type: 'connection', state: u.state });
      else if (u.type === 'snapshot') updates.push({ type: 'snapshot', snapshot: u.snapshot });
      else updates.push({ type: u.type });
    });
  const received = () => updates.flatMap((u) => u.events ?? []);
  const phases = () => updates.flatMap((u) => (u.state ? [u.state.phase] : []));
  const latest = () => updates.filter((u) => u.state).at(-1)?.state;

  beforeEach(() => {
    vi.useFakeTimers();
    FakeSocket.instances = [];
    updates.length = 0;
    fetchMock = vi.fn(async (input: RequestInfo | URL) => handler(String(input)));
    vi.stubGlobal('fetch', fetchMock);
    vi.stubGlobal('WebSocket', FakeSocket);
    handler = () => fail(500);
  });

  afterEach(() => {
    provider?.disconnect();
    provider = null;
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('loads the snapshot, opens the stream and reports connected', async () => {
    handler = (url) => (url.includes('snapshot') ? ok(snapshot(10)) : fail(404));
    provider = new LiveBomvoProvider(config());
    track(provider);
    const snap = await provider.connect();
    expect(snap.mode).toBe('live');
    expect(snap.sessions).toHaveLength(1);
    expect(phases()).toEqual(['connecting', 'connecting']);
    expect(FakeSocket.instances).toHaveLength(1);
    expect(FakeSocket.instances[0]!.url).toBe('wss://backend.test/events');

    FakeSocket.instances[0]!.open();
    await vi.advanceTimersByTimeAsync(1);
    expect(provider.getConnectionState().phase).toBe('connected');
    expect(provider.getConnectionState().lastSeq).toBe(10);
  });

  it('drops duplicates and older events, accepts newer ones in order', async () => {
    handler = () => ok(snapshot(10));
    provider = new LiveBomvoProvider(config());
    track(provider);
    await provider.connect();
    const socket = FakeSocket.instances[0]!;
    socket.open();
    await vi.advanceTimersByTimeAsync(1);

    socket.receive(ev(10)); // duplicate of the snapshot tail
    socket.receive(ev(9)); // older than the snapshot
    socket.receive(ev(11));
    socket.receive(ev(11)); // duplicate within the stream
    socket.receive([ev(12), ev(13), ev(13)]);
    expect(received().map((e) => e.seq)).toEqual([11, 12, 13]);
    expect(provider.getConnectionState().lastSeq).toBe(13);
    expect(provider.getConnectionState().lastEventAt).toBe(NOW + 13);
  });

  it('flags a gap when no replay URL is configured', async () => {
    handler = () => ok(snapshot(10));
    provider = new LiveBomvoProvider(config());
    track(provider);
    await provider.connect();
    const socket = FakeSocket.instances[0]!;
    socket.open();
    await vi.advanceTimersByTimeAsync(1);
    socket.receive(ev(13));
    expect(received().map((e) => e.seq)).toEqual([13]);
    expect(provider.getConnectionState().gap).toEqual({ from: 11, to: 13, replayed: false });
  });

  it('fills a gap through replay when the backend supports it', async () => {
    // A tiny in-memory backend: it only ever returns events newer than `after`.
    const backendLog: ActivityEvent[] = [];
    const replayCalls: number[] = [];
    handler = (url) => {
      if (url.includes('snapshot')) return ok(snapshot(10));
      const after = Number(new URL(url).searchParams.get('after'));
      replayCalls.push(after);
      return ok({ events: backendLog.filter((e) => e.seq > after) });
    };
    provider = new LiveBomvoProvider(config({ replayUrl: 'https://backend.test/replay?after={fromSeq}', authToken: 'secret' }));
    track(provider);
    await provider.connect();
    const socket = FakeSocket.instances[0]!;
    socket.open();
    await vi.advanceTimersByTimeAsync(1);
    // afterOpen replays from the snapshot tail; nothing was missed.
    expect(replayCalls).toEqual([10]);
    expect(received()).toEqual([]);

    // The backend logged 11 and 12 while we were not listening; only 13 arrives.
    backendLog.push(ev(11), ev(12), ev(13));
    socket.receive(ev(13));
    await vi.advanceTimersByTimeAsync(1);
    expect(replayCalls).toEqual([10, 10]);
    expect(received().map((e) => e.seq)).toEqual([11, 12, 13]);
    expect(provider.getConnectionState().gap).toEqual({ from: 11, to: 13, replayed: true });
    expect(provider.getConnectionState().phase).toBe('connected');

    // Authorization header is attached to every request.
    for (const call of fetchMock.mock.calls) {
      const init = call[1] as RequestInit | undefined;
      expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer secret');
    }
  });

  it('keeps streaming when replay fails, but reports the unreplayed gap', async () => {
    handler = (url) => (url.includes('snapshot') ? ok(snapshot(10)) : fail(503));
    provider = new LiveBomvoProvider(config({ replayUrl: 'https://backend.test/replay?after={fromSeq}' }));
    track(provider);
    await provider.connect();
    const socket = FakeSocket.instances[0]!;
    socket.open();
    await vi.advanceTimersByTimeAsync(1);
    socket.receive(ev(13));
    await vi.advanceTimersByTimeAsync(1);
    expect(received().map((e) => e.seq)).toEqual([13]);
    const s = provider.getConnectionState();
    expect(s.gap).toEqual({ from: 11, to: 13, replayed: false });
    expect(s.error).toMatch(/Replay request failed/);
    expect(s.phase).toBe('connected');
  });

  it('surfaces snapshot failures as errors and never fabricates a snapshot', async () => {
    handler = () => fail(503);
    provider = new LiveBomvoProvider(config());
    track(provider);
    await expect(provider.connect()).rejects.toThrow(/503/);
    expect(provider.getConnectionState().phase).toBe('error');
    expect(provider.getConnectionState().message).toBe('Live backend unavailable');
    expect(FakeSocket.instances).toHaveLength(0);
    expect(updates.some((u) => u.type === 'snapshot')).toBe(false);
    expect(updates.flatMap((u) => (u.state ? [u.state.mode] : []))).not.toContain('demo');

    handler = () => ok({ generatedAt: NOW, sessions: 'nope' });
    provider = new LiveBomvoProvider(config());
    await expect(provider.connect()).rejects.toThrow(/contract/);
  });

  it('requires configuration', async () => {
    provider = new LiveBomvoProvider({ snapshotUrl: '', eventsUrl: '' });
    await expect(provider.connect()).rejects.toThrow(/not configured/);
    expect(provider.getConnectionState().phase).toBe('error');
  });

  it('reconnects with back-off after the stream drops', async () => {
    handler = () => ok(snapshot(10));
    provider = new LiveBomvoProvider(config());
    track(provider);
    await provider.connect();
    const first = FakeSocket.instances[0]!;
    first.open();
    await vi.advanceTimersByTimeAsync(1);
    first.serverClose(1006);
    expect(provider.getConnectionState().phase).toBe('reconnecting');
    expect(provider.getConnectionState().reconnectAttempt).toBe(1);
    expect(provider.getConnectionState().reconnectsInMs).toBeLessThanOrEqual(500);

    await vi.advanceTimersByTimeAsync(600);
    expect(FakeSocket.instances).toHaveLength(2);
    FakeSocket.instances[1]!.open();
    await vi.advanceTimersByTimeAsync(1);
    expect(provider.getConnectionState().phase).toBe('connected');
    expect(provider.getConnectionState().reconnectAttempt).toBe(0);

    // Second drop backs off longer than the first.
    FakeSocket.instances[1]!.serverClose(1006);
    const secondDelay = provider.getConnectionState().reconnectsInMs ?? 0;
    expect(secondDelay).toBeGreaterThan(0);
    expect(provider.getConnectionState().reconnectAttempt).toBe(1);
  });

  it('ignores malformed messages without losing the connection', async () => {
    handler = () => ok(snapshot(10));
    provider = new LiveBomvoProvider(config());
    track(provider);
    await provider.connect();
    const socket = FakeSocket.instances[0]!;
    socket.open();
    await vi.advanceTimersByTimeAsync(1);
    socket.receive('{not json');
    socket.receive({ type: 'unknown' });
    expect(received()).toEqual([]);
    expect(provider.getConnectionState().phase).toBe('connected');
    expect(provider.getConnectionState().error).toBeTruthy();
    expect(provider.getConnectionState().message).toMatch(/malformed/);

    // Heartbeat frames keep the stream alive without raising an error.
    const before = updates.filter((u) => u.state).length;
    socket.receive({});
    socket.receive({ type: 'ping' });
    socket.receive('{"type":"PING"}');
    expect(updates.filter((u) => u.state).length).toBe(before);
    // …but a frame that claims to carry a sequence number must be a real event.
    socket.receive({ type: 'ping', seq: 3 });
    expect(updates.filter((u) => u.state).length).toBe(before + 1);
    socket.receive(ev(11));
    expect(received().map((e) => e.seq)).toEqual([11]);
  });

  it('forwards entity upserts and stops cleanly on disconnect', async () => {
    handler = () => ok(snapshot(10));
    provider = new LiveBomvoProvider(config());
    track(provider);
    await provider.connect();
    const socket = FakeSocket.instances[0]!;
    socket.open();
    await vi.advanceTimersByTimeAsync(1);
    socket.receive({ entities: { sessions: [{ ...session, id: 'ses-2' }] } });
    expect(updates.some((u) => u.type === 'entities')).toBe(true);

    provider.disconnect();
    expect(socket.closedByClient).toBe(true);
    expect(provider.getConnectionState().phase).toBe('disconnected');
    socket.serverClose(1006); // late close event after a manual disconnect
    await vi.advanceTimersByTimeAsync(1000);
    expect(FakeSocket.instances).toHaveLength(1);
    expect(latest()?.phase).toBe('disconnected');
  });
});
