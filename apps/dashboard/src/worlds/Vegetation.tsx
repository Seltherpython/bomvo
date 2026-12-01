import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ScatterItem } from '@/lib/layout';
import type { BiomePalette } from '@/lib/palette';
import type { SharedMaterials } from '@/scenes/materials';
import { scatterGeometries } from './scatterGeometry';

interface InstancedScatterProps {
  items: readonly ScatterItem[];
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  /** When given, each instance is tinted with colors[floor(item.tint * len)]. */
  colors?: readonly string[];
  yOffset?: number;
  castShadow?: boolean;
}

/** One InstancedMesh for a list of scatter items — one draw call. */
export function InstancedScatter({ items, geometry, material, colors, yOffset = 0, castShadow = true }: InstancedScatterProps) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(geometry, material, Math.max(1, items.length));
    m.count = items.length;
    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    items.forEach((item, i) => {
      dummy.position.set(item.x, item.y + yOffset, item.z);
      dummy.rotation.set(0, item.rotationY, 0);
      dummy.scale.setScalar(item.scale);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
      if (colors && colors.length) {
        const idx = Math.min(colors.length - 1, Math.floor(item.tint * colors.length));
        color.set(colors[idx] as string);
        m.setColorAt(i, color);
      }
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    return m;
  }, [items, geometry, material, colors]);

  useEffect(() => () => mesh.dispose(), [mesh]);

  if (items.length === 0) return null;
  return <primitive object={mesh} castShadow={castShadow} receiveShadow />;
}

interface VegetationProps {
  trees: readonly ScatterItem[];
  bushes: readonly ScatterItem[];
  rocks: readonly ScatterItem[];
  flowers: readonly ScatterItem[];
  palette: BiomePalette;
  materials: SharedMaterials;
}

/** Trees, bushes, rocks and flowers for one island, all instanced. */
export function Vegetation({ trees, bushes, rocks, flowers, palette, materials }: VegetationProps) {
  const geos = scatterGeometries();

  const partitioned = useMemo(() => {
    const mix = palette.treeMix;
    const conifer: ScatterItem[] = [];
    const broadleaf: ScatterItem[] = [];
    const palm: ScatterItem[] = [];
    for (const item of trees) {
      if (item.tint < mix.conifer) conifer.push(item);
      else if (item.tint < mix.conifer + mix.broadleaf) broadleaf.push(item);
      else palm.push(item);
    }
    return { conifer, broadleaf, palm };
  }, [trees, palette]);

  return (
    <group>
      <InstancedScatter items={partitioned.conifer} geometry={geos.coniferTrunk} material={materials.trunk} />
      <InstancedScatter items={partitioned.conifer} geometry={geos.coniferCanopy} material={materials.canopy} colors={palette.canopies} />
      <InstancedScatter items={partitioned.broadleaf} geometry={geos.broadleafTrunk} material={materials.trunk} />
      <InstancedScatter items={partitioned.broadleaf} geometry={geos.broadleafCanopy} material={materials.canopy} colors={palette.canopies} />
      <InstancedScatter items={partitioned.palm} geometry={geos.palmTrunk} material={materials.trunk} />
      <InstancedScatter items={partitioned.palm} geometry={geos.palmCanopy} material={materials.canopy} colors={palette.canopies} />
      <InstancedScatter items={bushes} geometry={geos.bush} material={materials.bush} colors={palette.bushes} castShadow={false} />
      <InstancedScatter items={rocks} geometry={geos.rock} material={materials.rock} colors={palette.rocks} />
      <InstancedScatter items={flowers} geometry={geos.flower} material={materials.flower} colors={palette.flowers} castShadow={false} />
    </group>
  );
}
