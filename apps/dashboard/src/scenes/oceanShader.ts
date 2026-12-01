/** Add globe-local, seam-free colour currents to an already wave-displaced shader. */
export function addOceanCurrents(vertexShader: string, fragmentShader: string) {
  return {
    vertexShader: vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOceanDir;')
      .replace('vec3 transformed = vec3(position);', 'vec3 transformed = vec3(position);\nvOceanDir = normalize(position);'),
    fragmentShader: fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vOceanDir;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 p = normalize(vOceanDir);
        float current = sin(p.y * 24.0 + sin(p.x * 7.0 + p.z * 4.0) * 2.2);
        float streak = smoothstep(0.78, 0.98, current) * 0.11;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.64, 0.65), streak);
      `),
  };
}
