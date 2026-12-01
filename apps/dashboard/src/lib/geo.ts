import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hexToRgb } from './color';
import { hash2 } from './math';
import type { Point3, RoadPath } from './layout';
import type { IslandTerrain } from './terrain';

export interface PartTransform {
  position?: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number] | number;
}

/**
 * Turn any geometry into a non-indexed, vertex-coloured, transformed part
 * ready for `mergeParts`. Parts must share the attribute set, so every part
 * carries position/normal/uv/color.
 */
export function part(geometry: THREE.BufferGeometry, color: string, t: PartTransform = {}): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone();
  geometry.dispose();
  if (!g.attributes.uv) {
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((g.attributes.position as THREE.BufferAttribute).count * 2), 2));
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...(t.rotation ?? [0, 0, 0])));
  const s = typeof t.scale === 'number' ? new THREE.Vector3(t.scale, t.scale, t.scale) : new THREE.Vector3(...(t.scale ?? [1, 1, 1]));
  m.compose(new THREE.Vector3(...(t.position ?? [0, 0, 0])), q, s);
  g.applyMatrix4(m);

  const count = (g.attributes.position as THREE.BufferAttribute).count;
  const [r, gr, b] = hexToRgb(color);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = r;
    colors[i * 3 + 1] = gr;
    colors[i * 3 + 2] = b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // Drop anything mergeGeometries would choke on.
  for (const name of Object.keys(g.attributes)) {
    if (!['position', 'normal', 'uv', 'color'].includes(name)) g.deleteAttribute(name);
  }
  return g;
}

export function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry | null {
  if (parts.length === 0) return null;
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) return null;
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

/** Box part shorthand. */
export function box(w: number, h: number, d: number, color: string, t: PartTransform = {}): THREE.BufferGeometry {
  return part(new THREE.BoxGeometry(w, h, d), color, t);
}

/**
 * Gable (triangular prism) roof: `width` across the gable, `length` along the
 * ridge, sitting on y = 0 (relative to `position`). `pitch` scales the height.
 */
export function gableRoof(
  width: number,
  length: number,
  color: string,
  t: PartTransform = {},
  pitch = 0.62,
): THREE.BufferGeometry {
  const r = width / Math.sqrt(3);
  const geo = new THREE.CylinderGeometry(r, r, length, 3, 1, false, Math.PI / 2);
  geo.rotateZ(Math.PI / 2); // ridge along X, one edge pointing up
  geo.scale(1, pitch, 1);
  geo.translate(0, r * 0.8660254 * pitch, 0); // base onto y = 0
  return part(geo, color, { position: t.position, rotation: t.rotation });
}

/** Pyramid (hip) roof over a square footprint. */
export function hipRoof(width: number, height: number, color: string, t: PartTransform = {}): THREE.BufferGeometry {
  const r = (width / 2) * Math.SQRT2;
  return part(new THREE.ConeGeometry(r, height, 4), color, {
    ...t,
    rotation: [0, Math.PI / 4, 0],
    position: [t.position?.[0] ?? 0, (t.position?.[1] ?? 0) + height / 2, t.position?.[2] ?? 0],
  });
}

/**
 * Build one merged geometry for all road ribbons of an island. Each ribbon
 * hugs the terrain by sampling the height field at its edge vertices.
 */
export function buildRoadsGeometry(
  terrain: IslandTerrain,
  roads: readonly RoadPath[],
  color: string,
  plaza?: { x: number; z: number; radius: number } | null,
): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];
  const [br, bg, bb] = hexToRgb(color);

  for (const road of roads) {
    const pts = road.points;
    if (pts.length < 2) continue;
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const half = road.width / 2;
    let along = 0;

    for (let i = 0; i < pts.length; i++) {
      const p = pts[i] as Point3;
      const prev = pts[Math.max(0, i - 1)] as Point3;
      const next = pts[Math.min(pts.length - 1, i + 1)] as Point3;
      let tx = next.x - prev.x;
      let tz = next.z - prev.z;
      const len = Math.hypot(tx, tz) || 1;
      tx /= len;
      tz /= len;
      const nx = -tz;
      const nz = tx;
      if (i > 0) along += Math.hypot(p.x - prev.x, p.z - prev.z);
      const jitter = 1 + (hash2(Math.round(p.x * 7), Math.round(p.z * 7)) - 0.5) * 0.12;
      for (const side of [-1, 1]) {
        const x = p.x + nx * half * side;
        const z = p.z + nz * half * side;
        const y = terrain.heightAt(x, z) + 0.06;
        positions.push(x, y, z);
        normals.push(0, 1, 0);
        uvs.push(side < 0 ? 0 : 1, along);
        colors.push(br * jitter, bg * jitter, bb * jitter);
      }
      if (i > 0) {
        const a = (i - 1) * 2;
        const b = i * 2;
        // Winding so the face points up (+Y).
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    parts.push(g);
  }

  if (plaza) {
    const disc = new THREE.CircleGeometry(plaza.radius, 20);
    disc.rotateX(-Math.PI / 2);
    const pos = disc.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i) + plaza.x;
      const z = pos.getZ(i) + plaza.z;
      pos.setXYZ(i, x, terrain.heightAt(x, z) + 0.07, z);
    }
    const count = pos.count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = br * 0.92;
      colors[i * 3 + 1] = bg * 0.92;
      colors[i * 3 + 2] = bb * 0.92;
    }
    disc.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(disc);
  }

  return mergeParts(parts);
}

/** A wooden pier reaching from the shore into the water. */
export function buildDockGeometry(dock: { x: number; z: number; rotationY: number; length: number }, wood: string, post: string): THREE.BufferGeometry | null {
  const parts: THREE.BufferGeometry[] = [];
  const L = dock.length;
  const W = 0.55;
  parts.push(box(W, 0.08, L, wood, { position: [0, 0.16, L / 2] }));
  // Plank gaps are suggested by slightly darker cross bars.
  for (let i = 0.3; i < L; i += 0.42) {
    parts.push(box(W + 0.02, 0.02, 0.05, post, { position: [0, 0.205, i] }));
  }
  const posts = [0.4, L * 0.55, L - 0.15];
  for (const z of posts) {
    for (const side of [-1, 1]) {
      parts.push(part(new THREE.CylinderGeometry(0.04, 0.045, 0.6, 5), post, { position: [side * (W / 2 - 0.05), -0.08, z] }));
    }
  }
  const merged = mergeParts(parts);
  if (!merged) return null;
  merged.rotateY(dock.rotationY);
  merged.translate(dock.x, 0, dock.z);
  merged.computeBoundingSphere();
  return merged;
}
