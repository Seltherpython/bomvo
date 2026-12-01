import { memo, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import type { Task } from '@/types/domain';
import type { BuildingPlacement } from '@/lib/layout';
import type { BiomePalette } from '@/lib/palette';
import { STATUS_COLORS } from '@/lib/palette';
import { hashString } from '@/lib/random';
import { damp } from '@/lib/math';
import { useDataStore } from '@/stores/useDataStore';
import { focusActions, useFocusStore } from '@/stores/useFocusStore';
import { uiActions } from '@/stores/useUiStore';
import type { SharedMaterials } from '@/scenes/materials';
import { buildBuildingGeometry, type BuildingGeometry } from './buildingGeometry';
import { BuildingDetailVisibility } from './buildingDetail';
import { Beacon, Hologram, Smoke, WindowGlow } from './StatusEffects';

export interface BuildingProps {
  placement: BuildingPlacement;
  accentColor: string;
  palette: BiomePalette;
  materials: SharedMaterials;
  windowGlow: string;
  windowGlowIntensity: number;
  globeRadius: number;
  detailEnabled: boolean;
}

/**
 * One task = one building. Geometry is derived from the task (size, status)
 * and the seeded placement; the component re-renders only when its own task
 * changes.
 */
export const Building = memo(function Building({
  placement,
  accentColor,
  palette,
  materials,
  windowGlow,
  windowGlowIntensity,
  globeRadius,
  detailEnabled,
}: BuildingProps) {
  const task = useDataStore((s) => s.tasks[placement.taskId]);
  const hovered = useFocusStore((s) => s.hovered?.kind === 'task' && s.hovered.id === placement.taskId);
  const selected = useFocusStore((s) => s.focus.kind === 'task' && s.focus.taskId === placement.taskId);
  const inner = useRef<THREE.Group>(null);
  const solid = useRef<THREE.Mesh>(null);
  const ink = useRef<THREE.LineSegments>(null);
  const inkGeometry = useRef<THREE.EdgesGeometry | null>(null);
  const emptyInk = useMemo(() => new THREE.BufferGeometry(), []);
  const detailGeometry = useRef<BuildingGeometry | null>(null);
  const visibility = useMemo(() => new BuildingDetailVisibility(), []);
  const bounds = useMemo(() => new THREE.Sphere(), []);
  const detailTimer = useRef((hashString(placement.taskId) % 180) / 1000);
  const scale = useRef(1);
  // Stand the building upright on the globe's curved surface at its spot.
  const tilt = useMemo(() => {
    const n = new THREE.Vector3(...placement.normal).normalize();
    return new THREE.Quaternion().setFromUnitVectors(UP, n);
  }, [placement.normal]);

  const geometry = useMemo(
    () =>
      buildBuildingGeometry(
        {
          size: task?.size ?? 'small',
          variant: placement.variant,
          palette,
          projectColor: accentColor,
          status: task?.status ?? 'planned',
        },
        hashString(placement.taskId),
      ),
    [task?.size, task?.status, placement.variant, placement.taskId, palette, accentColor],
  );

  useEffect(
    () => () => {
      if (ink.current) {
        ink.current.visible = false;
        ink.current.geometry = emptyInk;
      }
      inkGeometry.current?.dispose();
      inkGeometry.current = null;
      detailGeometry.current?.solid.dispose();
      detailGeometry.current?.glow?.dispose();
      detailGeometry.current = null;
      geometry.solid.dispose();
      geometry.glow?.dispose();
    },
    [geometry, emptyInk],
  );
  useEffect(() => () => emptyInk.dispose(), [emptyInk]);

  // Never leave the pointer cursor stuck if the building vanishes while hovered.
  useEffect(
    () => () => {
      if (document.body.style.cursor === 'pointer') document.body.style.cursor = '';
    },
    [],
  );

  useFrame(({ camera }, delta) => {
    if (!inner.current) return;
    // Sample visibility a few times a second, with staggered checks. Detailed
    // geometry is created only while close and visible, then disposed again.
    detailTimer.current -= delta;
    if (detailTimer.current <= 0 && solid.current) {
      detailTimer.current = 0.2;
      const target = solid.current;
      target.updateWorldMatrix(true, false);
      if (!geometry.solid.boundingSphere) geometry.solid.computeBoundingSphere();
      bounds.copy(geometry.solid.boundingSphere!).applyMatrix4(target.matrixWorld);
      const showDetail = detailEnabled && !!task && visibility.visible(camera, bounds, globeRadius, detailGeometry.current !== null);
      if (showDetail && !detailGeometry.current && task) {
        const detailed = buildBuildingGeometry({ size: task.size, variant: placement.variant, palette, projectColor: accentColor, status: task.status, detail: true }, hashString(placement.taskId));
        // The glow geometry is unchanged; retain the already-mounted one.
        detailed.glow?.dispose();
        detailed.glow = null;
        detailGeometry.current = detailed;
        target.geometry = detailed.solid;
        // Outlines use the simpler silhouette, not every tiny decorative edge.
        if (ink.current) {
          inkGeometry.current = new THREE.EdgesGeometry(geometry.solid, 50);
          ink.current.geometry = inkGeometry.current;
          ink.current.visible = true;
        }
      } else if (!showDetail && detailGeometry.current) {
        target.geometry = geometry.solid;
        detailGeometry.current.solid.dispose();
        detailGeometry.current = null;
        if (ink.current) {
          ink.current.visible = false;
          ink.current.geometry = emptyInk;
        }
        inkGeometry.current?.dispose();
        inkGeometry.current = null;
      }
    }
    const target = hovered ? 1.07 : 1;
    scale.current = damp(scale.current, target, 14, Math.min(delta, 0.1));
    if (Math.abs(inner.current.scale.x - scale.current) > 0.0005) {
      inner.current.scale.setScalar(scale.current);
    }
  });

  if (!task) return null;

  const status = task.status;
  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    focusActions.focusTask(task.id);
    uiActions.openInspector({ kind: 'task', id: task.id });
  };
  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    focusActions.setHovered({ kind: 'task', id: task.id });
    document.body.style.cursor = 'pointer';
  };
  const handleOut = () => {
    focusActions.setHovered(null);
    document.body.style.cursor = '';
  };

  return (
    <group position={[placement.x, placement.y, placement.z]} quaternion={tilt} name={`building-${task.id}`}>
     <group rotation-y={placement.rotationY}>
      <group ref={inner} onClick={handleClick} onPointerOver={handleOver} onPointerOut={handleOut}>
        <mesh
          ref={solid}
          geometry={geometry.solid}
          material={status === 'planned' ? materials.planned : materials.building}
          castShadow={status !== 'planned'}
          receiveShadow
        />
        <lineSegments ref={ink} geometry={emptyInk} material={materials.buildingInk} visible={false} raycast={NO_RAYCAST} renderOrder={2} />
        {geometry.glow && (
          <WindowGlow
            geometry={geometry.glow}
            status={status}
            glass={palette.glass}
            color={windowGlow}
            intensity={windowGlowIntensity}
          />
        )}
      </group>
      <StatusEffects status={status} height={geometry.height} size={task.size} />
      {selected && <SelectionMarker radius={placement.footprint} height={geometry.height} color={accentColor} />}
     </group>
    </group>
  );
});

// Decorative ink must never become a competing click target.
const NO_RAYCAST = () => {};
const UP = new THREE.Vector3(0, 1, 0);

function StatusEffects({ status, height, size }: { status: Task['status']; height: number; size: Task['size'] }) {
  if (status === 'planned') return <Hologram height={height} />;
  if (status === 'working') return <Beacon height={height} color={STATUS_COLORS.working} speed={2.2} size={size} />;
  if (status === 'failed') return (
    <>
      <Beacon height={height} color={STATUS_COLORS.failed} speed={0.9} size={size} />
      <Smoke height={height} />
    </>
  );
  return null;
}

function SelectionMarker({ radius, height, color }: { radius: number; height: number; color: string }) {
  const ring = useRef<THREE.Mesh>(null);
  const beam = useRef<THREE.Mesh>(null);
  const ringMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }),
    [color],
  );
  const beamMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false }),
    [color],
  );
  useEffect(
    () => () => {
      ringMaterial.dispose();
      beamMaterial.dispose();
    },
    [ringMaterial, beamMaterial],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (ring.current) {
      ring.current.scale.setScalar(1 + Math.sin(t * 2.4) * 0.04);
      ringMaterial.opacity = 0.65 + Math.sin(t * 2.4) * 0.2;
    }
    if (beam.current) beamMaterial.opacity = 0.22 + Math.sin(t * 1.8) * 0.1;
  });
  return (
    <group>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.12, 0]} material={ringMaterial} renderOrder={3}>
        <ringGeometry args={[radius * 1.15, radius * 1.15 + 0.09, 40]} />
      </mesh>
      <mesh ref={beam} position={[0, height + 2.4, 0]} material={beamMaterial} renderOrder={3}>
        <cylinderGeometry args={[0.035, 0.035, 4.2, 6, 1, true]} />
      </mesh>
    </group>
  );
}
