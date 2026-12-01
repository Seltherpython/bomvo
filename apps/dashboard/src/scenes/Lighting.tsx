import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { SceneTheme } from '@/lib/palette';

interface LightingProps {
  theme: SceneTheme;
  shadows: boolean;
  /** Shadow map resolution; 1024 on low quality, 2048 otherwise. */
  shadowMapSize: number;
  /** Globe radius; the sun's shadow frustum is sized to cover it. */
  radius: number;
}

const SUN_DISTANCE_FACTOR = 3.2;

/**
 * Sun + sky fill. The directional light always sits on the camera side of the
 * globe (the scene theme's sun direction is camera-relative) so whatever you
 * drag to the front is lit, and its orthographic shadow frustum is sized to
 * the globe so shadows stay crisp without a giant, blurry shadow map.
 */
export function Lighting({ theme, shadows, shadowMapSize, radius }: LightingProps) {
  const sun = useRef<THREE.DirectionalLight>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const offset = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const light = sun.current;
    if (!light) return;
    light.target = target;
  }, [target]);

  useEffect(() => {
    const light = sun.current;
    if (!light) return;
    light.shadow.mapSize.set(shadowMapSize, shadowMapSize);
    // Force three to reallocate the shadow map at the new resolution.
    light.shadow.map?.dispose();
    light.shadow.map = null;
  }, [shadowMapSize]);

  useEffect(() => {
    const light = sun.current;
    if (!light) return;
    offset.set(...theme.sunDirection).normalize();
    light.position.copy(offset).multiplyScalar(radius * SUN_DISTANCE_FACTOR);
    target.position.set(0, 0, 0);
    target.updateMatrixWorld();

    const half = radius * 1.35;
    const cam = light.shadow.camera;
    cam.left = -half;
    cam.right = half;
    cam.top = half;
    cam.bottom = -half;
    cam.near = radius * 0.3;
    cam.far = radius * SUN_DISTANCE_FACTOR * 2;
    cam.updateProjectionMatrix();
  }, [theme.sunDirection, radius, target, offset]);

  return (
    <>
      <primitive object={target} />
      <hemisphereLight args={[theme.hemiSky, theme.hemiGround, theme.hemiIntensity]} />
      <ambientLight intensity={0.12} color={theme.hemiSky} />
      <directionalLight
        ref={sun}
        color={theme.sunColor}
        intensity={theme.sunIntensity}
        castShadow={shadows}
        shadow-bias={-0.00035}
        shadow-normalBias={0.035}
        shadow-radius={2.5}
      />
      {/* Gentle camera-side fill opens the island shadows without another shadow map. */}
      <directionalLight
        color={theme.fillColor}
        intensity={theme.fillIntensity * 0.7}
        position={[-radius * 1.5, radius * 0.7, radius * 2]}
      />
      {/* Cool back fill adds separation around the globe. */}
      <directionalLight
        color={theme.fillColor}
        intensity={theme.fillIntensity}
        position={[0, radius * 0.8, -radius * 2.4]}
      />
    </>
  );
}
