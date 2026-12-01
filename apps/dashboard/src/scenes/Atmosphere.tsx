import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { SceneTheme } from '@/lib/palette';

const vertex = /* glsl */ `
varying vec3 vNormalWorld;
varying vec3 vToCamera;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  vToCamera = cameraPosition - world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const fragment = /* glsl */ `
uniform vec3 uColor;
varying vec3 vNormalWorld;
varying vec3 vToCamera;
void main() {
  float edge = pow(1.0 - abs(dot(normalize(vNormalWorld), normalize(vToCamera))), 2.6);
  gl_FragColor = vec4(uColor, edge * 0.26);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Subtle rim behind the globe, rather than a transparent layer over the islands. */
export function Atmosphere({ radius, theme }: { radius: number; theme: SceneTheme }) {
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: { uColor: { value: new THREE.Color(theme.id === 'day' ? '#b9e9ff' : '#80b8e8') } },
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }), []); // Theme changes update the uniform below.
  useEffect(() => {
    material.uniforms.uColor!.value.set(theme.id === 'day' ? '#b9e9ff' : '#80b8e8');
  }, [material, theme.id]);
  useEffect(() => () => material.dispose(), [material]);
  return <mesh material={material} renderOrder={1}><sphereGeometry args={[radius * 1.055, 64, 48]} /></mesh>;
}
