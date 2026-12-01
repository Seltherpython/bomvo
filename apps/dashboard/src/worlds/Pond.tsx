import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { IslandTerrain } from '@/lib/terrain';
import type { IslandLayout } from '@/lib/layout';
import { box, mergeParts } from '@/lib/geo';

/** Decorative pond, placed only where it does not cover paths or buildings. */
export function Pond({ terrain, layout }: { terrain: IslandTerrain; layout: IslandLayout }) {
  const result = useMemo(() => {
    const R = terrain.spec.radius;
    if (R < 5) return null;
    const radius = Math.min(0.85, R * 0.075);
    for (let i = 0; i < 36; i++) {
      const a = (i * 2.399963 + (terrain.spec.seed % 100) * 0.0628);
      const r = R * (0.48 + (i % 3) * 0.07);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r * 0.86;
      if (!terrain.isBuildable(x, z, 0.35)) continue;
      if (layout.buildings.some((b) => Math.hypot(b.x - x, b.z - z) < b.footprint + radius + 0.7)) continue;
      if (layout.trees.some((t) => Math.hypot(t.x - x, t.z - z) < radius + t.scale * 0.45)) continue;
      if (layout.roads.some((road) => road.points.some((p) => Math.hypot(p.x - x, p.z - z) < radius + road.width + 0.5))) continue;
      let safe = true;
      for (let k = 0; k < 12; k++) {
        const angle = k * Math.PI / 6;
        if (!terrain.isLand(x + Math.cos(angle) * radius, z + Math.sin(angle) * radius)) safe = false;
      }
      if (!safe) continue;
      const conform = (g: THREE.BufferGeometry, offset: number) => {
        g.rotateX(-Math.PI / 2);
        const pos = g.getAttribute('position') as THREE.BufferAttribute;
        for (let j = 0; j < pos.count; j++) {
          const px = pos.getX(j) + x, pz = pos.getZ(j) + z;
          pos.setXYZ(j, px, terrain.heightAt(px, pz) + offset, pz);
        }
        g.computeVertexNormals();
        g.computeBoundingSphere();
        return g;
      };
      // Short plank jetty sits within the reserved pond footprint.
      const planks: THREE.BufferGeometry[] = [];
      const boardX = x + radius * 0.52;
      for (let n = -3; n <= 3; n++) {
        const pz = z + n * radius * 0.15;
        planks.push(box(radius * 0.35, 0.045, radius * 0.13, n % 2 ? '#9c7c57' : '#806344', {
          position: [boardX, terrain.heightAt(boardX, pz) + 0.15, pz],
        }));
      }
      const boardwalk = mergeParts(planks);
      return {
        boardwalk,
        rim: conform(new THREE.CircleGeometry(radius, 24), 0.075),
        water: conform(new THREE.CircleGeometry(radius * 0.83, 24), 0.095),
      };
    }
    return null;
  }, [terrain, layout]);
  useEffect(() => () => { result?.rim.dispose(); result?.water.dispose(); result?.boardwalk?.dispose(); }, [result]);
  if (!result) return null;
  return <group>
    <mesh geometry={result.rim}><meshStandardMaterial color="#394e34" roughness={1} /></mesh>
    <mesh geometry={result.water}><meshStandardMaterial color="#50664b" roughness={1} /></mesh>
    {result.boardwalk && <mesh geometry={result.boardwalk}><meshStandardMaterial vertexColors roughness={1} /></mesh>}
  </group>;
}
