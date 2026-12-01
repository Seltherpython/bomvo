import * as THREE from 'three';
import type { FileChange, Project, Session, Task } from '@/types/domain';
import { deriveIslandSpec, type IslandSpec } from '@/lib/island';
import { IslandTerrain } from '@/lib/terrain';
import { layoutIsland, type IslandLayout } from '@/lib/layout';
import type { GlobePlacement } from '@/lib/universe';

/** The expensive, shape-defining part of an island (cached per session). */
export interface IslandCore {
  spec: IslandSpec;
  terrain: IslandTerrain;
  layout: IslandLayout;
}

export interface IslandModel extends IslandCore {
  session: Session;
  project: Project;
  placement: GlobePlacement;
  /** Globe-local position of the island centre (on the water sphere). */
  center: [number, number, number];
  /**
   * Orientation in globe-local space: local +Y is the surface normal, spun
   * by `placement.angle` so neighbouring islands do not all face the same way.
   */
  quaternion: THREE.Quaternion;
}

/**
 * Everything that shapes an island: session identity, inventory, file-change
 * counts, the task list (ids, sizes, start order) and the globe curvature.
 * Status changes do not re-shape an island, so they are deliberately left out.
 */
export function islandSignature(
  session: Session,
  tasks: readonly Task[],
  changes: readonly FileChange[],
  density: number,
  curvature: number,
): string {
  const taskPart = tasks
    .map((t) => `${t.id}:${t.size}:${t.startedAt ?? ''}`)
    .sort()
    .join(',');
  let created = 0;
  let deleted = 0;
  for (const c of changes) {
    if (c.kind === 'created') created++;
    else if (c.kind === 'deleted') deleted++;
  }
  return `${session.id}|${session.projectId}|${session.inventory?.files ?? '-'}|${created}|${deleted}|${taskPart}|${density}|${curvature}`;
}

export function buildIslandCore(
  session: Session,
  tasks: readonly Task[],
  changes: readonly FileChange[],
  density: number,
  curvature = 0,
  spec?: IslandSpec,
): IslandCore {
  const finalSpec = spec ?? deriveIslandSpec({ session, tasks, fileChanges: changes });
  const terrain = new IslandTerrain(finalSpec, curvature);
  const layout = layoutIsland(terrain, tasks, density);
  return { spec: finalSpec, terrain, layout };
}

const UP = new THREE.Vector3(0, 1, 0);

/** Orientation of an island sitting on the globe at `placement`. */
export function islandQuaternion(placement: GlobePlacement): THREE.Quaternion {
  const normal = new THREE.Vector3(...placement.dir).normalize();
  const spin = new THREE.Quaternion().setFromAxisAngle(UP, placement.angle);
  return new THREE.Quaternion().setFromUnitVectors(UP, normal).multiply(spin);
}
