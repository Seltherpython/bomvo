import { memo, useEffect, useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import { gsap } from 'gsap';
import type { IslandModel } from './islandModel';
import type { SharedMaterials } from '@/scenes/materials';
import { useDisposable } from '@/scenes/materials';
import { buildRoadsGeometry } from '@/lib/geo';
import { focusActions, useFocusStore } from '@/stores/useFocusStore';
import { uiActions } from '@/stores/useUiStore';
import { Building } from '@/buildings/Building';
import { Vegetation } from './Vegetation';
import { DockPier, IslandHalo, Lamps } from './Props';
import { PlanetLabel } from './PlanetLabel';
import { Pond } from './Pond';
import { CoastalShelf } from './CoastalShelf';

export interface PlanetProps {
  island: IslandModel;
  materials: SharedMaterials;
  portal: RefObject<HTMLElement>;
  showLabels: boolean;
  windowGlow: string;
  windowGlowIntensity: number;
  reduceMotion: boolean;
  /** Globe radius, used by the label for distance fading. */
  globeRadius: number;
  detailedBuildings: boolean;
}

/** A subtle vertical swell preserves the shoreline at the water surface. */
export const EXPAND_SCALE = 1.16;

/**
 * One session island sitting on the globe: terrain, roads, vegetation, props,
 * buildings, label. Positioned and oriented by the globe layout; when the
 * island (or one of its buildings) is focused it swells vertically.
 */
export const Planet = memo(function Planet({
  island,
  materials,
  portal,
  showLabels,
  windowGlow,
  windowGlowIntensity,
  reduceMotion,
  globeRadius,
  detailedBuildings,
}: PlanetProps) {
  const { terrain, layout, session, project, spec } = island;
  const palette = terrain.palette;

  const terrainGeometry = useDisposable(() => terrain.buildGeometry(), [terrain]);
  // A low-resolution surface is much cheaper to raycast than the render mesh.
  // Keep it slightly below the terrain so it cannot intercept building clicks.
  const hitGeometry = useDisposable(() => {
    const geometry = new THREE.PlaneGeometry(terrain.size, terrain.size, 20, 20);
    geometry.rotateX(-Math.PI / 2);
    const positions = geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      positions.setY(i, terrain.heightAt(positions.getX(i), positions.getZ(i)) - 0.2);
    }
    geometry.computeBoundingSphere();
    return geometry;
  }, [terrain]);
  const roadGeometry = useDisposable(
    () => buildRoadsGeometry(terrain, layout.roads, palette.road, layout.plaza),
    [terrain, layout, palette.road],
  );

  const taskIds = useMemo(() => new Set(layout.buildings.map((b) => b.taskId)), [layout]);
  const focused = useFocusStore(
    (s) =>
      (s.focus.kind === 'session' && s.focus.sessionId === session.id) ||
      (s.focus.kind === 'task' && taskIds.has(s.focus.taskId)),
  );

  // Only scale vertically: lifting or scaling the entire curved terrain in X/Z
  // reveals its submerged square border and detaches it from the ocean.
  const lift = useRef<THREE.Group>(null);
  useEffect(() => {
    const g = lift.current;
    if (!g) return;
    const scale = focused ? EXPAND_SCALE : 1;
    if (reduceMotion) {
      g.scale.set(1, scale, 1);
      return;
    }
    // The swell starts a beat after the globe begins to swing, so the island
    // "arrives" in front of you already growing.
    const delay = focused ? 0.45 : 0;
    const tl = gsap.timeline({ delay });
    tl.to(g.scale, { y: scale, duration: 0.9, ease: focused ? 'sine.out' : 'power3.inOut' }, 0);
    return () => {
      tl.kill();
    };
  }, [focused, reduceMotion]);

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    focusActions.focusSession(session.id);
    uiActions.openInspector({ kind: 'session', id: session.id });
  };
  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    focusActions.setHovered({ kind: 'session', id: session.id });
  };
  const handleOut = () => focusActions.setHovered(null);

  return (
    <group position={island.center} quaternion={island.quaternion} name={`planet-${session.id}`}>
      <IslandHalo radius={spec.radius} color={project.color} materials={materials} curvature={terrain.curvature} />
      <group ref={lift}>
        {/* Invisible low-poly terrain for island picking; buildings have their own hit targets. */}
        <mesh
          visible={false}
          geometry={hitGeometry}
          onClick={handleClick}
          onPointerOver={handleOver}
          onPointerOut={handleOut}
        />
        <mesh geometry={terrainGeometry} material={materials.terrain} castShadow receiveShadow />
        <CoastalShelf terrain={terrain} />
        {roadGeometry && <mesh geometry={roadGeometry} material={materials.road} receiveShadow />}
        <Pond terrain={terrain} layout={layout} />
        {layout.dock && <DockPier dock={layout.dock} palette={palette} materials={materials} />}
        <Vegetation trees={layout.trees} bushes={layout.bushes} rocks={layout.rocks} flowers={layout.flowers} palette={palette} materials={materials} />
        <Lamps items={layout.lamps} materials={materials} />
        {layout.buildings.map((placement) => (
          <Building
            key={placement.taskId}
            placement={placement}
            accentColor={project.color}
            palette={palette}
            materials={materials}
            windowGlow={windowGlow}
            windowGlowIntensity={windowGlowIntensity}
            globeRadius={globeRadius}
            detailEnabled={detailedBuildings}
          />
        ))}
        {showLabels && <PlanetLabel island={island} portal={portal} maxHeight={spec.heightScale} globeRadius={globeRadius} />}
      </group>
    </group>
  );
});
