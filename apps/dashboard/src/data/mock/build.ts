import type {
  ActivityEvent,
  ActivityType,
  FileChange,
  Project,
  Session,
  Task,
  TaskError,
  ToolActivity,
} from '@/types/domain';
import { MOCK_PROJECTS, SESSION_SPECS, buildSessions } from './projects';
import { TASK_SPECS, type StepSpec, type TaskSpec } from './tasks';

const MINUTE = 60_000;

/** The mock log starts here; simulated live events continue from the top. */
export const MOCK_FIRST_SEQ = 1000;

export interface MockUniverse {
  projects: Project[];
  sessions: Session[];
  tasks: Task[];
  fileChanges: FileChange[];
  toolActivity: ToolActivity[];
  /** Oldest first, sequence numbers ascending. */
  events: ActivityEvent[];
  lastSeq: number;
}

interface PendingEvent {
  at: number;
  type: ActivityType;
  message: string;
  projectId?: string;
  sessionId?: string;
  taskId?: string;
  meta?: ActivityEvent['meta'];
}

type Push = (at: number, type: ActivityType, message: string, meta?: ActivityEvent['meta']) => void;

const TOOL_VERB: Record<ToolActivity['kind'], string> = {
  command: 'Ran',
  test: 'Ran tests',
  tool: 'Tool',
  edit: 'Edited',
  search: 'Searched',
  read: 'Read',
};

function fileEventMessage(kind: FileChange['kind'], path: string, change?: FileChange): string {
  const verb = kind === 'created' ? 'Created' : kind === 'modified' ? 'Modified' : 'Deleted';
  const parts: string[] = [];
  if (change?.insertions) parts.push(`+${change.insertions}`);
  if (change?.deletions) parts.push(`−${change.deletions}`);
  const suffix = parts.length ? ` (${parts.join(' ')})` : '';
  return `${verb} ${path}${suffix}`;
}

function toolMessage(tool: ToolActivity): string {
  const exit = tool.exitCode !== undefined ? ` (exit ${tool.exitCode})` : '';
  return `${TOOL_VERB[tool.kind]}: ${tool.label}${exit}`;
}

/**
 * Expand the hand-written specs into a full, internally consistent universe.
 * Deterministic for a given `now`.
 */
export function buildMockUniverse(now: number = Date.now()): MockUniverse {
  const projects: Project[] = MOCK_PROJECTS.map((p) => ({ ...p }));
  const sessions = buildSessions(now);
  const sessionById = new Map(sessions.map((s) => [s.id, s]));

  const tasks: Task[] = [];
  const fileChanges: FileChange[] = [];
  const toolActivity: ToolActivity[] = [];
  const pending: PendingEvent[] = [];

  for (const session of sessions) {
    pending.push({
      at: session.startedAt,
      type: 'session_started',
      message: `Session started — ${session.agentName}`,
      projectId: session.projectId,
      sessionId: session.id,
      meta: session.inventory
        ? {
            files: session.inventory.files,
            directories: session.inventory.directories,
            agent: session.agentName,
          }
        : { agent: session.agentName },
    });
  }

  for (const spec of TASK_SPECS) {
    const session = sessionById.get(spec.sessionId);
    if (!session) continue;
    const projectId = session.projectId;
    const taskStart = session.startedAt + spec.startMin * MINUTE;
    const errors: TaskError[] = [];
    let progress: number | undefined;

    const push: Push = (at, type, message, meta) => {
      pending.push({ at, type, message, projectId, sessionId: session.id, taskId: spec.id, meta });
    };

    if (spec.status === 'planned') {
      push(taskStart, 'task_planned', `Planned task: ${spec.title}`);
    } else {
      push(taskStart, 'task_started', `Started task: ${spec.title}`);
    }

    for (const step of spec.steps ?? []) {
      const at = taskStart + step.t * MINUTE;
      applyStep(step, at, session, spec, push, errors, fileChanges, toolActivity, (p) => {
        progress = p;
      });
    }

    const endAt = spec.durationMin !== undefined ? taskStart + spec.durationMin * MINUTE : undefined;
    if (spec.status === 'completed' && endAt) {
      push(endAt, 'task_completed', `Completed task: ${spec.title}`, spec.summary ? { summary: spec.summary } : undefined);
    } else if (spec.status === 'failed' && endAt) {
      push(endAt, 'task_failed', `Failed task: ${spec.title}`, spec.summary ? { summary: spec.summary } : undefined);
    }

    tasks.push({
      id: spec.id,
      sessionId: session.id,
      projectId,
      title: spec.title,
      description: spec.description,
      status: spec.status,
      size: spec.size,
      startedAt: spec.status === 'planned' ? undefined : taskStart,
      completedAt: spec.status === 'completed' || spec.status === 'failed' ? endAt : undefined,
      summary: spec.summary,
      errors,
      progress,
    });
  }

  for (const sessionSpec of SESSION_SPECS) {
    const session = sessionById.get(sessionSpec.id);
    if (!session) continue;
    if (session.status === 'completed' && session.endedAt) {
      pending.push({
        at: session.endedAt,
        type: 'session_ended',
        message: session.summary ? `Session ended — ${session.summary}` : 'Session ended',
        projectId: session.projectId,
        sessionId: session.id,
        meta: { agent: session.agentName },
      });
    } else if (session.status === 'disconnected' && session.lastEventAt) {
      pending.push({
        at: session.lastEventAt,
        type: 'session_disconnected',
        message: `Lost connection to ${session.agentName} — no events since`,
        projectId: session.projectId,
        sessionId: session.id,
        meta: { agent: session.agentName },
      });
    }
  }

  // Chronological order, then sequence numbers.
  pending.sort((a, b) => a.at - b.at);
  const events: ActivityEvent[] = pending.map((p, i) => ({
    id: `evt-${MOCK_FIRST_SEQ + i}`,
    seq: MOCK_FIRST_SEQ + i,
    at: p.at,
    type: p.type,
    message: p.message,
    projectId: p.projectId,
    sessionId: p.sessionId,
    taskId: p.taskId,
    meta: p.meta,
  }));

  // Keep session timestamps consistent with the log.
  const lastBySession = new Map<string, number>();
  for (const e of events) {
    if (!e.sessionId) continue;
    const prev = lastBySession.get(e.sessionId) ?? 0;
    if (e.at > prev) lastBySession.set(e.sessionId, e.at);
  }
  for (const s of sessions) {
    const last = lastBySession.get(s.id);
    if (last && (!s.lastEventAt || last > s.lastEventAt)) s.lastEventAt = last;
  }

  const last = events[events.length - 1];
  return {
    projects,
    sessions,
    tasks,
    fileChanges,
    toolActivity,
    events,
    lastSeq: last ? last.seq : MOCK_FIRST_SEQ - 1,
  };
}

function applyStep(
  step: StepSpec,
  at: number,
  session: Session,
  spec: TaskSpec,
  push: Push,
  errors: TaskError[],
  fileChanges: FileChange[],
  toolActivity: ToolActivity[],
  setProgress: (p: number | undefined) => void,
): void {
  switch (step.type) {
    case 'progress': {
      push(at, 'progress', step.message, step.progress !== undefined ? { progress: step.progress } : undefined);
      setProgress(step.progress);
      break;
    }
    case 'file': {
      const change: FileChange = {
        id: `fch-${fileChanges.length + 1}`,
        sessionId: session.id,
        projectId: session.projectId,
        taskId: spec.id,
        path: step.path,
        kind: step.kind,
        at,
        insertions: step.insertions,
        deletions: step.deletions,
      };
      fileChanges.push(change);
      const type: ActivityType =
        step.kind === 'created' ? 'file_created' : step.kind === 'modified' ? 'file_modified' : 'file_deleted';
      push(at, type, fileEventMessage(step.kind, step.path, change), {
        path: step.path,
        kind: step.kind,
        insertions: step.insertions ?? null,
        deletions: step.deletions ?? null,
      });
      break;
    }
    case 'tool': {
      const tool: ToolActivity = {
        id: `tool-${toolActivity.length + 1}`,
        sessionId: session.id,
        projectId: session.projectId,
        taskId: spec.id,
        at,
        kind: step.kind,
        label: step.label,
        detail: step.detail,
        exitCode: step.exitCode,
      };
      toolActivity.push(tool);
      push(at, 'tool_activity', toolMessage(tool), {
        tool: tool.label,
        kind: tool.kind,
        exitCode: tool.exitCode ?? null,
        detail: tool.detail ?? null,
      });
      break;
    }
    case 'error': {
      errors.push({ id: `err-${spec.id}-${errors.length + 1}`, at, message: step.message, detail: step.detail });
      push(at, 'error', step.message, { detail: step.detail ?? null });
      break;
    }
  }
}
