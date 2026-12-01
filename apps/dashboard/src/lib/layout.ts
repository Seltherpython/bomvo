import type { Task } from '@/types/domain';
import { LAND_THRESHOLD, IslandTerrain } from './terrain';
import { Rng } from './random';
import { TAU, clamp } from './math';

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

export interface BuildingPlacement {
  taskId: string;
  x: number;
  y: number;
  z: number;
  /** Rotation around Y; the building's front faces +Z in local space. */
  rotationY: number;
  /** Unit surface normal the building stands on (tilts it onto the globe). */
  normal: [number, number, number];
  /** Half footprint used for spacing. */
  footprint: number;
  /** Seeded silhouette variant index. */
  variant: number;
}

export interface RoadPath {
  kind: 'ring' | 'spine';
  width: number;
  points: Point3[];
}

export interface ScatterItem {
  x: number;
  y: number;
  z: number;
  rotationY: number;
  scale: number;
  variant: number;
  /** 0..1 tint selector. */
  tint: number;
}

export interface Dock {
  x: number;
  z: number;
  rotationY: number;
  length: number;
}

export interface Plaza {
  x: number;
  z: number;
  radius: number;
}

export interface IslandLayout {
  roads: RoadPath[];
  buildings: BuildingPlacement[];
  trees: ScatterItem[];
  bushes: ScatterItem[];
  rocks: ScatterItem[];
  flowers: ScatterItem[];
  lamps: ScatterItem[];
  dock: Dock | null;
  plaza: Plaza | null;
}

/** Half footprints for the two building classes. */
export const FOOTPRINT = { small: 0.62, large: 0.95 } as const;

const ROAD_WIDTH = 0.5;

/** Tiny uniform grid for "is anything near this point" queries. */
class SpatialGrid {
  private readonly cells = new Map<string, Array<{ x: number; z: number; r: number }>>();
  private readonly cell: number;

  constructor(cell = 2) {
    this.cell = cell;
  }

  private key(x: number, z: number): string {
    return `${Math.floor(x / this.cell)},${Math.floor(z / this.cell)}`;
  }

  insert(x: number, z: number, r = 0): void {
    const k = this.key(x, z);
    const list = this.cells.get(k);
    if (list) list.push({ x, z, r });
    else this.cells.set(k, [{ x, z, r }]);
  }

  /** True when any stored point is within `radius + its own radius`. */
  crowded(x: number, z: number, radius: number): boolean {
    const cx = Math.floor(x / this.cell);
    const cz = Math.floor(z / this.cell);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const list = this.cells.get(`${cx + i},${cz + j}`);
        if (!list) continue;
        for (const p of list) {
          const dx = p.x - x;
          const dz = p.z - z;
          const rr = radius + p.r;
          if (dx * dx + dz * dz < rr * rr) return true;
        }
      }
    }
    return false;
  }
}

function polylineLength(points: Array<{ x: number; z: number }>): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1] as { x: number; z: number };
    const b = points[i] as { x: number; z: number };
    len += Math.hypot(b.x - a.x, b.z - a.z);
  }
  return len;
}

/** Split a closed loop of samples into contiguous runs of walkable points. */
function splitArcs(
  samples: Array<{ x: number; z: number; ok: boolean }>,
  minPoints: number,
): Array<Array<{ x: number; z: number }>> {
  const n = samples.length;
  // Rotate so we start at a non-walkable sample (keeps wrap-around runs together).
  const start = samples.findIndex((s) => !s.ok);
  if (start === -1) return [[...samples.map(({ x, z }) => ({ x, z }))]];
  const rotated: typeof samples = [];
  for (let i = 0; i < n; i++) rotated.push(samples[(start + i) % n] as (typeof samples)[number]);

  const arcs: Array<Array<{ x: number; z: number }>> = [];
  let current: Array<{ x: number; z: number }> = [];
  for (const s of rotated) {
    if (s.ok) current.push({ x: s.x, z: s.z });
    else if (current.length) {
      arcs.push(current);
      current = [];
    }
  }
  if (current.length) arcs.push(current);
  return arcs.filter((a) => a.length >= minPoints);
}

function sampleRing(
  terrain: IslandTerrain,
  radius: number,
  phase: number,
): Array<{ x: number; z: number; ok: boolean }> {
  const n = Math.max(24, Math.round((TAU * radius) / 0.45));
  const out: Array<{ x: number; z: number; ok: boolean }> = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * TAU;
    const r = radius * (1 + 0.07 * Math.sin(t * 3 + phase) + 0.035 * Math.sin(t * 5 - phase * 2));
    const x = Math.cos(t) * r;
    const z = Math.sin(t) * r;
    const h = terrain.landHeightAt(x, z);
    const ok = h > LAND_THRESHOLD && terrain.slopeAt(x, z) < 0.7;
    out.push({ x, z, ok });
  }
  return out;
}

function toPath(terrain: IslandTerrain, pts: Array<{ x: number; z: number }>, kind: 'ring' | 'spine'): RoadPath {
  return {
    kind,
    width: ROAD_WIDTH,
    points: pts.map((p) => ({ x: p.x, y: terrain.heightAt(p.x, p.z) + 0.04, z: p.z })),
  };
}

/**
 * Lay out roads, buildings and vegetation for one island. Deterministic for
 * the same terrain, tasks and density.
 */
export function layoutIsland(
  terrain: IslandTerrain,
  tasks: readonly Task[],
  density = 1,
): IslandLayout {
  const spec = terrain.spec;
  const R = spec.radius;
  const rng = new Rng(`${spec.seed}:layout`);
  const phase = rng.range(0, TAU);

  const roads: RoadPath[] = [];
  const arcs: Array<Array<{ x: number; z: number }>> = [];

  const ringFractions = tasks.length > 7 ? [0.56, 0.31] : [0.5];
  for (const f of ringFractions) {
    const samples = sampleRing(terrain, R * f, phase + f * 2);
    const ringArcs = splitArcs(samples, 8);
    // Keep the longest two arcs per ring so the road network stays readable.
    ringArcs.sort((a, b) => polylineLength(b) - polylineLength(a));
    for (const arc of ringArcs.slice(0, 2)) {
      arcs.push(arc);
      roads.push(toPath(terrain, arc, 'ring'));
    }
  }

  // One or two spines from the main ring down to the beach.
  const spineCount = R > 6 ? rng.int(1, 2) : 1;
  let dock: Dock | null = null;
  for (let s = 0; s < spineCount; s++) {
    const angle = rng.range(0, TAU);
    const start = R * (ringFractions[0] as number) * 0.9;
    const pts: Array<{ x: number; z: number }> = [];
    let lastLand: { x: number; z: number } | null = null;
    let lastDir = { x: Math.cos(angle), z: Math.sin(angle) };
    for (let i = 0; i <= 14; i++) {
      const r = start + (i / 14) * (R * 1.05 - start);
      const wobble = Math.sin(i * 0.9 + s) * 0.12 * R * (i / 14);
      const x = Math.cos(angle) * r - Math.sin(angle) * wobble;
      const z = Math.sin(angle) * r + Math.cos(angle) * wobble;
      const h = terrain.landHeightAt(x, z);
      if (h > LAND_THRESHOLD - 0.02) {
        pts.push({ x, z });
        lastLand = { x, z };
      } else if (pts.length > 2) {
        lastDir = { x: x - (pts[pts.length - 1] as { x: number; z: number }).x, z: z - (pts[pts.length - 1] as { x: number; z: number }).z };
        break;
      } else {
        break;
      }
    }
    if (pts.length > 3) {
      arcs.push(pts);
      roads.push(toPath(terrain, pts, 'spine'));
      if (lastLand && !dock) {
        const len = Math.hypot(lastDir.x, lastDir.z) || 1;
        dock = {
          x: lastLand.x,
          z: lastLand.z,
          rotationY: Math.atan2(lastDir.x / len, lastDir.z / len),
          length: clamp(R * 0.28, 1.8, 4),
        };
      }
    }
  }

  // --- Buildings -----------------------------------------------------------
  const buildingGrid = new SpatialGrid(2);
  const roadGrid = new SpatialGrid(2);
  for (const arc of arcs) for (const p of arc) roadGrid.insert(p.x, p.z, ROAD_WIDTH);

  const buildings: BuildingPlacement[] = [];
  const ordered = [...tasks].sort((a, b) => {
    if (a.size !== b.size) return a.size === 'large' ? -1 : 1;
    return (a.startedAt ?? Infinity) - (b.startedAt ?? Infinity);
  });
  const remaining: Task[] = [];

  const tryPlace = (task: Task, x: number, z: number, dirX: number, dirZ: number, sideOffset: number): boolean => {
    const fp = task.size === 'large' ? FOOTPRINT.large : FOOTPRINT.small;
    const px = x + dirX * sideOffset;
    const pz = z + dirZ * sideOffset;
    if (!terrain.isBuildable(px, pz, task.size === 'large' ? 0.45 : 0.55)) return false;
    if (buildingGrid.crowded(px, pz, fp + 0.35)) return false;
    const rotationY = Math.atan2(-dirX, -dirZ) + rng.range(-0.08, 0.08);
    const placement: BuildingPlacement = {
      taskId: task.id,
      x: px,
      y: terrain.heightAt(px, pz) - 0.04,
      z: pz,
      rotationY,
      normal: terrain.normalAt(px, pz),
      footprint: fp,
      variant: rng.int(0, 2),
    };
    buildings.push(placement);
    buildingGrid.insert(px, pz, fp);
    return true;
  };

  for (const task of ordered) {
    const fp = task.size === 'large' ? FOOTPRINT.large : FOOTPRINT.small;
    let placed = false;
    const wanted = Math.floor(rng.range(0, arcs.length));
    for (let a = 0; a < arcs.length && !placed; a++) {
      const arc = arcs[(a + wanted) % arcs.length] as Array<{ x: number; z: number }>;
      const spacing = fp * 2 + 0.8;
      const total = polylineLength(arc);
      let cursor = rng.range(0.6, spacing);
      let side: 1 | -1 = rng.sign();
      while (cursor < total && !placed) {
        // Walk the polyline to find the point at `cursor`.
        let acc = 0;
        for (let i = 1; i < arc.length; i++) {
          const p0 = arc[i - 1] as { x: number; z: number };
          const p1 = arc[i] as { x: number; z: number };
          const segLen = Math.hypot(p1.x - p0.x, p1.z - p0.z);
          if (acc + segLen >= cursor) {
            const t = segLen > 0 ? (cursor - acc) / segLen : 0;
            const x = p0.x + (p1.x - p0.x) * t;
            const z = p0.z + (p1.z - p0.z) * t;
            const tx = (p1.x - p0.x) / (segLen || 1);
            const tz = (p1.z - p0.z) / (segLen || 1);
            const nx = -tz;
            const nz = tx;
            const offset = ROAD_WIDTH / 2 + fp + 0.3;
            if (tryPlace(task, x, z, nx, nz, side * offset)) placed = true;
            else if (tryPlace(task, x, z, nx, nz, -side * offset)) placed = true;
            break;
          }
          acc += segLen;
        }
        cursor += spacing;
        side = side === 1 ? -1 : 1;
      }
    }
    if (!placed) remaining.push(task);
  }

  // Scatter whatever did not fit along the roads onto free land.
  for (const task of remaining) {
    const fp = task.size === 'large' ? FOOTPRINT.large : FOOTPRINT.small;
    for (let attempt = 0; attempt < 300; attempt++) {
      const r = Math.sqrt(rng.next()) * R * 0.82;
      const t = rng.range(0, TAU);
      const x = Math.cos(t) * r;
      const z = Math.sin(t) * r;
      if (!terrain.isBuildable(x, z)) continue;
      if (buildingGrid.crowded(x, z, fp + 0.4)) continue;
      if (roadGrid.crowded(x, z, fp + 0.3)) continue;
      buildings.push({
        taskId: task.id,
        x,
        y: terrain.heightAt(x, z) - 0.04,
        z,
        rotationY: rng.range(0, TAU),
        normal: terrain.normalAt(x, z),
        footprint: fp,
        variant: rng.int(0, 2),
      });
      buildingGrid.insert(x, z, fp);
      break;
    }
  }

  // --- Vegetation ----------------------------------------------------------
  // Estimate the land fraction so bigger islands get proportionally more life.
  let landSamples = 0;
  const probe = 240;
  for (let i = 0; i < probe; i++) {
    const r = Math.sqrt(rng.next()) * R;
    const t = rng.range(0, TAU);
    if (terrain.isLand(Math.cos(t) * r, Math.sin(t) * r)) landSamples++;
  }
  const landArea = Math.PI * R * R * (landSamples / probe);
  const treeTarget = clamp(Math.round(landArea * 0.07 * density), 5, 110);

  const vegGrid = new SpatialGrid(2);
  for (const b of buildings) vegGrid.insert(b.x, b.z, b.footprint + 0.5);
  for (const arc of arcs) for (const p of arc) vegGrid.insert(p.x, p.z, 0.6);
  if (dock) vegGrid.insert(dock.x, dock.z, 1.2);

  const scatter = (
    count: number,
    minSpacing: number,
    minH: number,
    maxSlope: number,
    scaleRange: [number, number],
  ): ScatterItem[] => {
    const items: ScatterItem[] = [];
    const own = new SpatialGrid(2);
    let attempts = 0;
    const maxAttempts = count * 12;
    while (items.length < count && attempts < maxAttempts) {
      attempts++;
      const r = Math.sqrt(rng.next()) * R * 1.02;
      const t = rng.range(0, TAU);
      const x = Math.cos(t) * r;
      const z = Math.sin(t) * r;
      const h = terrain.landHeightAt(x, z);
      if (h < minH || h > spec.heightScale * 0.95) continue;
      if (terrain.slopeAt(x, z) > maxSlope) continue;
      if (vegGrid.crowded(x, z, minSpacing) || own.crowded(x, z, minSpacing)) continue;
      const item: ScatterItem = {
        x,
        y: terrain.heightAt(x, z),
        z,
        rotationY: rng.range(0, TAU),
        scale: rng.range(scaleRange[0], scaleRange[1]),
        variant: rng.int(0, 2),
        tint: rng.next(),
      };
      items.push(item);
      own.insert(x, z, minSpacing);
    }
    return items;
  };

  const trees = scatter(treeTarget, 0.7, 0.3, 0.85, [0.8, 1.35]);
  const bushes = scatter(Math.round(treeTarget * 0.8), 0.45, 0.26, 0.9, [0.6, 1.1]);
  const rocks = scatter(Math.round(treeTarget * 0.3), 0.6, 0.05, 1.4, [0.5, 1.3]);
  const flowers = scatter(Math.round(treeTarget * 1.4), 0.25, 0.3, 0.8, [0.7, 1.2]);

  // Lamps along the longest arc.
  const lamps: ScatterItem[] = [];
  const longest = [...arcs].sort((a, b) => polylineLength(b) - polylineLength(a))[0];
  if (longest && longest.length > 4) {
    const total = polylineLength(longest);
    const step = 4.2;
    for (let d = 1.5; d < total - 1; d += step) {
      let acc = 0;
      for (let i = 1; i < longest.length; i++) {
        const p0 = longest[i - 1] as { x: number; z: number };
        const p1 = longest[i] as { x: number; z: number };
        const segLen = Math.hypot(p1.x - p0.x, p1.z - p0.z);
        if (acc + segLen >= d) {
          const t = segLen > 0 ? (d - acc) / segLen : 0;
          const x = p0.x + (p1.x - p0.x) * t;
          const z = p0.z + (p1.z - p0.z) * t;
          // Push the lamp toward the island centre so it lines the inner edge.
          const len = Math.hypot(x, z) || 1;
          const lx = x - (x / len) * (ROAD_WIDTH / 2 + 0.18);
          const lz = z - (z / len) * (ROAD_WIDTH / 2 + 0.18);
          if (terrain.landHeightAt(lx, lz) > LAND_THRESHOLD) {
            lamps.push({
              x: lx,
              y: terrain.heightAt(lx, lz),
              z: lz,
              rotationY: Math.atan2(x, z),
              scale: 1,
              variant: 0,
              tint: 0,
            });
          }
          break;
        }
        acc += segLen;
      }
    }
  }

  const plaza: Plaza | null =
    tasks.length >= 4 && terrain.isBuildable(0, 0, 0.8) && !buildingGrid.crowded(0, 0, 0.9)
      ? { x: 0, z: 0, radius: clamp(R * 0.12, 0.9, 1.8) }
      : null;

  return { roads, buildings, trees, bushes, rocks, flowers, lamps, dock, plaza };
}
