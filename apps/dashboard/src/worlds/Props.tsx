import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { sag } from '@/lib/globe';
import type { Dock, ScatterItem } from '@/lib/layout';
import type { BiomePalette } from '@/lib/palette';
import { buildDockGeometry } from '@/lib/geo';
import type { SharedMaterials } from '@/scenes/materials';
import { scatterGeometries } from './scatterGeometry';
import { InstancedScatter } from './Vegetation';

export function Lamps({ items, materials }: { items: readonly ScatterItem[]; materials: SharedMaterials }) {
  const geos = scatterGeometries();
  return (
    <group>
      <InstancedScatter items={items} geometry={geos.lampPost} material={materials.lampPost} castShadow={false} />
      <InstancedScatter items={items} geometry={geos.lampHead} material={materials.lampHead} castShadow={false} />
    </group>
  );
}

export function DockPier({ dock, palette, materials }: { dock: Dock; palette: BiomePalette; materials: SharedMaterials }) {
  const geometry = useMemo(() => buildDockGeometry(dock, palette.road, '#6a5340'), [dock, palette.road]);
  useEffect(() => () => geometry?.dispose(), [geometry]);
  if (!geometry) return null;
  return <mesh geometry={geometry} material={materials.wood} castShadow receiveShadow />;
}

/** Soft coloured ring on the water around an island — its "planet" glow. */
/** Soft coloured ring on the water around an island — its "planet" glow. */
export function IslandHalo({
  radius,
  color,
  materials,
  curvature = 0,
}: {
  radius: number;
  color: string;
  materials: SharedMaterials;
  curvature?: number;
}) {
  const material = useMemo(() => materials.halo.clone(), [materials]);
  // Bent onto the globe so the ring hugs the water instead of floating.
  const geometry = useMemo(() => {
    const g = new THREE.RingGeometry(radius * 1.03, radius * 1.16, 72, 1);
    g.rotateX(-Math.PI / 2);
    if (curvature > 0) {
      const pos = g.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) pos.setY(i, -sag(Math.hypot(pos.getX(i), pos.getZ(i)), curvature));
    }
    return g;
  }, [radius, curvature]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => {
    material.color.set(color);
  }, [material, color]);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh geometry={geometry} position={[0, 0.3, 0]} material={material} renderOrder={2} />
  );
}
