import * as THREE from 'three';

/** Trace substantial creases only, with a tiny deterministic kink like pencil. */
export function buildPencilOutline(solid: THREE.BufferGeometry): THREE.BufferGeometry {
  const edges = new THREE.EdgesGeometry(solid, 45);
  const input = edges.getAttribute('position');
  const lines: number[] = [];
  for (let i = 0; i < input.count; i += 2) {
    const a = new THREE.Vector3().fromBufferAttribute(input, i);
    const b = new THREE.Vector3().fromBufferAttribute(input, i + 1);
    const delta = b.clone().sub(a);
    if (delta.length() < 0.14) continue;
    // Bend in a stable perpendicular direction; keep endpoints on the model.
    const sideways = new THREE.Vector3(-delta.z, 0, delta.x);
    if (sideways.lengthSq() < 1e-8) sideways.set(1, 0, 0);
    sideways.normalize().multiplyScalar(Math.min(0.008, delta.length() * 0.015) * (i % 4 ? 1 : -1));
    const mid = a.clone().add(b).multiplyScalar(0.5).add(sideways);
    lines.push(...a.toArray(), ...mid.toArray(), ...mid.toArray(), ...b.toArray());
  }
  edges.dispose();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3));
  geometry.computeBoundingSphere();
  return geometry;
}
