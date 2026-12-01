import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { sag } from '@/lib/globe';
import type { IslandTerrain } from '@/lib/terrain';
import { withIslandWash } from '@/scenes/islandWash';

/** An irregular, local moss-green water shelf, following the actual coast. */
export function buildCoastalShelf(terrain: IslandTerrain): THREE.BufferGeometry {
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const count = 96;
  for (let i = 0; i <= count; i++) {
    const a = i * Math.PI * 2 / count;
    const dx = Math.cos(a), dz = Math.sin(a) * 0.86;
    // Find the zero-height coastline, allowing for irregular seeded shores.
    let lo = 0, hi = terrain.spec.radius * 1.25;
    for (let j = 0; j < 16; j++) {
      const mid = (lo + hi) / 2;
      if (terrain.landHeightAt(dx * mid, dz * mid) > 0.03) lo = mid;
      else hi = mid;
    }
    const waviness = 1 + 0.035 * Math.sin(a * 7 + terrain.spec.seed % 13);
    for (const [r, color] of [[lo * 0.96, '#50664b'], [lo * 1.17 * waviness, '#394e34']] as const) {
      const x = dx * r, z = dz * r;
      const y = 0.11 - (terrain.curvature > 0 ? sag(Math.hypot(x, z), terrain.curvature) : 0);
      vertices.push(x, y, z);
      const c = new THREE.Color(color);
      colors.push(c.r, c.g, c.b);
    }
    if (i < count) {
      const p = i * 2;
      indices.push(p, p + 2, p + 1, p + 1, p + 2, p + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  return geometry;
}

export function CoastalShelf({ terrain }: { terrain: IslandTerrain }) {
  const geometry = useMemo(() => buildCoastalShelf(terrain), [terrain]);
  const material = useMemo(() => withIslandWash(new THREE.MeshStandardMaterial({
    vertexColors: true, transparent: true, opacity: 0.88, roughness: 1,
    depthWrite: false, side: THREE.DoubleSide,
  })), []);
  useEffect(() => () => { geometry.dispose(); material.dispose(); }, [geometry, material]);
  return <mesh geometry={geometry} material={material} raycast={() => {}} />;
}
