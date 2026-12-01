import { Rng, hashParts } from './random';
import { TAU, clamp } from './math';

/**
 * Globe layout: every session island sits on the surface of one water
 * sphere ("the globe"), spread out so coastlines never touch. Everything is
 * deterministic for the same set of sessions.
 */

export interface GlobePlacement {
  sessionId: string;
  /** Unit direction from the globe centre to the island centre (globe-local space). */
  dir: [number, number, number];
  /** Land radius of the island in world units (used for spacing). */
  radius: number;
  /** Rotation of the island about its own normal, radians — pure variety. */
  angle: number;
}

export interface GlobeLayout {
  /** Radius of the water sphere. */
  radius: number;
  placements: Map<string, GlobePlacement>;
}

export interface GlobeItem {
  sessionId: string;
  radius: number;
  /** Higher priority islands are placed facing the camera first. */
  priority: number;
}

export const GLOBE_MIN_RADIUS = 32;
export const GLOBE_MAX_RADIUS = 180;
/** Extra sea (arc length along the surface) between any two coastlines. */
export const ISLAND_MARGIN = 3;
/**
 * The globe is at least this many times the largest island. Islands are meant
 * to read as sizeable caps of the planet, not specks — 2.4 means the biggest
 * island spans roughly 50° of the globe.
 */
export const CURVITY_FACTOR = 2.4;
/** Radii are quantised so small data changes do not rebuild every island. */
export const RADIUS_STEP = 4;

const GOLDEN_ANGLE = TAU * 0.6180339887498949;

/**
 * Where the camera looks from (unit vector). Must match `CAMERA_DIRECTION`
 * in `lib/globe.ts`; kept here as plain numbers so layout code stays free of
 * three.js.
 */
export const CAMERA_DIRECTION: readonly [number, number, number] = (() => {
  const v = [0, 0.45, 1];
  const len = Math.hypot(v[0]!, v[1]!, v[2]!);
  return [v[0]! / len, v[1]! / len, v[2]! / len];
})();

export type Vec3 = [number, number, number];

export function dot(a: readonly number[], b: readonly number[]): number {
  return a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
}

export function length(v: readonly number[]): number {
  return Math.hypot(v[0]!, v[1]!, v[2]!);
}

export function normalize(v: readonly number[]): Vec3 {
  const len = length(v) || 1;
  return [v[0]! / len, v[1]! / len, v[2]! / len];
}

/** Angle between two unit vectors, radians. */
export function angleBetween(a: readonly number[], b: readonly number[]): number {
  return Math.acos(clamp(dot(a, b), -1, 1));
}

/** Evenly spread points on the unit sphere (golden spiral). */
export function fibonacciSphere(n: number): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const phi = i * GOLDEN_ANGLE;
    out.push([Math.cos(phi) * r, y, Math.sin(phi) * r]);
  }
  return out;
}

/**
 * Candidate directions (a dense golden spiral) used for farthest-point placement.
 */
function candidates(n: number): Vec3[] {
  return fibonacciSphere(Math.max(48, n * 3));
}

/**
 * Next direction for farthest-point sampling: the candidate closest to the
 * camera when nothing is placed yet, otherwise the one farthest (in angle)
 * from every direction already chosen.
 */
export function nextDirection(chosen: readonly Vec3[], n = chosen.length + 1): Vec3 {
  const pool = candidates(n);
  let best = pool[0]!;
  let bestScore = -Infinity;
  for (const c of pool) {
    let score: number;
    if (chosen.length === 0) {
      score = dot(c, CAMERA_DIRECTION);
    } else {
      score = Infinity;
      for (const k of chosen) score = Math.min(score, angleBetween(c, k));
    }
    if (score > bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

/** `n` well-spread directions, the first one facing the camera. */
export function spreadDirections(n: number): Vec3[] {
  const out: Vec3[] = [];
  for (let i = 0; i < n; i++) out.push(nextDirection(out, n));
  return out;
}

/**
 * Place islands on the globe.
 *
 * - Positions are sticky: directions in `existing` (assigned by a previous
 *   call) are kept for sessions that still exist, so a status change or a new
 *   session never moves an island. Unplaced sessions get the direction that
 *   is farthest from everything already placed (first one faces the camera;
 *   highest-priority sessions are placed first on the initial call).
 * - The globe radius is the smallest quantised radius that keeps every pair
 *   of coastlines `ISLAND_MARGIN` apart along the surface and is at least
 *   `CURVITY_FACTOR ×` the largest island.
 */
export function layoutGlobe(items: readonly GlobeItem[], existing?: ReadonlyMap<string, Vec3>): GlobeLayout {
  const placements = new Map<string, GlobePlacement>();
  const dirs = new Map<string, Vec3>();
  if (items.length === 0) return { radius: GLOBE_MIN_RADIUS, placements };

  const ordered = [...items].sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    if (b.radius !== a.radius) return b.radius - a.radius;
    return a.sessionId.localeCompare(b.sessionId);
  });

  // Keep previously assigned directions (same array objects, so callers can compare by identity).
  if (existing) {
    for (const item of ordered) {
      const dir = existing.get(item.sessionId);
      if (dir) dirs.set(item.sessionId, dir);
    }
  }
  const chosen = [...dirs.values()];
  for (const item of ordered) {
    if (dirs.has(item.sessionId)) continue;
    const next = nextDirection(chosen, items.length);
    dirs.set(item.sessionId, next);
    chosen.push(next);
  }

  let needed = GLOBE_MIN_RADIUS;
  let maxRadius = 0;
  for (let i = 0; i < ordered.length; i++) {
    const a = ordered[i]!;
    const da = dirs.get(a.sessionId)!;
    maxRadius = Math.max(maxRadius, a.radius);
    for (let j = i + 1; j < ordered.length; j++) {
      const b = ordered[j]!;
      const db = dirs.get(b.sessionId)!;
      const theta = Math.max(1e-3, angleBetween(da, db));
      needed = Math.max(needed, (a.radius + b.radius + ISLAND_MARGIN) / theta);
    }
  }
  needed = Math.max(needed, maxRadius * CURVITY_FACTOR, GLOBE_MIN_RADIUS);
  const radius = clamp(Math.ceil(needed / RADIUS_STEP) * RADIUS_STEP, GLOBE_MIN_RADIUS, GLOBE_MAX_RADIUS);

  for (const item of ordered) {
    const rng = new Rng(hashParts('globe', item.sessionId));
    placements.set(item.sessionId, {
      sessionId: item.sessionId,
      dir: dirs.get(item.sessionId)!,
      radius: item.radius,
      angle: rng.range(0, TAU),
    });
  }

  return { radius, placements };
}
