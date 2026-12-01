import { useMemo, useRef } from 'react';
import type { Project } from '@/types/domain';
import { useDataStore } from '@/stores/useDataStore';
import { layoutGlobe, type GlobeLayout, type GlobeItem, type Vec3 } from '@/lib/universe';
import { deriveIslandSpec } from '@/lib/island';
import { buildIslandCore, islandQuaternion, islandSignature, type IslandCore, type IslandModel } from './islandModel';
import type { VegetationDensity } from '@/stores/useSettingsStore';

const DENSITY: Record<VegetationDensity, number> = { sparse: 0.55, normal: 1, lush: 1.5 };

function priorityFor(status: string): number {
  switch (status) {
    case 'active':
      return 4;
    case 'idle':
      return 3;
    case 'disconnected':
      return 2;
    default:
      return 1;
  }
}

export interface IslandsModel {
  islands: IslandModel[];
  /** The water sphere every island sits on. */
  globe: GlobeLayout;
  radius: number;
  bySession: Map<string, IslandModel>;
}

const FALLBACK_PROJECT: Project = { id: 'unknown', name: 'Unknown project', color: '#ffb454' };

/**
 * Derives every island and the globe from the data store. Heavy work
 * (terrain fields, roads, building and vegetation placement) is cached per
 * session and only recomputed when the inputs that shape an island change —
 * including the globe radius, which bends the terrain.
 */
export function useIslands(density: VegetationDensity): IslandsModel {
  const sessions = useDataStore((s) => s.sessions);
  const projects = useDataStore((s) => s.projects);
  const tasks = useDataStore((s) => s.tasks);
  const fileChanges = useDataStore((s) => s.fileChanges);
  const cache = useRef(new Map<string, { signature: string; core: IslandCore }>());
  const composed = useRef(new Map<string, IslandModel>());
  // Sticky globe positions: assigned once per session, never reshuffled.
  const assignedDirs = useRef<Map<string, Vec3>>(new Map());
  const layoutKey = useRef('');
  const layoutRef = useRef<GlobeLayout | null>(null);

  return useMemo(() => {
    const densityFactor = DENSITY[density];

    const tasksBySession = new Map<string, Array<(typeof tasks)[string]>>();
    for (const task of Object.values(tasks)) {
      const list = tasksBySession.get(task.sessionId);
      if (list) list.push(task);
      else tasksBySession.set(task.sessionId, [task]);
    }
    const changesBySession = new Map<string, Array<(typeof fileChanges)[string]>>();
    for (const change of Object.values(fileChanges)) {
      const list = changesBySession.get(change.sessionId);
      if (list) list.push(change);
      else changesBySession.set(change.sessionId, [change]);
    }

    // 1. Cheap specs first, so the globe can be sized before any terrain exists.
    const specs = new Map<string, ReturnType<typeof deriveIslandSpec>>();
    const items: GlobeItem[] = [];
    const sessionList = Object.values(sessions);
    for (const session of sessionList) {
      const spec = deriveIslandSpec({ session, tasks: tasksBySession.get(session.id) ?? [], fileChanges: changesBySession.get(session.id) ?? [] });
      specs.set(session.id, spec);
      items.push({ sessionId: session.id, radius: spec.radius, priority: priorityFor(session.status) });
    }

    // 2. Lay the islands out on the sphere (reuse the previous layout object
    //    when the set of islands is unchanged, so island models stay stable).
    const key = [...items]
      .sort((a, b) => a.sessionId.localeCompare(b.sessionId))
      .map((i) => `${i.sessionId}:${i.radius}`)
      .join('|');
    let globe: GlobeLayout;
    if (layoutRef.current && layoutKey.current === key) {
      globe = layoutRef.current;
    } else {
      globe = layoutGlobe(items, assignedDirs.current);
      layoutRef.current = globe;
      layoutKey.current = key;
      assignedDirs.current = new Map([...globe.placements].map(([id, p]) => [id, p.dir]));
    }
    const radius = globe.radius;

    // 3. Build (or reuse) each island bent onto the globe.
    const islands: IslandModel[] = [];
    for (const session of sessionList) {
      const placement = globe.placements.get(session.id);
      if (!placement) continue;
      const sessionTasks = tasksBySession.get(session.id) ?? [];
      const sessionChanges = changesBySession.get(session.id) ?? [];
      const signature = islandSignature(session, sessionTasks, sessionChanges, densityFactor, radius);
      let cached = cache.current.get(session.id);
      if (!cached || cached.signature !== signature) {
        cached = {
          signature,
          core: buildIslandCore(session, sessionTasks, sessionChanges, densityFactor, radius, specs.get(session.id)),
        };
        cache.current.set(session.id, cached);
      }
      const project = projects[session.projectId] ?? FALLBACK_PROJECT;
      const prev = composed.current.get(session.id);
      // Reuse the previous model object when nothing Planet reads changed, so
      // React.memo skips re-rendering islands that did not move.
      if (
        prev &&
        prev.session === session &&
        prev.project === project &&
        prev.terrain === cached.core.terrain &&
        prev.layout === cached.core.layout &&
        prev.placement.dir === placement.dir &&
        prev.placement.angle === placement.angle
      ) {
        islands.push(prev);
        continue;
      }
      const model: IslandModel = {
        ...cached.core,
        session,
        project,
        placement,
        center: [placement.dir[0] * radius, placement.dir[1] * radius, placement.dir[2] * radius],
        quaternion: islandQuaternion(placement),
      };
      composed.current.set(session.id, model);
      islands.push(model);
    }
    const live = new Set(sessionList.map((s) => s.id));
    for (const key of [...cache.current.keys()]) if (!live.has(key)) cache.current.delete(key);
    for (const key of [...composed.current.keys()]) if (!live.has(key)) composed.current.delete(key);

    return { islands, globe, radius, bySession: new Map(islands.map((i) => [i.session.id, i])) };
  }, [sessions, projects, tasks, fileChanges, density]);
}
