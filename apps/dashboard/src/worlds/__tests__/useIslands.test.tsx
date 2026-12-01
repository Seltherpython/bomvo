import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import * as THREE from 'three';
import { dataActions, useDataStore } from '@/stores/useDataStore';
import { buildMockUniverse } from '@/data/mock/build';
import { CAMERA_DIRECTION, GLOBE_MAX_RADIUS, GLOBE_MIN_RADIUS, angleBetween, dot, ISLAND_MARGIN } from '@/lib/universe';
import { useIslands } from '../useIslands';

const NOW = 1_760_000_000_000;

function seed() {
  const u = buildMockUniverse(NOW);
  act(() => {
    dataActions.reset('demo');
    dataActions.applySnapshot({ ...u, mode: 'demo', generatedAt: NOW });
  });
  return u;
}

describe('useIslands (globe)', () => {
  beforeEach(() => {
    seed();
  });

  it('puts every session on one globe, each island standing upright where it sits', () => {
    const { result } = renderHook(() => useIslands('normal'));
    const { islands, radius, bySession } = result.current;
    const sessions = Object.values(useDataStore.getState().sessions);
    expect(islands).toHaveLength(sessions.length);
    expect(bySession.size).toBe(sessions.length);
    expect(radius).toBeGreaterThanOrEqual(GLOBE_MIN_RADIUS);
    expect(radius).toBeLessThanOrEqual(GLOBE_MAX_RADIUS);

    for (const island of islands) {
      // Centre lies on the water sphere in the direction of its placement.
      const centre = new THREE.Vector3(...island.center);
      expect(centre.length()).toBeCloseTo(radius, 6);
      expect(centre.clone().normalize().distanceTo(new THREE.Vector3(...island.placement.dir))).toBeLessThan(1e-6);
      // Local up (+Y) is the surface normal, so the island stands on the globe.
      const up = new THREE.Vector3(0, 1, 0).applyQuaternion(island.quaternion);
      expect(up.distanceTo(new THREE.Vector3(...island.placement.dir))).toBeLessThan(1e-6);
      // Terrain was bent onto this globe.
      expect(island.terrain.curvature).toBe(radius);
      expect(island.layout.buildings.length).toBeGreaterThan(0);
    }

    // No two coastlines touch; the most important island faces the camera.
    for (let i = 0; i < islands.length; i++) {
      for (let j = i + 1; j < islands.length; j++) {
        const a = islands[i]!;
        const b = islands[j]!;
        const arc = angleBetween(a.placement.dir, b.placement.dir) * radius;
        expect(arc).toBeGreaterThanOrEqual(a.spec.radius + b.spec.radius + ISLAND_MARGIN - 1e-6);
      }
    }
    const facing = islands.map((i) => dot(i.placement.dir, CAMERA_DIRECTION));
    expect(Math.max(...facing)).toBeGreaterThan(0.95);
  });

  it('keeps islands where they are and reuses their terrain on status changes', () => {
    const { result, rerender } = renderHook(() => useIslands('normal'));
    const before = result.current;
    const active = before.islands.find((i) => i.session.status === 'active')!;

    act(() => {
      useDataStore.setState((s) => ({
        sessions: { ...s.sessions, [active.session.id]: { ...active.session, status: 'completed' as const } },
      }));
    });
    rerender();
    const after = result.current;
    expect(after.radius).toBe(before.radius);
    for (const island of after.islands) {
      const prev = before.bySession.get(island.session.id)!;
      expect(island.placement.dir).toBe(prev.placement.dir);
      expect(island.terrain).toBe(prev.terrain);
      expect(island.layout).toBe(prev.layout);
    }
    // The island whose session changed is a new model (new session object); others are identical.
    expect(after.bySession.get(active.session.id)!.session.status).toBe('completed');
    const untouched = after.islands.filter((i) => i.session.id !== active.session.id);
    for (const island of untouched) expect(island).toBe(before.bySession.get(island.session.id));
  });

  it('gives a newly reported session a free spot without moving the others', () => {
    const { result, rerender } = renderHook(() => useIslands('normal'));
    const before = result.current;
    const newSession = {
      id: 'ses-new',
      projectId: before.islands[0]!.project.id,
      name: 'Fresh session',
      agentName: 'Claude Code',
      status: 'active' as const,
      startedAt: NOW,
    };
    act(() => {
      useDataStore.setState((s) => ({ sessions: { ...s.sessions, [newSession.id]: newSession } }));
    });
    rerender();
    const after = result.current;
    expect(after.islands).toHaveLength(before.islands.length + 1);
    const added = after.bySession.get('ses-new')!;
    let nearest = Infinity;
    for (const island of after.islands) {
      if (island.session.id === 'ses-new') continue;
      const prev = before.bySession.get(island.session.id)!;
      expect(island.placement.dir).toBe(prev.placement.dir);
      nearest = Math.min(nearest, angleBetween(added.placement.dir, island.placement.dir));
    }
    expect(nearest).toBeGreaterThan(0.2);
  });
});
