import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BuildingDetailVisibility } from '../buildingDetail';
import { buildBuildingGeometry } from '../buildingGeometry';
import { BIOME_PALETTES } from '@/lib/palette';

function cameraAt(z: number) {
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 500);
  camera.position.set(0, 0, z);
  camera.lookAt(0, 0, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return camera;
}

describe('building detail visibility', () => {
  it('requires a close building inside the camera frustum and in front of the globe', () => {
    const check = new BuildingDetailVisibility();
    const camera = cameraAt(60);
    expect(check.visible(camera, new THREE.Sphere(new THREE.Vector3(0, 0, 45), 1), 40, false)).toBe(true);
    expect(check.visible(camera, new THREE.Sphere(new THREE.Vector3(0, 0, -40), 1), 40, false)).toBe(false);
    expect(check.visible(camera, new THREE.Sphere(new THREE.Vector3(40, 0, 45), 1), 40, false)).toBe(false);
    expect(check.visible(cameraAt(100), new THREE.Sphere(new THREE.Vector3(0, 0, 45), 1), 40, false)).toBe(false);
  });
  it('uses hysteresis to avoid flickering on a zoom boundary', () => {
    const check = new BuildingDetailVisibility();
    const camera = cameraAt(75);
    const building = new THREE.Sphere(new THREE.Vector3(0, 0, 45), 1);
    expect(check.visible(camera, building, 40, false)).toBe(false);
    expect(check.visible(camera, building, 40, true)).toBe(true);
  });
});

describe('close-up building geometry', () => {
  it.each([['small', 0], ['small', 1], ['small', 2], ['large', 0], ['large', 1], ['large', 2]] as const)('adds facade geometry to %s variant %i without changing its height', (size, variant) => {
    const options = { size, variant, palette: BIOME_PALETTES.meadow, projectColor: '#339988', status: 'completed' as const };
    const normal = buildBuildingGeometry(options, 1234);
    const detailed = buildBuildingGeometry({ ...options, detail: true }, 1234);
    expect(detailed.solid.getAttribute('position').count).toBeGreaterThan(normal.solid.getAttribute('position').count);
    expect(detailed.height).toBe(normal.height);
    normal.solid.dispose(); normal.glow?.dispose();
    detailed.solid.dispose(); detailed.glow?.dispose();
  });
});
