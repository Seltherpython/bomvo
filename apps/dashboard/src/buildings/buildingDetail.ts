import * as THREE from 'three';

// Hysteresis prevents buildings rapidly switching detail near the boundary.
export const DETAIL_ENTER_DISTANCE = 28;
export const DETAIL_EXIT_DISTANCE = 34;

/** Reusable scratch objects: create one per building, never per frame. */
export class BuildingDetailVisibility {
  private readonly matrix = new THREE.Matrix4();
  private readonly frustum = new THREE.Frustum();
  private readonly direction = new THREE.Vector3();
  private readonly ray = new THREE.Ray();
  private readonly hit = new THREE.Vector3();
  private readonly ocean = new THREE.Sphere(new THREE.Vector3(), 1);

  /** Checks zoom, camera frustum and whether the opaque globe hides the building. */
  visible(camera: THREE.Camera, bounds: THREE.Sphere, globeRadius: number, detailed: boolean): boolean {
    camera.updateMatrixWorld();
    const distance = camera.position.distanceTo(bounds.center);
    if (distance > (detailed ? DETAIL_EXIT_DISTANCE : DETAIL_ENTER_DISTANCE)) return false;
    this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    this.frustum.setFromProjectionMatrix(this.matrix);
    if (!this.frustum.intersectsSphere(bounds)) return false;

    // Buildings on the far side can still be in the camera frustum. Exclude
    // them if the segment to the building passes through the ocean core.
    this.direction.subVectors(bounds.center, camera.position).normalize();
    this.ray.set(camera.position, this.direction);
    this.ocean.radius = Math.max(0, globeRadius - 0.6);
    const hit = this.ray.intersectSphere(this.ocean, this.hit);
    return !hit || camera.position.distanceTo(hit) >= Math.max(0, distance - bounds.radius);
  }
}
