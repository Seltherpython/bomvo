/**
 * Bomvo domain model.
 *
 * These types describe what the dashboard understands about the universe.
 * They are the frontend's own vocabulary; the live provider is responsible
 * for mapping whatever the backend sends into these shapes (see
 * `src/providers/live/contracts.ts`).
 */

export type SessionStatus = 'active' | 'idle' | 'completed' | 'disconnected';

export type TaskStatus = 'planned' | 'working' | 'completed' | 'failed';

/** Small tasks become houses, large tasks become office buildings. */
export type TaskSize = 'small' | 'large';

export type FileChangeKind = 'created' | 'modified' | 'deleted';

export type ActivityType =
  | 'session_started'
  | 'session_ended'
  | 'session_disconnected'
  | 'session_reconnected'
  | 'task_planned'
  | 'task_started'
  | 'progress'
  | 'file_created'
  | 'file_modified'
  | 'file_deleted'
  | 'tool_activity'
  | 'error'
  | 'task_completed'
  | 'task_failed';

export type ToolActivityKind = 'command' | 'tool' | 'edit' | 'search' | 'read' | 'test';

export interface Project {
  id: string;
  name: string;
  /** Short, human-written description of the repository. */
  description?: string;
  /** Accent colour used for labels, roofs and selection rings (hex). */
  color: string;
  repository?: string;
  /** Primary language, when the provider reports it. */
  language?: string;
}

/**
 * File inventory of the project at the moment the session started. Only
 * present when the provider reports it; islands use it to size their land.
 */
export interface SessionInventory {
  files: number;
  directories: number;
}

export interface Session {
  id: string;
  projectId: string;
  name: string;
  /** Name of the AI coding agent that runs the session, e.g. "Claude Code". */
  agentName: string;
  agentModel?: string;
  status: SessionStatus;
  /** Epoch milliseconds. */
  startedAt: number;
  endedAt?: number;
  lastEventAt?: number;
  inventory?: SessionInventory;
  summary?: string;
}

export interface TaskError {
  id: string;
  at: number;
  message: string;
  detail?: string;
}

export interface Task {
  id: string;
  sessionId: string;
  projectId: string;
  title: string;
  description?: string;
  status: TaskStatus;
  size: TaskSize;
  startedAt?: number;
  completedAt?: number;
  /** Agent-written summary of what was done, when the provider reports one. */
  summary?: string;
  errors: TaskError[];
  /** Optional 0..1 progress hint reported by the provider. */
  progress?: number;
}

export interface FileChange {
  id: string;
  sessionId: string;
  projectId: string;
  taskId?: string;
  path: string;
  kind: FileChangeKind;
  at: number;
  insertions?: number;
  deletions?: number;
}

/** A tool call or shell command the agent reported. Never inferred. */
export interface ToolActivity {
  id: string;
  sessionId: string;
  projectId: string;
  taskId?: string;
  at: number;
  kind: ToolActivityKind;
  /** Short label, e.g. the command line or tool name. */
  label: string;
  detail?: string;
  exitCode?: number;
}

export type ActivityMetaValue = string | number | boolean | null;

export interface ActivityEvent {
  id: string;
  /** Monotonic sequence number used for ordering, replay and de-duplication. */
  seq: number;
  /** Epoch milliseconds. */
  at: number;
  type: ActivityType;
  projectId?: string;
  sessionId?: string;
  taskId?: string;
  message: string;
  meta?: Record<string, ActivityMetaValue>;
}

/** Which palette of terrain, vegetation and architecture an island uses. */
export type Biome = 'meadow' | 'autumn' | 'pine' | 'tropical' | 'sakura' | 'tundra';
