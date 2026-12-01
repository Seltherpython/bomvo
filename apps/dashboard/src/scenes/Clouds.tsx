import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import type { SceneTheme } from '@/lib/palette';

const CLOUD_VERTEX = /* glsl */ `
varying vec3 vCloudDirection;
void main() {
  vCloudDirection = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const CLOUD_FRAGMENT = /* glsl */ `
uniform vec3 uColor;
uniform float uOpacity;
uniform float uDrift;
varying vec3 vCloudDirection;

float cloudHash(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}
float cloudNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = mix(cloudHash(i), cloudHash(i + vec3(1.0, 0.0, 0.0)), f.x);
  float b = mix(cloudHash(i + vec3(0.0, 1.0, 0.0)), cloudHash(i + vec3(1.0, 1.0, 0.0)), f.x);
  float c = mix(cloudHash(i + vec3(0.0, 0.0, 1.0)), cloudHash(i + vec3(1.0, 0.0, 1.0)), f.x);
  float d = mix(cloudHash(i + vec3(0.0, 1.0, 1.0)), cloudHash(i + vec3(1.0, 1.0, 1.0)), f.x);
  return mix(mix(a, b, f.y), mix(c, d, f.y), f.z);
}
void main() {
  vec3 dir = normalize(vCloudDirection);
  float cs = cos(uDrift), sn = sin(uDrift);
  dir = vec3(cs * dir.x - sn * dir.z, dir.y, sn * dir.x + cs * dir.z);
  // Several broad, soft layers rather than separate opaque cloud puffs.
  float n = cloudNoise(dir * 4.5 + 7.0) * 0.62;
  n += cloudNoise(dir * 9.0 + 13.0) * 0.27;
  n += cloudNoise(dir * 18.0 + 3.0) * 0.11;
  float veil = smoothstep(0.43, 0.64, n);
  float core = smoothstep(0.55, 0.72, n);
  float alpha = uOpacity * (veil * 0.20 + core * 0.23);
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(uColor, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/**
 * A translucent, seamless cloud veil suspended above the water globe. It has
 * no hit handlers or shadows and fades out close to the surface so that island
 * inspection remains unobstructed. One sphere and one material, not hundreds
 * of individually sorted transparent meshes.
 */
export function Clouds({ theme, radius, motion }: { theme: SceneTheme; radius: number; motion: boolean }) {
  const mesh = useRef<THREE.Mesh>(null);
  const material = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: CLOUD_VERTEX,
    fragmentShader: CLOUD_FRAGMENT,
    uniforms: {
      uColor: { value: new THREE.Color(theme.cloudColor) },
      uOpacity: { value: theme.cloudOpacity },
      uDrift: { value: 0 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
  }), []); // Theme changes update the colour uniform below.

  useEffect(() => {
    material.uniforms.uColor!.value.set(theme.cloudColor);
  }, [material, theme.cloudColor]);
  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ camera }, delta) => {
    if (motion) material.uniforms.uDrift!.value += Math.min(delta, 0.1) * 0.004;
    const distance = camera.position.length() / radius;
    const visibility = THREE.MathUtils.smoothstep(distance, 1.16, 1.75);
    material.uniforms.uOpacity!.value = theme.cloudOpacity * visibility;
    if (mesh.current) mesh.current.visible = visibility > 0.005;
  });

  return (
    <mesh ref={mesh} material={material} renderOrder={4}>
      <sphereGeometry args={[radius * 1.07, 96, 64]} />
    </mesh>
  );
}
