import type { ActivityEvent } from '@/types/domain';
import type { BomvoProvider, ConnectionState, ProviderListener, Snapshot } from '@/types/provider';
import { buildMockUniverse, type MockUniverse } from '@/data/mock/build';
import {
  createSimulationContext,
  createSimulationSteps,
  flushUpdates,
  type SimulationContext,
  type SimulationStep,
} from '@/data/mock/simulation';

export interface MockProviderOptions {
  /** Artificial latency for the initial snapshot, to exercise loading states. */
  latencyMs?: number;
  /** Keep emitting simulated events after the initial snapshot. */
  simulate?: boolean;
  /** Clock, injectable for tests. */
  now?: () => number;
}

/**
 * Demo provider. Everything it returns is hand-written mock data and it says
 * so in every connection message. It never talks to a network.
 */
export class MockBomvoProvider implements BomvoProvider {
  readonly mode = 'demo' as const;

  private readonly universe: MockUniverse;
  private readonly ctx: SimulationContext;
  private readonly scripted: SimulationStep[];
  private readonly loop: SimulationStep;
  private readonly options: Required<MockProviderOptions>;

  private listeners = new Set<ProviderListener>();
  private state: ConnectionState;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private stepIndex = 0;
  private running = false;
  private connected = false;

  constructor(options: MockProviderOptions = {}) {
    this.options = {
      latencyMs: options.latencyMs ?? 400,
      simulate: options.simulate ?? true,
      now: options.now ?? (() => Date.now()),
    };
    this.universe = buildMockUniverse(this.options.now());
    this.ctx = createSimulationContext(
      {
        sessions: new Map(this.universe.sessions.map((s) => [s.id, { ...s }])),
        tasks: new Map(this.universe.tasks.map((t) => [t.id, { ...t }])),
        fileChanges: [...this.universe.fileChanges],
        toolActivity: [...this.universe.toolActivity],
        events: [...this.universe.events],
        nextSeq: this.universe.lastSeq + 1,
      },
      this.options.now,
    );
    const steps = createSimulationSteps(this.ctx);
    this.scripted = steps.scripted;
    this.loop = steps.loop;
    const last = this.universe.events[this.universe.events.length - 1];
    this.state = {
      phase: 'idle',
      mode: 'demo',
      lastEventAt: last?.at ?? null,
      lastSeq: this.universe.lastSeq,
      message: 'Demo mode — simulated data',
      reconnectAttempt: 0,
      gap: null,
    };
  }

  async connect(): Promise<Snapshot> {
    this.setState({ ...this.state, phase: 'connecting', message: 'Loading demo universe…' });
    await delay(this.options.latencyMs);
    this.connected = true;
    this.setState({
      ...this.state,
      phase: 'connected',
      message: 'Demo mode — simulated data, no backend connected',
    });
    this.start();
    return this.snapshot();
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
    return this.ctx.events.filter((e) => e.seq > fromSeq);
  }

  disconnect(): void {
    this.connected = false;
    this.stop();
    this.setState({ ...this.state, phase: 'disconnected', message: 'Demo provider stopped' });
  }

  snapshot(): Snapshot {
    const u = this.universe;
    return {
      mode: 'demo',
      generatedAt: this.options.now(),
      lastSeq: u.lastSeq,
      projects: u.projects.map((p) => ({ ...p })),
      sessions: u.sessions.map((s) => ({ ...s })),
      tasks: u.tasks.map((t) => ({ ...t })),
      fileChanges: [...u.fileChanges],
      toolActivity: [...u.toolActivity],
      events: [...u.events],
    };
  }

  private setState(state: ConnectionState): void {
    this.state = state;
    this.emit({ type: 'connection', state });
  }

  private emit(update: Parameters<ProviderListener>[0]): void {
    for (const listener of this.listeners) listener(update);
  }

  private start(): void {
    if (this.running || !this.connected || !this.options.simulate) return;
    this.running = true;
    this.schedule();
  }

  private schedule(): void {
    if (!this.running) return;
    const step = this.stepIndex < this.scripted.length ? this.scripted[this.stepIndex] : this.loop;
    this.stepIndex += 1;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.runStep(step as SimulationStep);
      this.schedule();
    }, (step as SimulationStep).delayMs);
  }

  private runStep(step: SimulationStep): void {
    if (!this.running || this.listeners.size === 0) return;
    step.run(this.ctx);
    const updates = flushUpdates(this.ctx);
    const last = this.ctx.events[this.ctx.events.length - 1];
    for (const u of updates) this.emit(u);
    this.setState({
      ...this.state,
      lastEventAt: last?.at ?? this.state.lastEventAt,
      lastSeq: this.ctx.nextSeq - 1,
    });
  }

  private stop(): void {
    this.running = false;
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
