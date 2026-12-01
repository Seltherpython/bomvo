import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { ThreeEvent } from '@react-three/fiber';
import type { SceneTheme } from '@/lib/palette';
import { mixHex } from '@/lib/color';
import { WAVE_SPHERE_VERTEX, withAmbientMaterial } from './materials';
import { addOceanCurrents } from './oceanShader';

/** Both layers share one tessellation so their facets line up (no moiré through the water). */
const SEGMENTS: [number, number] = [160, 120];
/** The opaque core sits this far below the surface; the islands' shelves show through the gap. */
const CORE_DEPTH = 0.6;

/**
 * The globe: one water sphere every island sits on. Two layers — an opaque
 * deep core (hides the far side of the planet) and a near-opaque, slowly
 * waving surface that lets the islands' sandy shelves show through. Neither
 * receives shadows: a sphere self-shadows at its limb and that reads as noise.
 */
export function GlobeOcean({ radius, theme }: { radius: number; theme: SceneTheme }) {
  const deepColor = useMemo(() => mixHex(theme.waterColor, '#06111c', 0.45), [theme.waterColor]);

  const surface = useMemo(() => {
    const material = withAmbientMaterial(
      new THREE.MeshStandardMaterial({
        color: theme.waterColor,
        transparent: true,
        opacity: Math.min(0.96, theme.waterOpacity + 0.1),
        roughness: theme.waterRoughness,
        metalness: 0.02,
        flatShading: true,
        depthWrite: false,
      }),
      WAVE_SPHERE_VERTEX,
      'bomvo-globe-currents-v1',
    );
    const waves = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      waves.call(material, shader, renderer);
      // Subtle painted currents in globe-local coordinates: no texture seams,
      // no additional geometry, and they turn with the planet.
      const painted = addOceanCurrents(shader.vertexShader, shader.fragmentShader);
      shader.vertexShader = painted.vertexShader;
      shader.fragmentShader = painted.fragmentShader;
    };
    return material;
  }, []); // Theme uniforms are updated below.
  const deep = useMemo(
    () => new THREE.MeshStandardMaterial({ color: deepColor, roughness: 0.95, metalness: 0, flatShading: true }),
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );

  useEffect(() => {
    surface.color.set(theme.waterColor);
    surface.opacity = Math.min(0.96, theme.waterOpacity + 0.1);
    surface.roughness = theme.waterRoughness;
    deep.color.set(deepColor);
  }, [surface, deep, theme, deepColor]);

  useEffect(
    () => () => {
      surface.dispose();
      deep.dispose();
    },
    [surface, deep],
  );

  // The core swallows pointer events so islands on the far side of the globe
  // can never be hovered or clicked through the planet.
  const swallow = (e: ThreeEvent<PointerEvent | MouseEvent>) => e.stopPropagation();

  return (
    <group name="globe-ocean">
      <mesh material={deep} onClick={swallow} onPointerOver={swallow} onPointerOut={swallow}>
        <sphereGeometry args={[radius - CORE_DEPTH, SEGMENTS[0], SEGMENTS[1]]} />
      </mesh>
      <mesh material={surface} renderOrder={-1}>
        <sphereGeometry args={[radius, SEGMENTS[0], SEGMENTS[1]]} />
      </mesh>
    </group>
  );
}
