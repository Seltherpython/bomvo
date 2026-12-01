import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { Task, TaskStatus } from '@/types/domain';
import { ambientUniforms } from '@/scenes/materials';

/** Windows: lit warm when completed, flickering while working, dark otherwise. */
export function WindowGlow({
  geometry,
  status,
  glass,
  color,
  intensity,
}: {
  geometry: THREE.BufferGeometry;
  status: TaskStatus;
  glass: string;
  color: string;
  intensity: number;
}) {
  const ref = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: glass,
        emissive: new THREE.Color(color),
        emissiveIntensity: 0,
        roughness: 0.35,
        metalness: 0.1,
      }),
    [glass, color],
  );
  useEffect(() => () => material.dispose(), [material]);

  const phase = useMemo(() => Math.random() * 10, []); // eslint-disable-line react-hooks/exhaustive-deps

  useFrame(({ clock }) => {
    const t = clock.elapsedTime + phase;
    const motion = ambientUniforms.uSway.value;
    if (status === 'completed') {
      material.emissiveIntensity = intensity * 0.35 * (1 + Math.sin(t * 0.8) * 0.04 * motion);
    } else if (status === 'working') {
      // A handful of windows "in use": slow flicker.
      const flicker = 0.55 + 0.45 * Math.sin(t * 3.1) * Math.sin(t * 1.7 + 1.3);
      material.emissiveIntensity = intensity * 0.55 * (1 - motion + motion * flicker);
    } else {
      material.emissiveIntensity = 0;
    }
  });

  return <mesh ref={ref} geometry={geometry} material={material} />;
}

/** Pulsing status light on top of a building. */
export function Beacon({ height, color, speed, size }: { height: number; color: string; speed: number; size: Task['size'] }) {
  const ref = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color, emissive: new THREE.Color(color), emissiveIntensity: 0.7, roughness: 0.8 }),
    [color],
  );
  useEffect(() => () => material.dispose(), [material]);
  const r = size === 'large' ? 0.055 : 0.045;
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * speed;
    const motion = ambientUniforms.uSway.value;
    const pulse = 0.5 + 0.5 * Math.sin(t);
    material.emissiveIntensity = 0.5 + pulse * 0.7 * (0.4 + 0.6 * motion);
    if (ref.current) ref.current.scale.setScalar(1 + pulse * 0.25 * motion);
  });
  return (
    <mesh ref={ref} position={[0, height + 0.22, 0]} material={material}>
      <sphereGeometry args={[r, 10, 8]} />
    </mesh>
  );
}

/** Blueprint-style floating marker over a planned building. */
export function Hologram({ height }: { height: number }) {
  const ref = useRef<THREE.Mesh>(null);
  const ring = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: '#8ab4f8',
        transparent: true,
        opacity: 0.75,
        depthWrite: false,
      }),
    [],
  );
  const ringMaterial = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#8ab4f8', transparent: true, opacity: 0.35, depthWrite: false }),
    [],
  );
  useEffect(
    () => () => {
      material.dispose();
      ringMaterial.dispose();
    },
    [material, ringMaterial],
  );
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const motion = ambientUniforms.uSway.value;
    if (ref.current) {
      ref.current.rotation.y = t * 0.9 * motion;
      ref.current.position.y = height + 0.55 + Math.sin(t * 1.6) * 0.08 * motion;
    }
    if (ring.current) ring.current.scale.setScalar(1 + Math.sin(t * 2) * 0.06 * motion);
  });
  return (
    <group>
      <mesh ref={ref} position={[0, height + 0.55, 0]} material={material}>
        <octahedronGeometry args={[0.12, 0]} />
      </mesh>
      <mesh ref={ring} rotation-x={-Math.PI / 2} position={[0, 0.1, 0]} material={ringMaterial}>
        <ringGeometry args={[0.45, 0.5, 32]} />
      </mesh>
    </group>
  );
}

/** Three soft puffs rising from a failed building. */
export function Smoke({ height }: { height: number }) {
  const puffs = useRef<THREE.Mesh[]>([]);
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: '#5a5f66', transparent: true, opacity: 0.5, roughness: 1, depthWrite: false }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime * 0.35;
    const motion = ambientUniforms.uSway.value;
    puffs.current.forEach((mesh, i) => {
      if (!mesh) return;
      const phase = (t + i * 0.33) % 1;
      const eased = motion * phase;
      mesh.position.set(Math.sin(phase * 6 + i) * 0.12 * eased, height + 0.2 + eased * 1.3, Math.cos(phase * 5 + i) * 0.08 * eased);
      const s = 0.08 + eased * 0.22;
      mesh.scale.setScalar(s);
      mesh.visible = eased > 0.02;
    });
  });
  return (
    <group>
      {[0, 1, 2].map((i) => (
        <mesh
          key={i}
          ref={(el) => {
            if (el) puffs.current[i] = el;
          }}
          material={material}
          visible={false}
        >
          <icosahedronGeometry args={[1, 0]} />
        </mesh>
      ))}
    </group>
  );
}
