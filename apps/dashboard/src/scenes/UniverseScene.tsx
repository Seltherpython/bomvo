import { useCallback, useMemo, useRef, useState, type RefObject } from 'react';
import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { PerformanceMonitor } from '@react-three/drei';
import { useCameraSettings, useVisualizationSettings } from '@/stores/useSettingsStore';
import { useReduceMotion, useResolvedTheme } from '@/hooks/useTheme';
import { sceneThemeFor } from '@/lib/palette';
import { clamp } from '@/lib/math';
import { WORLD_UP, localPointOnGlobe } from '@/lib/globe';
import type { Focus } from '@/stores/useFocusStore';
import { useDataStore } from '@/stores/useDataStore';
import { createSharedMaterials, AmbientClock } from './materials';
import { Sky, StarField } from './Sky';
import { Lighting } from './Lighting';
import { GlobeOcean } from './GlobeOcean';
import { Clouds } from './Clouds';
import { Atmosphere } from './Atmosphere';
import { GlobeRig, UNIVERSE_DISTANCE_FACTOR, type FocusDestination } from './GlobeRig';
import { useIslands } from '@/worlds/useIslands';
import { Planet } from '@/worlds/Planet';

export interface UniverseSceneProps {
  /** DOM element laid over the canvas; drei's Html labels render into it. */
  overlayRef: RefObject<HTMLDivElement | null>;
}

/** Fog starts just past the globe's front and fully swallows the far side. */
function fogRange(radius: number): [number, number] {
  return [radius * 4.4, radius * 9];
}

const _dir = new THREE.Vector3();
const _tangent = new THREE.Vector3();

/**
 * The explorable universe: one water globe with every session island on its
 * surface, sky, cloud shell and the camera rig. All UI lives outside the Canvas.
 */
export function UniverseScene({ overlayRef }: UniverseSceneProps) {
  const resolvedTheme = useResolvedTheme();
  const sceneTheme = useMemo(() => sceneThemeFor(resolvedTheme), [resolvedTheme]);
  const viz = useVisualizationSettings();
  const cameraSettings = useCameraSettings();
  const reduceMotion = useReduceMotion();
  const [autoDpr, setAutoDpr] = useState<number | [number, number]>([1, 2]);

  const materials = useMemo(() => createSharedMaterials(), []);
  const globeRef = useRef<THREE.Group | null>(null);
  const islands = useIslands(viz.vegetation);
  const radius = islands.radius;
  const shadows = viz.shadows && viz.quality !== 'low';
  const dpr: number | [number, number] = viz.quality === 'high' ? [1, 2] : viz.quality === 'low' ? 1 : autoDpr;
  const [fogNear, fogFar] = fogRange(radius);

  const resolveFocus = useCallback(
    (focus: Focus): FocusDestination => {
      const universeView: FocusDestination = { normal: null, distance: radius * UNIVERSE_DISTANCE_FACTOR };
      if (focus.kind === 'universe') return universeView;
      const sessionId =
        focus.kind === 'session'
          ? focus.sessionId
          : (useDataStore.getState().tasks[focus.taskId]?.sessionId ?? null);
      const island = sessionId ? islands.bySession.get(sessionId) : undefined;
      if (!island) return universeView;

      // Swing the island to the front with world-up as the screen-up hint, so
      // the globe tilts towards the viewer rather than twisting sideways.
      // A task sits away from the island centre. Aim at its actual globe-local
      // position so selecting it does not zoom to an unrelated empty patch.
      const building = focus.kind === 'task' ? island.layout.buildings.find((b) => b.taskId === focus.taskId) : undefined;
      const normal = building
        ? localPointOnGlobe(
            _dir.set(...island.center), island.quaternion,
            new THREE.Vector3(building.x, building.y, building.z), new THREE.Vector3(),
          ).normalize()
        : _dir.set(...island.placement.dir).normalize().clone();
      _tangent.copy(WORLD_UP).addScaledVector(normal, -WORLD_UP.dot(normal));
      const tangent = _tangent.lengthSq() > 1e-4 ? _tangent.normalize().clone() : undefined;
      const islandRadius = island.spec.radius;
      // Camera height above the surface: far enough to clear the island's hills
      // and tallest buildings even while it is swollen, close enough to read them.
      if (focus.kind === 'session') {
        return { normal, tangent, distance: radius + clamp(islandRadius * 1.8, 14, 34) };
      }
      return { normal, tangent, distance: radius + clamp(islandRadius * 0.8, 9, 15) };
    },
    [islands, radius],
  );

  return (
    <Canvas
      shadows="percentage"
      dpr={dpr}
      camera={{ fov: 42, near: 0.3, far: 900, position: [20, 70, 110] }}
      gl={{ antialias: true, powerPreference: 'high-performance', alpha: false, stencil: false }}
      onCreated={({ gl }) => {
        gl.toneMappingExposure = 1.0;
      }}
    >
      <color attach="background" args={[sceneTheme.skyBottom]} />
      <fog attach="fog" args={[sceneTheme.fogColor, fogNear, fogFar]} />

      {viz.quality === 'auto' && (
        <PerformanceMonitor
          onDecline={() => setAutoDpr(1)}
          onIncline={() => setAutoDpr([1, 2])}
          flipflops={3}
          onFallback={() => setAutoDpr(1)}
        />
      )}

      <Sky theme={sceneTheme} />
      <StarField intensity={sceneTheme.stars} radius={radius} />
      <Lighting theme={sceneTheme} shadows={shadows} shadowMapSize={viz.quality === 'low' ? 1024 : 2048} radius={radius} />
      <AmbientClock motion={viz.ambientMotion && !reduceMotion} />

      {/* Everything that spins when the globe is dragged lives in this group. */}
      <group ref={globeRef}>
        <GlobeOcean radius={radius} theme={sceneTheme} />
        <Atmosphere radius={radius} theme={sceneTheme} />
        <Clouds theme={sceneTheme} radius={radius} motion={viz.ambientMotion && !reduceMotion} />
        {islands.islands.map((island) => (
          <Planet
            key={island.session.id}
            island={island}
            materials={materials}
            portal={overlayRef as RefObject<HTMLElement>}
            showLabels={viz.labels}
            windowGlow={sceneTheme.windowGlow}
            windowGlowIntensity={sceneTheme.windowGlowIntensity}
            reduceMotion={reduceMotion}
            globeRadius={radius}
            detailedBuildings={true}
          />
        ))}
      </group>

      <GlobeRig radius={radius} globeRef={globeRef} settings={cameraSettings} reduceMotion={reduceMotion} resolveFocus={resolveFocus} />
    </Canvas>
  );
}
