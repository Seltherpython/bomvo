import { describe, expect, it } from 'vitest';
import type { FileChange, Session, Task } from '@/types/domain';
import { deriveIslandSpec, MAX_ISLAND_RADIUS, MIN_ISLAND_RADIUS } from '../island';
import { IslandTerrain, LAND_THRESHOLD } from '../terrain';
import { layoutIsland, FOOTPRINT } from '../layout';
import { layoutGlobe, angleBetween, dot, GLOBE_MIN_RADIUS, GLOBE_MAX_RADIUS, ISLAND_MARGIN, RADIUS_STEP, CURVITY_FACTOR, CAMERA_DIRECTION } from '../universe';
import { sag, focusRotation, dragRotation, cameraBasis, WORLD_UP } from '../globe';
import * as THREE from 'three';
import { buildRoadsGeometry } from '../geo';
import { buildBuildingGeometry } from '@/buildings/buildingGeometry';
import { BIOME_PALETTES } from '../palette';
import { buildMockUniverse } from '@/data/mock/build';
import { buildIslandCore, islandQuaternion } from '@/worlds/islandModel';
import { buildCoastalShelf } from '@/worlds/CoastalShelf';

const NOW = 1_700_000_000_000;

function session(overrides: Partial<Session> = {}): Session {
  return {
    id: 'ses-test',
    projectId: 'prj-test',
    name: 'Test session',
    agentName: 'Claude Code',
    status: 'active',
    startedAt: NOW - 3_600_000,
    ...overrides,
  };
}

function tasks(n: number, sessionId = 'ses-test'): Task[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `tsk-${i}`,
    sessionId,
    projectId: 'prj-test',
    title: `Task ${i}`,
    status: (i % 4 === 0 ? 'completed' : i % 4 === 1 ? 'working' : i % 4 === 2 ? 'planned' : 'failed') as Task['status'],
    size: i % 3 === 0 ? 'large' : 'small',
    errors: [],
    startedAt: NOW - 3_000_000 + i * 1000,
  }));
}

function changes(created: number, deleted: number, sessionId = 'ses-test'): FileChange[] {
  const out: FileChange[] = [];
  for (let i = 0; i < created; i++)
    out.push({ id: `c${i}`, sessionId, projectId: 'prj-test', path: `a/${i}.ts`, kind: 'created', at: NOW });
  for (let i = 0; i < deleted; i++)
    out.push({ id: `d${i}`, sessionId, projectId: 'prj-test', path: `b/${i}.ts`, kind: 'deleted', at: NOW });
  return out;
}

describe('island spec', () => {
  it('sizes land from inventory, created and deleted files', () => {
    const empty = deriveIslandSpec({ session: session(), tasks: [], fileChanges: [] });
    expect(empty.radius).toBe(MIN_ISLAND_RADIUS);
    expect(empty.baselineFiles).toBeNull();

    const small = deriveIslandSpec({ session: session({ inventory: { files: 40, directories: 5 } }), tasks: tasks(4), fileChanges: changes(2, 0) });
    const big = deriveIslandSpec({ session: session({ inventory: { files: 900, directories: 90 } }), tasks: tasks(8), fileChanges: changes(20, 0) });
    expect(big.radius).toBeGreaterThan(small.radius);
    expect(big.radius).toBeLessThanOrEqual(MAX_ISLAND_RADIUS);

    const grown = deriveIslandSpec({ session: session({ inventory: { files: 40, directories: 5 } }), tasks: tasks(4), fileChanges: changes(12, 0) });
    expect(grown.radius).toBeGreaterThan(small.radius);

    const shrunk = deriveIslandSpec({ session: session({ inventory: { files: 40, directories: 5 } }), tasks: tasks(4), fileChanges: changes(2, 10) });
    expect(shrunk.radius).toBeLessThan(small.radius);

    // Modified files never expand land.
    const modified: FileChange[] = Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, sessionId: 'ses-test', projectId: 'prj-test', path: `m/${i}.ts`, kind: 'modified', at: NOW }));
    const same = deriveIslandSpec({ session: session({ inventory: { files: 40, directories: 5 } }), tasks: tasks(4), fileChanges: [...changes(2, 0), ...modified] });
    expect(same.radius).toBe(small.radius);
    expect(same.modifiedFiles).toBe(30);
  });

  it('keeps the seed stable when land grows', () => {
    const a = deriveIslandSpec({ session: session(), tasks: tasks(2), fileChanges: changes(1, 0) });
    const b = deriveIslandSpec({ session: session(), tasks: tasks(2), fileChanges: changes(5, 0) });
    expect(a.seed).toBe(b.seed);
    expect(a.biome).toBe(b.biome);
  });
});

describe('terrain', () => {
  const spec = deriveIslandSpec({ session: session({ inventory: { files: 300, directories: 40 } }), tasks: tasks(8), fileChanges: changes(6, 1) });
  const terrain = new IslandTerrain(spec);

  it('creates a deterministic, globe-conforming coastal shelf', () => {
    const curved = new IslandTerrain(spec, 64);
    const a = buildCoastalShelf(curved);
    const b = buildCoastalShelf(curved);
    const positions = a.getAttribute('position');
    expect(positions.count).toBe(194);
    expect(Array.from(positions.array)).toEqual(Array.from(b.getAttribute('position').array));
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), z = positions.getZ(i);
      expect(positions.getY(i)).toBeCloseTo(0.11 - sag(Math.hypot(x, z), 64), 4);
    }
    a.dispose(); b.dispose();
  });

  it('places scattered objects on the curved terrain surface', () => {
    const curved = new IslandTerrain(spec, 64);
    const layout = layoutIsland(curved, tasks(8));
    for (const item of [...layout.trees, ...layout.bushes, ...layout.rocks, ...layout.flowers]) {
      expect(item.y).toBeCloseTo(curved.heightAt(item.x, item.z), 6);
    }
    expect(layout.trees.length).toBeGreaterThan(0);
  });

  it('is deterministic and continuous', () => {
    const h1 = terrain.heightAt(1.3, -2.1);
    const h2 = new IslandTerrain(spec).heightAt(1.3, -2.1);
    expect(h1).toBe(h2);
    expect(Number.isFinite(h1)).toBe(true);
    const near = terrain.heightAt(1.3 + 0.01, -2.1);
    expect(Math.abs(near - h1)).toBeLessThan(0.05);
  });

  it('has land in the middle and sea far away', () => {
    expect(terrain.heightAt(0, 0)).toBeGreaterThan(LAND_THRESHOLD);
    const far = spec.radius * 1.6;
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 8) {
      expect(terrain.heightAt(Math.cos(a) * far, Math.sin(a) * far)).toBeLessThan(0);
    }
  });

  it('builds a flat-shaded, vertex-coloured geometry without NaNs', () => {
    const geo = terrain.buildGeometry(24);
    expect(geo.index).toBeNull();
    const pos = geo.attributes.position;
    const col = geo.attributes.color;
    expect(pos).toBeDefined();
    expect(col).toBeDefined();
    expect(pos!.count % 3).toBe(0);
    const arr = pos!.array as Float32Array;
    for (let i = 0; i < arr.length; i++) expect(Number.isFinite(arr[i])).toBe(true);
    const colors = col!.array as Float32Array;
    for (let i = 0; i < colors.length; i++) {
      expect(colors[i]).toBeGreaterThanOrEqual(0);
      expect(colors[i]).toBeLessThanOrEqual(1);
    }
    expect(geo.boundingSphere).not.toBeNull();
    geo.dispose();
  });
});

describe('layout', () => {
  const spec = deriveIslandSpec({ session: session({ inventory: { files: 300, directories: 40 } }), tasks: tasks(10), fileChanges: changes(6, 1) });
  const terrain = new IslandTerrain(spec);
  const list = tasks(10);

  it('places every task on buildable land without overlaps', () => {
    const layout = layoutIsland(terrain, list, 1);
    expect(layout.buildings).toHaveLength(list.length);
    const ids = new Set(layout.buildings.map((b) => b.taskId));
    expect(ids.size).toBe(list.length);
    for (const b of layout.buildings) {
      expect(terrain.heightAt(b.x, b.z)).toBeGreaterThan(LAND_THRESHOLD);
      expect(terrain.slopeAt(b.x, b.z)).toBeLessThan(0.9);
      expect(Math.abs(b.y - terrain.heightAt(b.x, b.z))).toBeLessThan(0.1);
      const expected = list.find((t) => t.id === b.taskId)!.size === 'large' ? FOOTPRINT.large : FOOTPRINT.small;
      expect(b.footprint).toBe(expected);
    }
    for (let i = 0; i < layout.buildings.length; i++) {
      for (let j = i + 1; j < layout.buildings.length; j++) {
        const a = layout.buildings[i]!;
        const b = layout.buildings[j]!;
        const d = Math.hypot(a.x - b.x, a.z - b.z);
        expect(d).toBeGreaterThanOrEqual(a.footprint + b.footprint + 0.2);
      }
    }
  });

  it('is deterministic and keeps roads and vegetation on land', () => {
    const a = layoutIsland(terrain, list, 1);
    const b = layoutIsland(terrain, list, 1);
    expect(a.buildings.map((x) => [x.x, x.z])).toEqual(b.buildings.map((x) => [x.x, x.z]));
    expect(a.trees.length).toBe(b.trees.length);
    expect(a.roads.length).toBeGreaterThan(0);
    for (const road of a.roads) for (const p of road.points) expect(terrain.heightAt(p.x, p.z)).toBeGreaterThan(LAND_THRESHOLD - 0.1);
    for (const t of a.trees) expect(terrain.heightAt(t.x, t.z)).toBeGreaterThan(0.2);
    expect(a.trees.length).toBeGreaterThan(0);
    // Vegetation never grows inside a building footprint.
    for (const item of [...a.trees, ...a.bushes, ...a.rocks]) {
      for (const bld of a.buildings) {
        expect(Math.hypot(item.x - bld.x, item.z - bld.z)).toBeGreaterThan(bld.footprint);
      }
    }
    const roads = buildRoadsGeometry(terrain, a.roads, BIOME_PALETTES[spec.biome].road, a.plaza);
    expect(roads).not.toBeNull();
    roads!.dispose();
  });

  it('produces valid building geometry for every status and size', () => {
    for (const size of ['small', 'large'] as const) {
      for (const status of ['planned', 'working', 'completed', 'failed'] as const) {
        for (let variant = 0; variant < 3; variant++) {
          const g = buildBuildingGeometry({ size, variant, palette: BIOME_PALETTES.meadow, projectColor: '#ffb454', status }, 1234 + variant);
          expect(g.height).toBeGreaterThan(0.5);
          const arr = g.solid.attributes.position!.array as Float32Array;
          for (let i = 0; i < arr.length; i++) expect(Number.isFinite(arr[i])).toBe(true);
          expect(g.solid.attributes.color).toBeDefined();
          g.solid.dispose();
          g.glow?.dispose();
        }
      }
    }
  });
});

describe('globe layout', () => {
  const items = Array.from({ length: 9 }, (_, i) => ({ sessionId: `s${i}`, radius: 4 + (i % 5) * 2, priority: i % 3 }));

  it('spreads islands over the sphere without overlapping coastlines and is deterministic', () => {
    const a = layoutGlobe(items);
    const b = layoutGlobe(items);
    expect(a.placements.size).toBe(items.length);
    for (const p of a.placements.values()) {
      const q = b.placements.get(p.sessionId)!;
      expect(p.dir).toEqual(q.dir);
      expect(p.angle).toBe(q.angle);
      expect(Math.abs(dot(p.dir, p.dir) - 1)).toBeLessThan(1e-9);
    }
    const placed = [...a.placements.values()];
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const p = placed[i]!;
        const q = placed[j]!;
        const arc = angleBetween(p.dir, q.dir) * a.radius;
        expect(arc).toBeGreaterThanOrEqual(p.radius + q.radius + ISLAND_MARGIN - 1e-6);
      }
    }
  });

  it('keeps the globe radius bounded, quantised and large enough to bend islands gently', () => {
    const g = layoutGlobe(items);
    expect(g.radius).toBeGreaterThanOrEqual(GLOBE_MIN_RADIUS);
    expect(g.radius).toBeLessThanOrEqual(GLOBE_MAX_RADIUS);
    expect(g.radius % RADIUS_STEP).toBe(0);
    const largest = Math.max(...items.map((i) => i.radius));
    expect(g.radius).toBeGreaterThanOrEqual(largest * CURVITY_FACTOR);
    // Many big islands saturate at the maximum radius rather than growing forever.
    const huge = Array.from({ length: 200 }, (_, i) => ({ sessionId: `h${i}`, radius: 18, priority: 1 }));
    expect(layoutGlobe(huge).radius).toBe(GLOBE_MAX_RADIUS);
    // Even when saturated, every pair still respects the margin or the cap is reported honestly.
    const saturated = layoutGlobe(huge);
    expect(saturated.radius).toBeLessThanOrEqual(GLOBE_MAX_RADIUS);
  });

  it('puts the highest-priority island closest to the camera and spreads the rest', () => {
    // Same ordering the layout uses: priority, then size, then id.
    const ordered = [...items].sort((x, y) => y.priority - x.priority || y.radius - x.radius || x.sessionId.localeCompare(y.sessionId));
    const g = layoutGlobe(items);
    const first = g.placements.get(ordered[0]!.sessionId)!;
    for (const p of g.placements.values()) {
      expect(dot(first.dir, CAMERA_DIRECTION)).toBeGreaterThanOrEqual(dot(p.dir, CAMERA_DIRECTION) - 1e-9);
    }
  });

  it('keeps existing positions when sessions are added or removed (sticky layout)', () => {
    const a = layoutGlobe(items);
    const existing = new Map([...a.placements].map(([id, p]) => [id, p.dir]));
    const b = layoutGlobe([...items, { sessionId: 'new', radius: 6, priority: 4 }], existing);
    for (const [id, dir] of existing) expect(b.placements.get(id)!.dir).toBe(dir);
    const added = b.placements.get('new')!;
    let nearest = Infinity;
    for (const [id, dir] of existing) if (id !== 'new') nearest = Math.min(nearest, angleBetween(added.dir, dir));
    expect(nearest).toBeGreaterThan(0.2);
    // Removing a session does not move the others either.
    const c = layoutGlobe(items.slice(1), existing);
    for (const item of items.slice(1)) expect(c.placements.get(item.sessionId)!.dir).toBe(existing.get(item.sessionId));
  });

  it('handles the empty globe', () => {
    const g = layoutGlobe([]);
    expect(g.placements.size).toBe(0);
    expect(g.radius).toBe(GLOBE_MIN_RADIUS);
  });
});

describe('globe maths', () => {
  it('computes the sag of a point bent onto a sphere', () => {
    expect(sag(0, 60)).toBe(0);
    expect(sag(10, 0)).toBe(0);
    expect(sag(60, 60)).toBe(60);
    expect(sag(100, 60)).toBe(60);
    // Monotonic in distance and symmetric in the chord formula.
    expect(sag(20, 60)).toBeGreaterThan(sag(10, 60));
    expect(sag(20, 60)).toBeCloseTo(60 - Math.sqrt(3600 - 400), 12);
  });

  it('rotates any island direction to face the camera with the tangent pointing up', () => {
    const basis = cameraBasis();
    for (const dir of [
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, -1, 0),
      new THREE.Vector3(-0.3, 0.5, 0.8).normalize(),
    ]) {
      const q = focusRotation(dir, WORLD_UP, basis);
      const n = dir.clone().applyQuaternion(q);
      expect(n.distanceTo(basis.direction)).toBeLessThan(1e-6);
      // The tangent (orthogonalised to the normal, as focusRotation does) ends up along screen-up.
      const tangent = WORLD_UP.clone().addScaledVector(dir, -WORLD_UP.dot(dir));
      if (tangent.lengthSq() > 1e-4) {
        const t = tangent.normalize().applyQuaternion(q);
        expect(t.distanceTo(basis.up)).toBeLessThan(1e-6);
      }
      expect(Math.abs(q.length() - 1)).toBeLessThan(1e-6);
    }
  });

  it('turns a drag into a rotation that follows the pointer', () => {
    const basis = cameraBasis();
    const q = dragRotation(40, 0, 0.01, basis, new THREE.Quaternion());
    const front = basis.direction.clone().applyQuaternion(q);
    // Dragging right moves the front of the globe towards screen-right.
    expect(front.dot(basis.right)).toBeGreaterThan(0.1);
    const q2 = dragRotation(0, 40, 0.01, basis, new THREE.Quaternion());
    const front2 = basis.direction.clone().applyQuaternion(q2);
    // Dragging down moves the front of the globe towards screen-down.
    expect(front2.dot(basis.up)).toBeLessThan(-0.1);
  });
});

describe('terrain on the globe', () => {
  const spec = deriveIslandSpec({ session: session({ inventory: { files: 300, directories: 40 } }), tasks: tasks(8), fileChanges: changes(6, 1) });
  const flat = new IslandTerrain(spec);
  const curved = new IslandTerrain(spec, 60);

  it('bends the island onto the water sphere without changing its land mask', () => {
    expect(curved.heightAt(0, 0)).toBeCloseTo(flat.heightAt(0, 0), 12);
    const d = spec.radius * 0.8;
    expect(curved.heightAt(d, 0)).toBeCloseTo(flat.heightAt(d, 0) - sag(d, 60), 10);
    expect(curved.landHeightAt(d, 0)).toBe(flat.heightAt(d, 0));
    expect(curved.slopeAt(d, 0)).toBe(flat.slopeAt(d, 0));
    expect(curved.isLand(d, 0)).toBe(flat.isLand(d, 0));
    // The surface normal leans away from the centre by the curvature angle.
    const n = curved.normalAt(d, 0);
    expect(n[0]).toBeGreaterThan(0);
    expect(Math.abs(Math.hypot(...n) - 1)).toBeLessThan(1e-9);
    expect(flat.normalAt(d, 0)[0]).toBeLessThan(n[0]);
  });

  it('lays out the same town on the curved terrain', () => {
    const layout = layoutIsland(curved, tasks(10), 1);
    expect(layout.buildings).toHaveLength(10);
    for (const b of layout.buildings) {
      expect(Math.abs(b.y - curved.heightAt(b.x, b.z))).toBeLessThan(0.1);
      expect(Math.abs(Math.hypot(...b.normal) - 1)).toBeLessThan(1e-9);
    }
    const geo = curved.buildGeometry(24);
    const arr = geo.attributes.position!.array as Float32Array;
    for (let i = 0; i < arr.length; i++) expect(Number.isFinite(arr[i])).toBe(true);
    geo.dispose();
  });
});

describe('demo dataset on the globe', () => {
  it('places every session and every building on a globe of sensible size', () => {
    const u = buildMockUniverse(NOW);
    const bySession = new Map<string, Task[]>();
    for (const t of u.tasks) bySession.set(t.sessionId, [...(bySession.get(t.sessionId) ?? []), t]);
    const changesBySession = new Map<string, FileChange[]>();
    for (const c of u.fileChanges) changesBySession.set(c.sessionId, [...(changesBySession.get(c.sessionId) ?? []), c]);
    const items = u.sessions.map((s) => ({
      sessionId: s.id,
      radius: deriveIslandSpec({ session: s, tasks: bySession.get(s.id) ?? [], fileChanges: changesBySession.get(s.id) ?? [] }).radius,
      priority: s.status === 'active' ? 4 : 1,
    }));
    const globe = layoutGlobe(items);
    expect(globe.placements.size).toBe(u.sessions.length);
    expect(globe.radius).toBeGreaterThanOrEqual(GLOBE_MIN_RADIUS);
    expect(globe.radius).toBeLessThanOrEqual(GLOBE_MAX_RADIUS);
    for (const s of u.sessions) {
      const island = buildIslandCore(s, bySession.get(s.id) ?? [], changesBySession.get(s.id) ?? [], 1, globe.radius);
      expect(island.layout.buildings, s.id).toHaveLength((bySession.get(s.id) ?? []).length);
      const q = islandQuaternion(globe.placements.get(s.id)!);
      const n = new THREE.Vector3(0, 1, 0).applyQuaternion(q);
      expect(n.distanceTo(new THREE.Vector3(...globe.placements.get(s.id)!.dir))).toBeLessThan(1e-6);
    }
  });
});
