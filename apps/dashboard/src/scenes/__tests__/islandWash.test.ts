import { describe, it, expect } from 'vitest';
import { addIslandWash } from '../islandWash';

describe('island illustration finish', () => {
  it('anchors hatch and grain to model coordinates without altering the ocean', () => {
    const shader = addIslandWash('#include <common>\nvoid main() {\n#include <begin_vertex>\n}', '#include <common>\n#include <color_fragment>');
    expect(shader.vertexShader).toContain('vWashPosition = position');
    expect(shader.fragmentShader).toContain('vec3 p = vWashPosition');
    expect(shader.fragmentShader).toContain('crossHatch');
    expect(shader.fragmentShader).not.toContain('gl_FragCoord');
  });
});
