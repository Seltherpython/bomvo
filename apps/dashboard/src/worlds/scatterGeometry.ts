import * as THREE from 'three';
import { mergeParts, part } from '@/lib/geo';

/**
 * Geometries for instanced vegetation and props, created once per page.
 * Canopies are white so the per-instance colour tints them; trunks keep
 * their own material colour.
 */
function buildConiferCanopy(): THREE.BufferGeometry {
  // Stacked evergreen tiers, echoing the sculptural reference tree.
  const parts = [
    part(new THREE.ConeGeometry(0.38, 0.42, 7), '#ffffff', { position: [0, 0.51, 0] }),
    part(new THREE.ConeGeometry(0.33, 0.42, 7), '#ffffff', { position: [0, 0.69, 0] }),
    part(new THREE.ConeGeometry(0.27, 0.40, 7), '#ffffff', { position: [0, 0.87, 0] }),
    part(new THREE.ConeGeometry(0.20, 0.40, 7), '#ffffff', { position: [0, 1.04, 0] }),
  ];
  return mergeParts(parts) ?? new THREE.ConeGeometry(0.3, 1, 6);
}

function buildBroadleafCanopy(): THREE.BufferGeometry {
  const parts = [
    part(new THREE.IcosahedronGeometry(0.36, 0), '#ffffff', { position: [0, 0.78, 0], scale: [1, 0.9, 1] }),
    part(new THREE.IcosahedronGeometry(0.26, 0), '#ffffff', { position: [0.18, 0.98, 0.12] }),
    part(new THREE.IcosahedronGeometry(0.22, 0), '#ffffff', { position: [-0.2, 0.95, -0.1] }),
  ];
  return mergeParts(parts) ?? new THREE.IcosahedronGeometry(0.35, 0);
}

function buildPalmCanopy(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    parts.push(
      part(new THREE.BoxGeometry(0.62, 0.03, 0.16), '#ffffff', {
        position: [Math.cos(a) * 0.3, 1.08 - 0.06, Math.sin(a) * 0.3],
        rotation: [0, -a, -0.35 + 0.0],
      }),
    );
  }
  parts.push(part(new THREE.IcosahedronGeometry(0.1, 0), '#ffffff', { position: [0, 1.06, 0] }));
  return mergeParts(parts) ?? new THREE.IcosahedronGeometry(0.3, 0);
}

function buildPalmTrunk(): THREE.BufferGeometry {
  const parts = [
    part(new THREE.CylinderGeometry(0.05, 0.08, 0.45, 5), '#ffffff', { position: [0, 0.22, 0] }),
    part(new THREE.CylinderGeometry(0.045, 0.055, 0.4, 5), '#ffffff', { position: [0.06, 0.6, 0.02], rotation: [0, 0, -0.12] }),
    part(new THREE.CylinderGeometry(0.04, 0.05, 0.35, 5), '#ffffff', { position: [0.14, 0.95, 0.04], rotation: [0, 0, -0.22] }),
  ];
  return mergeParts(parts) ?? new THREE.CylinderGeometry(0.06, 0.08, 1, 5);
}

let cache: {
  coniferTrunk: THREE.BufferGeometry;
  coniferCanopy: THREE.BufferGeometry;
  broadleafTrunk: THREE.BufferGeometry;
  broadleafCanopy: THREE.BufferGeometry;
  palmTrunk: THREE.BufferGeometry;
  palmCanopy: THREE.BufferGeometry;
  bush: THREE.BufferGeometry;
  rock: THREE.BufferGeometry;
  flower: THREE.BufferGeometry;
  lampPost: THREE.BufferGeometry;
  lampHead: THREE.BufferGeometry;
} | null = null;

export function scatterGeometries() {
  if (cache) return cache;
  cache = {
    coniferTrunk: new THREE.CylinderGeometry(0.06, 0.08, 0.45, 5).translate(0, 0.22, 0),
    coniferCanopy: buildConiferCanopy(),
    broadleafTrunk: new THREE.CylinderGeometry(0.07, 0.09, 0.5, 5).translate(0, 0.25, 0),
    broadleafCanopy: buildBroadleafCanopy(),
    palmTrunk: buildPalmTrunk(),
    palmCanopy: buildPalmCanopy(),
    bush: new THREE.IcosahedronGeometry(0.24, 0).scale(1, 0.75, 1).translate(0, 0.16, 0),
    rock: new THREE.DodecahedronGeometry(0.26, 0).translate(0, 0.1, 0),
    flower: new THREE.IcosahedronGeometry(0.045, 0).translate(0, 0.1, 0),
    lampPost: new THREE.CylinderGeometry(0.022, 0.03, 0.6, 5).translate(0, 0.3, 0),
    lampHead: new THREE.BoxGeometry(0.1, 0.1, 0.1).translate(0, 0.62, 0),
  };
  return cache;
}
