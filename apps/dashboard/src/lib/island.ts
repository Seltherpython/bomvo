import type { Biome, FileChange, Session, Task } from '@/types/domain';
import { clamp } from './math';
import { hashParts } from './random';
import { biomeForSeed } from './palette';

/**
 * Everything the world generator needs to know about one session island,
 * derived purely from session data. The derivation is deterministic: the same
 * session, tasks and file changes always yield the same spec.
 */
export interface IslandSpec {
  sessionId: string;
  projectId: string;
  seed: number;
  biome: Biome;
  /** Land radius in world units. */
  radius: number;
  /** Maximum terrain height in world units. */
  heightScale: number;
  baselineFiles: number | null;
  createdFiles: number;
  modifiedFiles: number;
  deletedFiles: number;
  taskCount: number;
  /** Rough "land score" before the square root — useful for debugging. */
  landScore: number;
}

export interface IslandInput {
  session: Session;
  tasks: readonly Task[];
  fileChanges: readonly FileChange[];
}

export const MIN_ISLAND_RADIUS = 3;
export const MAX_ISLAND_RADIUS = 18;

/**
 * Land grows with the project's existing inventory and with files the agent
 * created; it shrinks (a little) with deleted files. Modified files only
 * count as activity and never expand the island.
 */
export function deriveIslandSpec({ session, tasks, fileChanges }: IslandInput): IslandSpec {
  let created = 0;
  let modified = 0;
  let deleted = 0;
  for (const change of fileChanges) {
    if (change.kind === 'created') created++;
    else if (change.kind === 'modified') modified++;
    else deleted++;
  }

  const baseline = session.inventory?.files ?? null;
  const landScore =
    (baseline ?? 0) * 0.12 + created * 1.6 - deleted * 0.9 + tasks.length * 0.4;

  const fromLand = 3 + Math.sqrt(Math.max(0, landScore)) * 1.15;
  const fromTasks = 3 + Math.sqrt(tasks.length) * 1.1;
  const radius = clamp(Math.max(fromLand, fromTasks), MIN_ISLAND_RADIUS, MAX_ISLAND_RADIUS);

  return {
    sessionId: session.id,
    projectId: session.projectId,
    // The seed ignores radius so an island keeps its shape when land grows.
    seed: hashParts('island', session.projectId, session.id),
    biome: biomeForSeed(hashParts('biome', session.projectId, session.id)),
    radius: Math.round(radius * 100) / 100,
    heightScale: Math.round(clamp(0.8 + radius * 0.12, 0.9, 2.8) * 100) / 100,
    baselineFiles: baseline,
    createdFiles: created,
    modifiedFiles: modified,
    deletedFiles: deleted,
    taskCount: tasks.length,
    landScore: Math.round(landScore * 100) / 100,
  };
}
