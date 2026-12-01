import * as THREE from 'three';
import { CAMERA_DIRECTION as CAMERA_DIRECTION_RAW } from './universe';

/**
 * Globe geometry helpers shared by the world (curvature) and the camera rig
 * (rotation maths). Pure functions on three.js primitives, no React.
 */

export const WORLD_UP = new THREE.Vector3(0, 1, 0);

/** Unit vector from the globe centre towards the camera. */
export const CAMERA_DIRECTION = new THREE.Vector3(...CAMERA_DIRECTION_RAW).normalize();

export interface CameraBasis {
  /** From the globe centre towards the camera. */
  direction: THREE.Vector3;
  /** Screen-right axis (world space). */
  right: THREE.Vector3;
  /** Screen-up axis (world space). */
  up: THREE.Vector3;
}

const _basis: CameraBasis = { direction: CAMERA_DIRECTION.clone(), right: new THREE.Vector3(), up: new THREE.Vector3() };
_basis.right.crossVectors(CAMERA_DIRECTION, WORLD_UP).normalize().negate(); // forward × up
_basis.up.crossVectors(_basis.right, CAMERA_DIRECTION).normalize().negate();

/**
 * Screen axes for a camera at `CAMERA_DIRECTION × distance` looking at the
 * origin with world up (0, 1, 0). The returned object is shared — do not mutate.
 */
export function cameraBasis(): CameraBasis {
  return _basis;
}

/**
 * How far a point at distance `d` from an island's centre drops below the
 * tangent plane when the island is bent onto a sphere of radius `R`.
 * Zero when `R` is 0 (flat world).
 */
export function sag(d: number, radius: number): number {
  if (!(radius > 0)) return 0;
  const r2 = radius * radius - d * d;
  return r2 <= 0 ? radius : radius - Math.sqrt(r2);
}

const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();

/**
 * World-space rotation produced by a drag of `dx` pixels right and `dy`
 * pixels down: the front of the globe follows the pointer.
 */
export function dragRotation(dx: number, dy: number, radiansPerPixel: number, basis: CameraBasis, out: THREE.Quaternion): THREE.Quaternion {
  _qA.setFromAxisAngle(basis.up, dx * radiansPerPixel);
  _qB.setFromAxisAngle(basis.right, dy * radiansPerPixel);
  return out.copy(_qA).multiply(_qB);
}

const _m1 = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _b = new THREE.Vector3();
const _cb = new THREE.Vector3();
const _t = new THREE.Vector3();

/**
 * Rotation that brings the globe-local `normal` to face the camera and the
 * globe-local `tangent` to point up the screen. `tangent` is made orthogonal
 * to `normal` first. Returns a fresh quaternion.
 */
export function focusRotation(normal: THREE.Vector3, tangent: THREE.Vector3, basis: CameraBasis = _basis): THREE.Quaternion {
  const n = normal.clone().normalize();
  _t.copy(tangent).addScaledVector(n, -tangent.dot(n));
  if (_t.lengthSq() < 1e-6) {
    // Any tangent will do.
    _t.set(1, 0, 0).addScaledVector(n, -n.x);
    if (_t.lengthSq() < 1e-6) _t.set(0, 0, 1).addScaledVector(n, -n.z);
  }
  _t.normalize();
  _b.crossVectors(n, _t).normalize();
  _cb.crossVectors(basis.direction, basis.up).normalize();

  // A maps local axes (b, n, t); B maps them to (camRight, camDir, camUp).
  _m1.makeBasis(_b, n, _t).invert();
  _m2.makeBasis(_cb, basis.direction, basis.up).multiply(_m1);
  return new THREE.Quaternion().setFromRotationMatrix(_m2);
}

/** Globe-local position of a point that is `offset` (in island space) from `centre` on the globe. */
export function localPointOnGlobe(centre: THREE.Vector3, islandQuaternion: THREE.Quaternion, offset: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  return out.copy(offset).applyQuaternion(islandQuaternion).add(centre);
}
