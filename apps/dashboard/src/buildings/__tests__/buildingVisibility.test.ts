import { describe, expect, it } from 'vitest';
import { createSharedMaterials } from '@/scenes/materials';
import { buildBuildingGeometry } from '../buildingGeometry';
import { BIOME_PALETTES } from '@/lib/palette';

describe('building presentation', () => {
  it('keeps planned buildings opaque and depth-writing so they do not disappear into terrain', () => {
    const materials = createSharedMaterials();
    expect(materials.planned.transparent).toBe(false);
    expect(materials.planned.opacity).toBe(1);
    expect(materials.planned.depthWrite).toBe(true);
    Object.values(materials).forEach((material) => material.dispose());
  });
  it('keeps the redesigned tower compact and adds close-up geometry without changing framing height', () => {
    const options = { size: 'large' as const, variant: 2, palette: BIOME_PALETTES.meadow, projectColor: '#339988', status: 'completed' as const };
    const base = buildBuildingGeometry(options, 1234);
    const detailed = buildBuildingGeometry({ ...options, detail: true }, 1234);
    expect(base.height).toBeLessThan(3.5);
    expect(detailed.height).toBe(base.height);
    expect(detailed.solid.attributes.position!.count).toBeGreaterThan(base.solid.attributes.position!.count);
    base.solid.dispose(); base.glow?.dispose(); detailed.solid.dispose(); detailed.glow?.dispose();
  });
});
