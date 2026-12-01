import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Stars } from '@react-three/drei';
import type { SceneTheme } from '@/lib/palette';

const SKY_VERTEX = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
}
`;

const SKY_FRAGMENT = /* glsl */ `
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uBottom;
uniform vec3 uSunDir;
uniform vec3 uSunGlow;
varying vec3 vDir;

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;
  vec3 col = h >= 0.0
    ? mix(uHorizon, uTop, pow(h, 0.55))
    : mix(uHorizon, uBottom, pow(-h, 0.5));

  // A simple, static ribbon avoids expensive noise and undefined pow() on
  // negative inputs, which can behave differently across WebGL drivers.
  float bend = d.y + d.x * 0.30 + 0.05 * sin(d.z * 5.0);
  float ribbon = exp(-bend * bend * 30.0);
  col += vec3(0.012, 0.035, 0.050) * ribbon;
  float cosA = max(dot(d, normalize(uSunDir)), 0.0);
  // A broad warm glow, rather than a harsh artificial sun disk.
  col += uSunGlow * pow(cosA, 10.0) * 0.08;
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

type SkyUniforms = {
  uTop: { value: THREE.Color };
  uHorizon: { value: THREE.Color };
  uBottom: { value: THREE.Color };
  uSunDir: { value: THREE.Vector3 };
  uSunGlow: { value: THREE.Color };
} & Record<string, THREE.IUniform>;

/** Art-directed gradient sky that follows the camera. */
export function Sky({ theme }: { theme: SceneTheme }) {
  const ref = useRef<THREE.Mesh>(null);
  const material = useMemo(() => {
    const uniforms: SkyUniforms = {
      uTop: { value: new THREE.Color(theme.skyTop) },
      uHorizon: { value: new THREE.Color(theme.skyHorizon) },
      uBottom: { value: new THREE.Color(theme.skyBottom) },
      uSunDir: { value: new THREE.Vector3(...theme.sunDirection) },
      uSunGlow: { value: new THREE.Color(theme.sunGlow) },
    };
    return new THREE.ShaderMaterial({
      vertexShader: SKY_VERTEX,
      fragmentShader: SKY_FRAGMENT,
      uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    // The uniforms only change through the effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const uniforms = material.uniforms as unknown as SkyUniforms;
    uniforms.uTop.value.set(theme.skyTop);
    uniforms.uHorizon.value.set(theme.skyHorizon);
    uniforms.uBottom.value.set(theme.skyBottom);
    uniforms.uSunDir.value.set(...theme.sunDirection);
    uniforms.uSunGlow.value.set(theme.sunGlow);
  }, [material, theme]);

  useEffect(() => () => material.dispose(), [material]);

  useFrame(({ camera }) => {
    if (ref.current) ref.current.position.copy(camera.position);
  });

  return (
    <mesh ref={ref} material={material} frustumCulled={false} renderOrder={-10}>
      <sphereGeometry args={[480, 32, 16]} />
    </mesh>
  );
}

/** Night-time star field; hidden for day themes. Sized to sit outside the globe. */
export function StarField({ intensity, radius }: { intensity: number; radius: number }) {
  if (intensity <= 0) return null;
  return <Stars key={radius} radius={radius * 6.5} depth={radius * 1.6} count={1500} factor={radius / 90} saturation={0} fade speed={0} />;
}
