import * as THREE from 'three';

/** Pencil and colour-wash marks in object coordinates, so they move with the model. */
export function addIslandWash(vertexShader: string, fragmentShader: string) {
  return {
    vertexShader: vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWashPosition;\nvarying vec3 vWashNormal;')
      .replace('void main() {', 'void main() {\n vWashPosition = position;\n vWashNormal = normal;'),
    fragmentShader: fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWashPosition;
        varying vec3 vWashNormal;
        float washHash(vec3 p) {
          p = fract(p * 0.1031);
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }
      `)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 p = vWashPosition;
        float grain = washHash(floor(p * 46.0));
        float wash = sin(p.x * 1.8 + sin(p.z * 2.0)) * sin(p.y * 2.2 + p.z * 1.4);
        // Gentle diagonal pencil marks, slightly stronger on shaded faces.
        float hatch = smoothstep(0.90, 0.99, sin((p.x + p.z + p.y * 0.7) * 19.0));
        float shadow = 1.0 - abs(normalize(vWashNormal).y);
        float crossHatch = smoothstep(0.94, 0.995, sin((p.x - p.z + p.y * 0.6) * 17.0));
        float paper = 0.965 + grain * 0.045 + wash * 0.018;
        diffuseColor.rgb *= paper * (1.0 - hatch * (0.025 + shadow * 0.035) - crossHatch * shadow * 0.025);
      `),
  };
}

export function withIslandWash<T extends THREE.Material>(material: T): T {
  const original = material.onBeforeCompile;
  const previousKey = material.customProgramCacheKey();
  material.onBeforeCompile = (shader, renderer) => {
    original.call(material, shader, renderer);
    const result = addIslandWash(shader.vertexShader, shader.fragmentShader);
    shader.vertexShader = result.vertexShader;
    shader.fragmentShader = result.fragmentShader;
  };
  material.customProgramCacheKey = () => previousKey + '-island-pencil-wash-v1';
  return material;
}
