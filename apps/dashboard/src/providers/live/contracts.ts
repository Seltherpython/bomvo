/**
 * LIVE BACKEND CONTRACT — the shape the dashboard *expects* from a Bomvo
 * backend. No Bomvo backend exists yet, so nothing here is invented as fact:
 * these validators describe the payload the frontend needs, and whoever
 * wires up the real backend either makes the API match this document or
 * adjusts the `parse*` functions below (the only place that needs to change).
 *
 * Endpoint URLs are never hardcoded. They are supplied by the integrator in
 * Settings → Backend (see `LiveProviderConfig`).
 *
 * ── Snapshot (HTTP GET, once on connect) ─────────────────────────────────
 * {
 *   "generatedAt": 1730000000000,        // epoch ms
 *   "lastSeq": 18422,                    // highest sequence number included
 *   "projects":  Project[],  // see types/domain.ts
 *   "sessions":  Session[],
 *   "tasks":     Task[],
 *   "fileChanges": FileChange[],
 *   "toolActivity": ToolActivity[],
 *   "events":    ActivityEvent[]         // oldest first
 * }
 *
 * ── Events (WebSocket, one JSON message per event or an array of them) ───
 * {
 *   "id": "evt-18423",
 *   "seq": 18423,                        // monotonic, gap-free per backend
 *   "at": 1730000001000,
 *   "type": "file_created",              // see EVENT_TYPES
 *   "projectId": "prj-…", "sessionId": "ses-…", "taskId": "tsk-…",
 *   "message": "Created apps/web/src/x.ts (+42)",
 *   "meta": { "path": "apps/web/src/x.ts", "insertions": 42 }
 * }
 * Optional "entities" upserts may be sent as
 *   { "entities": { "sessions": [...], "tasks": [...] } }
 * when a brand-new session or task appears, so the UI can show it before the
 * next event references it.
 *
 * ── Replay (HTTP GET, optional) ──────────────────────────────────────────
 * The replay URL template receives `{fromSeq}` and must return
 * `{ "events": ActivityEvent[] }` (or a bare array) with seq > fromSeq,
 * oldest first. Used after every reconnection to fill missed events.
 */

import type {
  ActivityEvent,
  ActivityType,
  FileChange,
  Project,
  Session,
  SessionStatus,
  Task,
  TaskSize,
  TaskStatus,
  ToolActivity,
} from '@/types/domain';
import type { EntityUpsert, Snapshot } from '@/types/provider';

export class ContractError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ContractError';
  }
}

export const EVENT_TYPES: readonly ActivityType[] = [
  'session_started',
  'session_ended',
  'session_disconnected',
  'session_reconnected',
  'task_planned',
  'task_started',
  'progress',
  'file_created',
  'file_modified',
  'file_deleted',
  'tool_activity',
  'error',
  'task_completed',
  'task_failed',
];
const TASK_STATUSES: readonly TaskStatus[] = ['planned', 'working', 'completed', 'failed'];
const TASK_SIZES: readonly TaskSize[] = ['small', 'large'];
const SESSION_STATUSES: readonly SessionStatus[] = ['active', 'idle', 'completed', 'disconnected'];
const FILE_KINDS: readonly FileChange['kind'][] = ['created', 'modified', 'deleted'];
const TOOL_KINDS: readonly ToolActivity['kind'][] = ['command', 'tool', 'edit', 'search', 'read', 'test'];

type Dict = Record<string, unknown>;

function isObject(v: unknown): v is Dict {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function req<T>(obj: Dict, key: string, check: (v: unknown) => v is T, where: string): T {
  const v = obj[key];
  if (!check(v)) {
    throw new ContractError(`${where}: expected ${key} to be ${describe(check)}`);
  }
  return v;
}

function opt<T>(obj: Dict, key: string, check: (v: unknown) => v is T): T | undefined {
  const v = obj[key];
  if (v === undefined || v === null) return undefined;
  return check(v) ? v : undefined;
}

function describe(check: (v: unknown) => boolean): string {
  const name = check.name;
  return name.replace(/^is/, '').toLowerCase() || 'valid';
}

const isString = (v: unknown): v is string => typeof v === 'string';
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const oneOf = <T extends string>(allowed: readonly T[]) => (v: unknown): v is T =>
  typeof v === 'string' && (allowed as readonly string[]).includes(v);

function arr(v: unknown, key: string): Dict[] {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new ContractError(`${key}: expected an array`);
  return v.map((item, i) => {
    if (!isObject(item)) throw new ContractError(`${key}[${i}]: expected an object`);
    return item;
  });
}

export function parseProject(raw: unknown, where = 'project'): Project {
  if (!isObject(raw)) throw new ContractError(`${where}: expected an object`);
  const color = opt(raw, 'color', isString) ?? '#ffb454';
  return {
    id: req(raw, 'id', isString, where),
    name: req(raw, 'name', isString, where),
    description: opt(raw, 'description', isString),
    color,
    repository: opt(raw, 'repository', isString),
    language: opt(raw, 'language', isString),
  };
}

export function parseSession(raw: unknown, where = 'session'): Session {
  if (!isObject(raw)) throw new ContractError(`${where}: expected an object`);
  const inventoryRaw = opt(raw, 'inventory', isObject);
  return {
    id: req(raw, 'id', isString, where),
    projectId: req(raw, 'projectId', isString, where),
    name: req(raw, 'name', isString, where),
    agentName: opt(raw, 'agentName', isString) ?? 'Unknown agent',
    agentModel: opt(raw, 'agentModel', isString),
    status: opt(raw, 'status', oneOf(SESSION_STATUSES)) ?? 'idle',
    startedAt: req(raw, 'startedAt', isNumber, where),
    endedAt: opt(raw, 'endedAt', isNumber),
    lastEventAt: opt(raw, 'lastEventAt', isNumber),
    inventory:
      inventoryRaw && isNumber(inventoryRaw.files)
        ? { files: inventoryRaw.files, directories: isNumber(inventoryRaw.directories) ? inventoryRaw.directories : 0 }
        : undefined,
    summary: opt(raw, 'summary', isString),
  };
}

export function parseTask(raw: unknown, where = 'task'): Task {
  if (!isObject(raw)) throw new ContractError(`${where}: expected an object`);
  const errors = arr(raw.errors, `${where}.errors`).map((e, i) => ({
    id: opt(e, 'id', isString) ?? `${where}-err-${i}`,
    at: req(e, 'at', isNumber, `${where}.errors[${i}]`),
    message: req(e, 'message', isString, `${where}.errors[${i}]`),
    detail: opt(e, 'detail', isString),
  }));
  return {
    id: req(raw, 'id', isString, where),
    sessionId: req(raw, 'sessionId', isString, where),
    projectId: req(raw, 'projectId', isString, where),
    title: req(raw, 'title', isString, where),
    description: opt(raw, 'description', isString),
    status: opt(raw, 'status', oneOf(TASK_STATUSES)) ?? 'planned',
    size: opt(raw, 'size', oneOf(TASK_SIZES)) ?? 'small',
    startedAt: opt(raw, 'startedAt', isNumber),
    completedAt: opt(raw, 'completedAt', isNumber),
    summary: opt(raw, 'summary', isString),
    errors,
    progress: opt(raw, 'progress', isNumber),
  };
}

export function parseFileChange(raw: unknown, where = 'fileChange'): FileChange {
  if (!isObject(raw)) throw new ContractError(`${where}: expected an object`);
  const id = opt(raw, 'id', isString) ?? `fch-${req(raw, 'path', isString, where)}-${req(raw, 'at', isNumber, where)}`;
  return {
    id,
    sessionId: req(raw, 'sessionId', isString, where),
    projectId: opt(raw, 'projectId', isString) ?? '',
    taskId: opt(raw, 'taskId', isString),
    path: req(raw, 'path', isString, where),
    kind: opt(raw, 'kind', oneOf(FILE_KINDS)) ?? 'modified',
    at: req(raw, 'at', isNumber, where),
    insertions: opt(raw, 'insertions', isNumber),
    deletions: opt(raw, 'deletions', isNumber),
  };
}

export function parseToolActivity(raw: unknown, where = 'toolActivity'): ToolActivity {
  if (!isObject(raw)) throw new ContractError(`${where}: expected an object`);
  return {
    id: req(raw, 'id', isString, where),
    sessionId: req(raw, 'sessionId', isString, where),
    projectId: opt(raw, 'projectId', isString) ?? '',
    taskId: opt(raw, 'taskId', isString),
    at: req(raw, 'at', isNumber, where),
    kind: opt(raw, 'kind', oneOf(TOOL_KINDS)) ?? 'tool',
    label: req(raw, 'label', isString, where),
    detail: opt(raw, 'detail', isString),
    exitCode: opt(raw, 'exitCode', isNumber),
  };
}

export function parseEvent(raw: unknown, where = 'event'): ActivityEvent {
  if (!isObject(raw)) throw new ContractError(`${where}: expected an object`);
  const seq = req(raw, 'seq', isNumber, where);
  const metaRaw = opt(raw, 'meta', isObject);
  const meta: ActivityEvent['meta'] = {};
  if (metaRaw) {
    for (const [k, v] of Object.entries(metaRaw)) {
      if (v === null || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') meta[k] = v;
    }
  }
  return {
    id: opt(raw, 'id', isString) ?? `evt-${seq}`,
    seq,
    at: req(raw, 'at', isNumber, where),
    type: req(raw, 'type', oneOf(EVENT_TYPES), where),
    projectId: opt(raw, 'projectId', isString),
    sessionId: opt(raw, 'sessionId', isString),
    taskId: opt(raw, 'taskId', isString),
    message: opt(raw, 'message', isString) ?? '',
    meta: Object.keys(meta).length ? meta : undefined,
  };
}

/** Validate a snapshot payload. Throws `ContractError` with a precise path. */
export function parseSnapshot(raw: unknown): Snapshot {
  if (!isObject(raw)) throw new ContractError('snapshot: expected an object');
  return {
    mode: 'live',
    generatedAt: opt(raw, 'generatedAt', isNumber) ?? Date.now(),
    lastSeq: opt(raw, 'lastSeq', isNumber) ?? null,
    projects: arr(raw.projects, 'projects').map((p, i) => parseProject(p, `projects[${i}]`)),
    sessions: arr(raw.sessions, 'sessions').map((s, i) => parseSession(s, `sessions[${i}]`)),
    tasks: arr(raw.tasks, 'tasks').map((t, i) => parseTask(t, `tasks[${i}]`)),
    fileChanges: arr(raw.fileChanges, 'fileChanges').map((f, i) => parseFileChange(f, `fileChanges[${i}]`)),
    toolActivity: arr(raw.toolActivity, 'toolActivity').map((t, i) => parseToolActivity(t, `toolActivity[${i}]`)),
    events: arr(raw.events, 'events').map((e, i) => parseEvent(e, `events[${i}]`)),
  };
}

/**
 * A WebSocket message is either one event, an array of events, or an
 * entity upsert envelope `{ "entities": {...} }`.
 */
export type SocketMessage =
  | { kind: 'events'; events: ActivityEvent[] }
  | { kind: 'entities'; entities: EntityUpsert };

export function parseSocketMessage(raw: unknown): SocketMessage {
  if (Array.isArray(raw)) {
    return { kind: 'events', events: raw.map((e, i) => parseEvent(e, `message[${i}]`)) };
  }
  if (!isObject(raw)) throw new ContractError('message: expected an object or an array');
  if (raw.entities !== undefined) {
    const e = opt(raw, 'entities', isObject);
    if (!e) throw new ContractError('message.entities: expected an object');
    return {
      kind: 'entities',
      entities: {
        projects: arr(e.projects, 'entities.projects').map((p, i) => parseProject(p, `entities.projects[${i}]`)),
        sessions: arr(e.sessions, 'entities.sessions').map((s, i) => parseSession(s, `entities.sessions[${i}]`)),
        tasks: arr(e.tasks, 'entities.tasks').map((t, i) => parseTask(t, `entities.tasks[${i}]`)),
        fileChanges: arr(e.fileChanges, 'entities.fileChanges').map((f, i) => parseFileChange(f, `entities.fileChanges[${i}]`)),
        toolActivity: arr(e.toolActivity, 'entities.toolActivity').map((t, i) => parseToolActivity(t, `entities.toolActivity[${i}]`)),
      },
    };
  }
  if (raw.type !== undefined && typeof raw.type === 'string') {
    return { kind: 'events', events: [parseEvent(raw, 'message')] };
  }
  if (raw.events !== undefined) {
    return { kind: 'events', events: arr(raw.events, 'events').map((e, i) => parseEvent(e, `events[${i}]`)) };
  }
  throw new ContractError('message: not an event, an array of events or an entities envelope');
}

/** Replay responses may be `{ events: [...] }` or a bare array. */
export function parseReplay(raw: unknown): ActivityEvent[] {
  if (Array.isArray(raw)) return raw.map((e, i) => parseEvent(e, `replay[${i}]`));
  if (isObject(raw) && Array.isArray(raw.events)) {
    return arr(raw.events, 'replay.events').map((e, i) => parseEvent(e, `replay.events[${i}]`));
  }
  throw new ContractError('replay: expected an array or { events: [...] }');
}
