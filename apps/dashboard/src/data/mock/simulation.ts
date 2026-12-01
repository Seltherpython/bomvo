import type {
  ActivityEvent,
  ActivityType,
  FileChange,
  FileChangeKind,
  Session,
  Task,
  TaskStatus,
  ToolActivity,
  ToolActivityKind,
} from '@/types/domain';
import type { EntityUpsert, ProviderUpdate } from '@/types/provider';

/**
 * The demo universe is alive: a short scripted sequence followed by a gentle
 * loop keeps emitting events for the sessions that are active, so the
 * activity feed, buildings and connection indicator keep moving. Everything
 * here is mock data and is labelled as such everywhere it is shown.
 */
export interface SimulationState {
  sessions: Map<string, Session>;
  tasks: Map<string, Task>;
  fileChanges: FileChange[];
  toolActivity: ToolActivity[];
  events: ActivityEvent[];
  nextSeq: number;
}

export interface SimulationContext extends SimulationState {
  /** Freshly built updates for the current step; cleared between steps. */
  updates: ProviderUpdate[];
  changedTasks: Map<string, Task>;
  changedSessions: Map<string, Session>;
  newFileChanges: FileChange[];
  newToolActivity: ToolActivity[];
  now(): number;
}

export interface SimulationStep {
  /** Wait this long (ms) before running the step. */
  delayMs: number;
  run(ctx: SimulationContext): void;
}

export function createSimulationContext(state: SimulationState, clock: () => number): SimulationContext {
  return {
    ...state,
    updates: [],
    changedTasks: new Map(),
    changedSessions: new Map(),
    newFileChanges: [],
    newToolActivity: [],
    now: clock,
  };
}

export function task(ctx: SimulationContext, id: string): Task {
  const t = ctx.tasks.get(id);
  if (!t) throw new Error(`Simulation references unknown task ${id}`);
  return t;
}

export function session(ctx: SimulationContext, id: string): Session {
  const s = ctx.sessions.get(id);
  if (!s) throw new Error(`Simulation references unknown session ${id}`);
  return s;
}

/** Emit an event for a task and refresh the owning session's timestamp. */
export function emit(
  ctx: SimulationContext,
  type: ActivityType,
  taskId: string,
  message: string,
  meta?: ActivityEvent['meta'],
): ActivityEvent {
  const t = task(ctx, taskId);
  const s = session(ctx, t.sessionId);
  const at = ctx.now();
  const ev: ActivityEvent = {
    id: `evt-${ctx.nextSeq}`,
    seq: ctx.nextSeq,
    at,
    type,
    message,
    projectId: t.projectId,
    sessionId: t.sessionId,
    taskId: t.id,
    meta,
  };
  ctx.nextSeq += 1;
  ctx.events.push(ev);
  ctx.updates.push({ type: 'events', events: [ev] });
  s.lastEventAt = at;
  ctx.changedSessions.set(s.id, { ...s });
  return ev;
}

export function progress(ctx: SimulationContext, taskId: string, message: string, value: number): void {
  const t = task(ctx, taskId);
  t.progress = value;
  ctx.changedTasks.set(t.id, { ...t });
  emit(ctx, 'progress', taskId, message, { progress: value });
}

export function fileChange(
  ctx: SimulationContext,
  taskId: string,
  kind: FileChangeKind,
  path: string,
  insertions?: number,
  deletions?: number,
): void {
  const t = task(ctx, taskId);
  const at = ctx.now();
  const change: FileChange = {
    id: `fch-live-${ctx.nextSeq}`,
    sessionId: t.sessionId,
    projectId: t.projectId,
    taskId: t.id,
    path,
    kind,
    at,
    insertions,
    deletions,
  };
  ctx.fileChanges.push(change);
  ctx.newFileChanges.push(change);
  const verb = kind === 'created' ? 'Created' : kind === 'modified' ? 'Modified' : 'Deleted';
  const parts: string[] = [];
  if (insertions) parts.push(`+${insertions}`);
  if (deletions) parts.push(`−${deletions}`);
  emit(
    ctx,
    kind === 'created' ? 'file_created' : kind === 'modified' ? 'file_modified' : 'file_deleted',
    taskId,
    `${verb} ${path}${parts.length ? ` (${parts.join(' ')})` : ''}`,
    { path, kind, insertions: insertions ?? null, deletions: deletions ?? null },
  );
}

export function tool(
  ctx: SimulationContext,
  taskId: string,
  kind: ToolActivityKind,
  label: string,
  exitCode?: number,
  detail?: string,
): void {
  const t = task(ctx, taskId);
  const at = ctx.now();
  const activity: ToolActivity = {
    id: `tool-live-${ctx.nextSeq}`,
    sessionId: t.sessionId,
    projectId: t.projectId,
    taskId: t.id,
    at,
    kind,
    label,
    detail,
    exitCode,
  };
  ctx.toolActivity.push(activity);
  ctx.newToolActivity.push(activity);
  emit(ctx, 'tool_activity', taskId, `${label}${exitCode !== undefined ? ` (exit ${exitCode})` : ''}`, {
    tool: label,
    kind,
    exitCode: exitCode ?? null,
    detail: detail ?? null,
  });
}

export function setTaskStatus(
  ctx: SimulationContext,
  taskId: string,
  status: TaskStatus,
  summary?: string,
): void {
  const t = task(ctx, taskId);
  const at = ctx.now();
  t.status = status;
  if (status === 'working' && t.startedAt === undefined) t.startedAt = at;
  if (status === 'completed' || status === 'failed') {
    t.completedAt = at;
    t.progress = status === 'completed' ? 1 : t.progress;
  }
  if (summary) t.summary = summary;
  ctx.changedTasks.set(t.id, { ...t });
  if (status === 'completed') {
    emit(ctx, 'task_completed', taskId, `Completed task: ${t.title}`, summary ? { summary } : undefined);
  } else if (status === 'failed') {
    emit(ctx, 'task_failed', taskId, `Failed task: ${t.title}`, summary ? { summary } : undefined);
  } else if (status === 'working') {
    emit(ctx, 'task_started', taskId, `Started task: ${t.title}`);
  } else {
    emit(ctx, 'task_planned', taskId, `Planned task: ${t.title}`);
  }
}

/** Turn everything a step touched into ordered provider updates. */
export function flushUpdates(ctx: SimulationContext): ProviderUpdate[] {
  const entities: EntityUpsert = {};
  if (ctx.changedTasks.size) entities.tasks = [...ctx.changedTasks.values()];
  if (ctx.changedSessions.size) entities.sessions = [...ctx.changedSessions.values()];
  if (ctx.newFileChanges.length) entities.fileChanges = ctx.newFileChanges;
  if (ctx.newToolActivity.length) entities.toolActivity = ctx.newToolActivity;

  const updates: ProviderUpdate[] = [];
  const hasEntities =
    entities.tasks || entities.sessions || entities.fileChanges || entities.toolActivity;
  if (hasEntities) updates.push({ type: 'entities', entities });
  updates.push(...ctx.updates);

  ctx.updates = [];
  ctx.changedTasks.clear();
  ctx.changedSessions.clear();
  ctx.newFileChanges = [];
  ctx.newToolActivity = [];
  return updates;
}

const GENERIC_PROGRESS = [
  'Reviewing the diff before the next step',
  'Adjusting spacing and hierarchy',
  'Checking behaviour against the acceptance criteria',
  'Refactoring the happy path',
  'Adding a regression test',
  'Tidying up error messages',
  'Running the test suite again',
];

/**
 * The scripted opening of the demo, followed by an endless gentle loop of
 * activity on whatever tasks are still working.
 */
export function createSimulationSteps(_ctx: SimulationContext): { scripted: SimulationStep[]; loop: SimulationStep } {
  const scripted: SimulationStep[] = [
    {
      delayMs: 2500,
      run: (c) => progress(c, 'tsk-inspector', 'Adding keyboard shortcuts for Esc, U and F', 0.88),
    },
    {
      delayMs: 5000,
      run: (c) => fileChange(c, 'tsk-hmac', 'modified', 'internal/webhooks/sign.go', 9, 2),
    },
    {
      delayMs: 6500,
      run: (c) => progress(c, 'tsk-program-cache', 'LRU eviction at 256 programs', 0.7),
    },
    {
      delayMs: 6000,
      run: (c) => tool(c, 'tsk-inspector', 'test', 'npx vitest run', 0, '38 passed'),
    },
    {
      delayMs: 5000,
      run: (c) => fileChange(c, 'tsk-tokens-scaffold', 'created', 'packages/tokens/package.json', 28),
    },
    {
      delayMs: 7000,
      run: (c) =>
        setTaskStatus(
          c,
          'tsk-inspector',
          'completed',
          'Clicking a building opens an inspector with the task meta, description, reported files, tool activity, errors and a chronological timeline. Closing it leaves the camera exactly where it is.',
        ),
    },
    {
      delayMs: 3000,
      run: (c) => setTaskStatus(c, 'tsk-camera', 'working'),
    },
    {
      delayMs: 6000,
      run: (c) => progress(c, 'tsk-hmac', 'Signature header documented in openapi.yaml', 0.85),
    },
    {
      delayMs: 6000,
      run: (c) => fileChange(c, 'tsk-camera', 'created', 'apps/dashboard/src/scenes/CameraRig.tsx', 190),
    },
    {
      delayMs: 7000,
      run: (c) => setTaskStatus(c, 'tsk-invalidate', 'working'),
    },
    {
      delayMs: 6000,
      run: (c) =>
        setTaskStatus(
          c,
          'tsk-hmac',
          'completed',
          'Deliveries are signed with HMAC-SHA256 using rotating keys from KMS; the header carries the key id so receivers can verify against the right version.',
        ),
    },
    {
      delayMs: 8000,
      run: (c) =>
        setTaskStatus(
          c,
          'tsk-water',
          'completed',
          'The ocean is one flat-shaded plane with sine displacement injected through onBeforeCompile. Shallow water shows the sand shelf through transparency and the wave amplitude follows the theme.',
        ),
    },
    {
      delayMs: 5000,
      run: (c) => progress(c, 'tsk-tokens-scaffold', 'Tokens for colour, spacing and radius', 0.3),
    },
    {
      delayMs: 7000,
      run: (c) => setTaskStatus(c, 'tsk-dlq', 'working'),
    },
    {
      delayMs: 6000,
      run: (c) => progress(c, 'tsk-camera', 'Tween is killed as soon as the user drags', 0.5),
    },
    {
      delayMs: 6000,
      run: (c) => fileChange(c, 'tsk-invalidate', 'modified', 'src/gl/programCache.ts', 22, 4),
    },
    {
      delayMs: 6000,
      run: (c) => setTaskStatus(c, 'tsk-activity', 'working'),
    },
    {
      delayMs: 7000,
      run: (c) => tool(c, 'tsk-dlq', 'command', 'go test ./internal/webhooks/...', 0, 'ok'),
    },
  ];

  return { scripted, loop: createLoopStep() };
}

interface LoopState {
  index: number;
}

/**
 * Endless, gentle activity on whatever is still in progress. Working tasks
 * advance and occasionally complete; planned tasks get started once nothing
 * else is moving.
 */
export function createLoopStep(): SimulationStep {
  const state: LoopState = { index: 0 };
  return {
    delayMs: 9000,
    run: (c) => {
      const working = [...c.tasks.values()].filter((t) => t.status === 'working');
      if (working.length === 0) {
        const planned = [...c.tasks.values()].filter((t) => t.status === 'planned');
        if (planned.length) setTaskStatus(c, (planned[0] as Task).id, 'working');
        return;
      }
      const t = working[state.index % working.length] as Task;
      state.index += 1;
      const next = Math.min(0.98, (t.progress ?? 0.2) + 0.04 + ((state.index * 7) % 5) * 0.01);
      progress(
        c,
        t.id,
        GENERIC_PROGRESS[state.index % GENERIC_PROGRESS.length] as string,
        Number(next.toFixed(2)),
      );
      if (state.index % 3 === 0) {
        tool(c, t.id, 'test', 'npm test -- --run', 0, `${12 + (state.index % 9)} passed`);
      }
      if (next >= 0.9 && state.index % 5 === 0) {
        setTaskStatus(
          c,
          t.id,
          'completed',
          `Finished ${t.title.toLowerCase()} — changes are in place and the test suite passes.`,
        );
      }
    },
  };
}
