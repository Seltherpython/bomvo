import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { damp } from '@/lib/math';
import { withIslandWash } from './islandWash';

/**
 * Shared uniforms for every ambient animation in the world. One clock
 * component advances them; materials reference the same objects, so toggling
 * "ambient motion" never recompiles a shader.
 */
export const ambientUniforms = {
  uTime: { value: 0 },
  /** 0..1 — tree sway / beacon motion amount. */
  uSway: { value: 1 },
  /** 0..1 — water wave amount. */
  uWave: { value: 1 },
};

export const SWAY_VERTEX = /* glsl */ `
vec3 transformed = vec3(position);
#ifdef USE_INSTANCING
  float swayPhase = instanceMatrix[3][0] * 0.9 + instanceMatrix[3][2] * 1.3;
#else
  float swayPhase = 0.0;
#endif
float swayAmt = uSway * 0.03 * max(position.y, 0.0);
transformed.x += sin(uTime * 1.4 + swayPhase) * swayAmt;
transformed.z += cos(uTime * 1.1 + swayPhase * 0.7) * swayAmt * 0.6;
`;

export const WAVE_VERTEX = /* glsl */ `
vec3 transformed = vec3(position);
transformed.z += uWave * (
  sin(position.x * 0.35 + uTime * 0.9) * 0.055 +
  sin(position.y * 0.5 - uTime * 0.7) * 0.045 +
  sin((position.x + position.y) * 0.21 + uTime * 0.5) * 0.035
);
`;

/** Waves on a sphere: displace along the normal, amplitude relative to the radius. */
export const WAVE_SPHERE_VERTEX = /* glsl */ `
vec3 transformed = vec3(position);
float waveAmt = uWave * min(0.0016 * length(position), 0.12) * (
  sin(normal.x * 23.0 + uTime * 0.9) * 0.5 +
  sin(normal.y * 19.0 - uTime * 0.7) * 0.35 +
  sin(normal.z * 17.0 + normal.x * 11.0 + uTime * 0.5) * 0.3
);
transformed += normal * waveAmt;
`;

export function withAmbientMaterial<T extends THREE.Material>(material: T, vertexChunk: string, key: string): T {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = ambientUniforms.uTime;
    shader.uniforms.uSway = ambientUniforms.uSway;
    shader.uniforms.uWave = ambientUniforms.uWave;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uSway;\nuniform float uWave;')
      .replace('#include <begin_vertex>', vertexChunk);
  };
  material.customProgramCacheKey = () => key;
  return material;
}

/** Materials shared by every island — one shader program each. */
export function createSharedMaterials() {
  return {
    terrain: withIslandWash(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 })),
    building: withIslandWash(new THREE.MeshToonMaterial({ vertexColors: true, color: '#fff5e5', polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })),
    buildingInk: new THREE.LineBasicMaterial({ color: '#30261b', transparent: true, opacity: 0.78, depthWrite: false }),
    planned: withIslandWash(new THREE.MeshToonMaterial({
      vertexColors: true,
      // Planned buildings must remain visible against terrain and water.
      // Their blue marker and tint, rather than transparency, signal status.
      color: '#b9d9f5',
      polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    })),
    road: withIslandWash(new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })),
    trunk: withIslandWash(withAmbientMaterial(new THREE.MeshStandardMaterial({ color: '#594b37', roughness: 1 }), SWAY_VERTEX, 'bomvo-sway-trunk')),
    canopy: withIslandWash(withAmbientMaterial(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, flatShading: true }),
      SWAY_VERTEX,
      'bomvo-sway-canopy',
    )),
    bush: withIslandWash(withAmbientMaterial(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true }),
      SWAY_VERTEX,
      'bomvo-sway-bush',
    )),
    rock: withIslandWash(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, flatShading: true })),
    flower: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9 }),
    lampPost: new THREE.MeshStandardMaterial({ color: '#3b3f46', roughness: 0.6, metalness: 0.4 }),
    lampHead: new THREE.MeshStandardMaterial({ color: '#ffe7b3', emissive: new THREE.Color('#ffd27a'), emissiveIntensity: 1.6, roughness: 0.4 }),
    wood: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }),
    halo: new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.28, depthWrite: false }),
  };
}

export type SharedMaterials = ReturnType<typeof createSharedMaterials>;

/** Advance the shared clock; fade ambient motion in/out smoothly. */
export function AmbientClock({ motion }: { motion: boolean }) {
  const target = useMemo(() => ({ sway: motion ? 1 : 0, wave: motion ? 1 : 0 }), []); // eslint-disable-line react-hooks/exhaustive-deps
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    ambientUniforms.uTime.value += dt;
    target.sway = motion ? 1 : 0;
    target.wave = motion ? 1 : 0;
    ambientUniforms.uSway.value = damp(ambientUniforms.uSway.value, target.sway, 4, dt);
    ambientUniforms.uWave.value = damp(ambientUniforms.uWave.value, target.wave, 3, dt);
  });
  return null;
}

/** Create a GPU resource and dispose it when the component unmounts. */
export function useDisposable<T extends { dispose: () => void } | null | undefined>(factory: () => T, deps: unknown[]): T {
  const value = useMemo(factory, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(
    () => () => {
      value?.dispose();
    },
    [value],
  );
  return value;
}
