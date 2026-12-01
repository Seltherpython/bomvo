import { describe, expect, it } from 'vitest';
import { addOceanCurrents } from '../oceanShader';
import { WAVE_SPHERE_VERTEX } from '../materials';

describe('painted ocean shader', () => {
  it('keeps displaced waves and adds matching globe-local current coordinates', () => {
    const vertex = `#include <common>\nvoid main() { ${WAVE_SPHERE_VERTEX} }`;
    const fragment = '#include <common>\nvoid main() { #include <color_fragment> }';
    const result = addOceanCurrents(vertex, fragment);
    expect(result.vertexShader).toContain('transformed += normal * waveAmt');
    expect(result.vertexShader).toContain('vOceanDir = normalize(position)');
    expect(result.fragmentShader).toContain('varying vec3 vOceanDir');
    expect(result.fragmentShader).toContain('normalize(vOceanDir)');
  });
});
