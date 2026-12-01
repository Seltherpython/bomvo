import * as THREE from 'three';
import type { TaskSize, TaskStatus } from '@/types/domain';
import type { BiomePalette } from '@/lib/palette';
import { STATUS_COLORS } from '@/lib/palette';
import { box, gableRoof, hipRoof, mergeParts, part } from '@/lib/geo';
import { lighten, saturate } from '@/lib/color';

export interface BuildingGeometry {
  /** Vertex-coloured solid parts (walls, roofs, plinths, scaffolds, flags). */
  solid: THREE.BufferGeometry;
  /** Window panes and other parts that glow; same transform as `solid`. */
  glow: THREE.BufferGeometry | null;
  /** Total height above the plinth, for camera framing and labels. */
  height: number;
}

export interface BuildingGeometryOptions {
  size: TaskSize;
  variant: number;
  palette: BiomePalette;
  projectColor: string;
  status: TaskStatus;
  /** Extra facade detail is generated only for close, visible buildings. */
  detail?: boolean;
}

const DOOR = '#514539';
const PLINTH = '#A39778';
const SCAFFOLD = '#9C7C57';
const TRIM = '#514539';

function pick<T>(items: readonly T[], index: number): T {
  return items[((index % items.length) + items.length) % items.length] as T;
}

function mood(color: string, status: TaskStatus): string {
  if (status === 'failed') return lighten(saturate(color, 0.35), -0.2);
  if (status === 'working') return lighten(color, -0.04);
  return color;
}

function windowsForBox(
  parts: THREE.BufferGeometry[],
  frames: THREE.BufferGeometry[],
  glass: string,
  w: number,
  h: number,
  d: number,
  cy: number,
  floors: number,
  perFacad: number,
  detail: boolean,
): void {
  const wh = Math.min(0.18, (h / floors) * 0.45);
  const ww = Math.min(0.16, (w / (perFacad + 1)) * 0.6);
  for (let f = 0; f < floors; f++) {
    const y = cy - h / 2 + (h / floors) * (f + 0.5);
    for (let i = 0; i < perFacad; i++) {
      const t = (i + 1) / (perFacad + 1);
      const x = -w / 2 + w * t;
      // Deep teal frames surround the warm glass, like miniature workshops.
      for (const side of [-1, 1]) {
        frames.push(box(ww + 0.065, wh + 0.065, 0.025, TRIM, { position: [x, y, side * (d / 2 + 0.008)] }));
        frames.push(box(0.025, wh + 0.065, ww + 0.065, TRIM, { position: [side * (w / 2 + 0.008), y, -d / 2 + d * t] }));
      }
      if (detail) {
        // Window mullions and projecting sills remain distinct even on zoom.
        for (const side of [-1, 1]) {
          const zFace = side * (d / 2 + 0.043);
          const xFace = side * (w / 2 + 0.043);
          const z = -d / 2 + d * t;
          frames.push(box(0.022, wh, 0.012, TRIM, { position: [x, y, zFace] }));
          frames.push(box(ww, 0.02, 0.012, TRIM, { position: [x, y, zFace] }));
          frames.push(box(ww + 0.08, 0.035, 0.06, '#d4b894', { position: [x, y - wh / 2 - 0.03, zFace] }));
          frames.push(box(0.012, wh, 0.022, TRIM, { position: [xFace, y, z] }));
          frames.push(box(0.012, 0.02, ww, TRIM, { position: [xFace, y, z] }));
          frames.push(box(0.06, 0.035, ww + 0.08, '#d4b894', { position: [xFace, y - wh / 2 - 0.03, z] }));
        }
      }
      // front & back
      parts.push(box(ww, wh, 0.02, glass, { position: [x, y, d / 2 + 0.025] }));
      parts.push(box(ww, wh, 0.02, glass, { position: [x, y, -d / 2 - 0.025] }));
      // sides
      const z = -d / 2 + d * t;
      parts.push(box(0.02, wh, ww, glass, { position: [w / 2 + 0.025, y, z] }));
      parts.push(box(0.02, wh, ww, glass, { position: [-w / 2 - 0.025, y, z] }));
    }
  }
}

/** Raised roof seams and a ridge cap, sized to the existing gable geometry. */
function gableDetails(parts: THREE.BufferGeometry[], width: number, length: number, y: number, x = 0, z = 0, turn = 0): void {
  const roofHeight = width * 0.62 / Math.sqrt(3);
  const top = roofHeight * 1.8660254;
  const edge = roofHeight * 0.3660254;
  const local = (lx: number, lz: number): [number, number] => [x + lx * Math.cos(turn) + lz * Math.sin(turn), z - lx * Math.sin(turn) + lz * Math.cos(turn)];
  const ridge = local(0, 0);
  parts.push(box(length + 0.04, 0.045, 0.06, '#663c32', { position: [ridge[0], y + top + 0.02, ridge[1]], rotation: [0, turn, 0] }));
  // Narrow dark strokes run down the roof pitch, like the individual tiles
  // in the illustrated village. They remain part of the close-up detail LOD.
  const rise = top - edge;
  const run = width * 0.5;
  const slopeLength = Math.hypot(run, rise);
  const pitch = Math.atan2(rise, run);
  const strokes = Math.max(3, Math.round(length / 0.19));
  for (const side of [-1, 1]) {
    for (let i = 1; i < strokes; i++) {
      const lx = -length / 2 + length * i / strokes;
      const stroke = box(0.018, 0.018, slopeLength, '#633d2d', {
        position: [lx, y + (top + edge) / 2 + 0.015, side * run / 2],
        rotation: [side * pitch, 0, 0],
      });
      stroke.rotateY(turn);
      stroke.translate(x, 0, z);
      parts.push(stroke);
    }
    for (const fraction of [0.32, 0.64, 0.9]) {
      const offset = side * width * 0.5 * fraction;
      const [px, pz] = local(0, offset);
      parts.push(box(length + 0.01, 0.018, 0.025, '#8a4a39', {
        position: [px, y + top - (top - edge) * fraction + 0.02, pz],
        rotation: [0, turn, 0],
      }));
    }
  }
}

function house(opt: BuildingGeometryOptions, rng: () => number): { solid: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[]; height: number } {
  const { palette, variant, status } = opt;
  const wall = mood(pick(palette.walls, variant + Math.floor(rng() * 2)), status);
  const roofColor = mood(pick(palette.roofs, variant), status);
  const solid: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];

  const w = 0.82 + rng() * 0.18;
  const d = 0.74 + rng() * 0.18;
  const h = 0.62 + rng() * 0.22;

  // Layered sandstone foundation, teal doorstep and trim.
  solid.push(box(w * 0.32, 0.08, 0.16, '#d6b88d', { position: [0, 0.03, d / 2 + 0.06] }));
  solid.push(box(w + 0.14, 0.26, d + 0.14, PLINTH, { position: [0, -0.07, 0] }));

  if (variant % 3 === 0) {
    solid.push(box(w, h, d, wall, { position: [0, h / 2, 0] }));
    solid.push(gableRoof(d + 0.18, w + 0.18, roofColor, { position: [0, h, 0] }));
    if (opt.detail) gableDetails(solid, d + 0.18, w + 0.18, h);
    solid.push(box(0.1, 0.34, 0.1, mood('#b9776a', status), { position: [w * 0.28, h + 0.25, -d * 0.15] }));
    solid.push(box(0.18, 0.28, 0.03, DOOR, { position: [-w * 0.18, 0.14, d / 2 + 0.01] }));
    windowsForBox(glow, solid, '#E7AD5E', w, h, d, h * 0.58, 1, 2, !!opt.detail);
    return { solid, glow, height: h + 0.55 };
  }

  if (variant % 3 === 1) {
    const H = h * 1.75;
    solid.push(box(w, H, d, wall, { position: [0, H / 2, 0] }));
    // A trim band between floors.
    solid.push(box(w + 0.04, 0.05, d + 0.04, TRIM, { position: [0, H * 0.52, 0] }));
    solid.push(hipRoof(Math.max(w, d) + 0.16, 0.42, roofColor, { position: [0, H, 0] }));
    if (opt.detail) solid.push(box(0.16, 0.08, 0.16, '#714536', { position: [0, H + 0.43, 0] }));
    solid.push(box(0.1, 0.3, 0.1, mood('#b9776a', status), { position: [-w * 0.25, H + 0.3, d * 0.1] }));
    solid.push(box(0.18, 0.28, 0.03, DOOR, { position: [w * 0.1, 0.14, d / 2 + 0.01] }));
    windowsForBox(glow, solid, '#E7AD5E', w, H - 0.3, d, H * 0.5 + 0.15, 2, 2, !!opt.detail);
    return { solid, glow, height: H + 0.45 };
  }

  // L-shaped cottage.
  const wA = w * 0.62;
  const dA = d;
  const wB = w * 0.5;
  const dB = d * 0.55;
  solid.push(box(wA, h, dA, wall, { position: [-w / 2 + wA / 2, h / 2, 0] }));
  solid.push(gableRoof(dA + 0.16, wA + 0.16, roofColor, { position: [-w / 2 + wA / 2, h, 0] }));
  if (opt.detail) gableDetails(solid, dA + 0.16, wA + 0.16, h, -w / 2 + wA / 2);
  const hB = h * 0.85;
  const bx = w / 2 - wB / 2;
  const bz = d / 2 - dB / 2;
  solid.push(box(wB, hB, dB, lighten(wall, -0.05), { position: [bx, hB / 2, bz] }));
  solid.push(gableRoof(wB + 0.16, dB + 0.16, roofColor, { position: [bx, hB, bz], rotation: [0, Math.PI / 2, 0] }));
  if (opt.detail) gableDetails(solid, wB + 0.16, dB + 0.16, hB, bx, bz, Math.PI / 2);
  solid.push(box(0.16, 0.26, 0.03, DOOR, { position: [bx, 0.13, bz + dB / 2 + 0.01] }));
  const solidStart = solid.length;
  const glowStart = glow.length;
  windowsForBox(glow, solid, '#E7AD5E', wA, h, dA, h * 0.58, 1, 1, !!opt.detail);
  // This wing is offset from the building origin; its windows must follow it.
  const wingX = -w / 2 + wA / 2;
  for (const part of solid.slice(solidStart)) part.translate(wingX, 0, 0);
  for (const part of glow.slice(glowStart)) part.translate(wingX, 0, 0);
  return { solid, glow, height: h + 0.5 };
}

function office(opt: BuildingGeometryOptions, rng: () => number): { solid: THREE.BufferGeometry[]; glow: THREE.BufferGeometry[]; height: number } {
  const { palette, variant, status } = opt;
  const wall = mood(pick(palette.offices, variant), status);
  const roof = mood(pick(palette.roofs, variant), status);
  const solid: THREE.BufferGeometry[] = [];
  const glow: THREE.BufferGeometry[] = [];
  // One coherent field-station silhouette with small seeded variations. All
  // parts share one origin, so windows and canopies cannot float off a wing.
  const w = 1.24 + rng() * 0.12;
  const d = 1.04 + rng() * 0.10;
  const h = 1.40 + rng() * 0.22;
  solid.push(box(w + 0.18, 0.22, d + 0.18, PLINTH, { position: [0, 0.03, 0] }));
  solid.push(box(w, h, d, wall, { position: [0, 0.14 + h / 2, 0] }));
  solid.push(box(w + 0.035, 0.06, d + 0.035, TRIM, { position: [0, 0.14 + h * 0.52, 0] }));
  const roofY = 0.14 + h;
  solid.push(gableRoof(d + 0.16, w + 0.16, roof, { position: [0, roofY, 0] }));
  if (opt.detail) gableDetails(solid, d + 0.16, w + 0.16, roofY);
  // Doorway and a modest projecting timber canopy supported by two posts.
  solid.push(box(0.25, 0.40, 0.035, DOOR, { position: [0, 0.34, d / 2 + 0.022] }));
  solid.push(box(0.56, 0.07, 0.25, roof, { position: [0, 0.67, d / 2 + 0.14] }));
  for (const side of [-1, 1]) {
    solid.push(box(0.045, 0.60, 0.045, TRIM, { position: [side * 0.23, 0.33, d / 2 + 0.24] }));
  }
  solid.push(box(0.48, 0.08, 0.18, '#B5A77A', { position: [0, 0.08, d / 2 + 0.12] }));
  windowsForBox(glow, solid, '#E7AD5E', w, h - 0.24, d, 0.14 + h / 2 + 0.12, 2, 2, !!opt.detail);
  const roofWidth = d + 0.16;
  const roofTop = roofY + roofWidth * 0.62 / Math.sqrt(3) * 1.8660254;
  // A small roof lantern, large enough to read without obscuring the roof.
  solid.push(box(0.22, 0.20, 0.22, TRIM, { position: [0, roofTop + 0.08, 0] }));
  solid.push(box(0.25, 0.05, 0.25, roof, { position: [0, roofTop + 0.20, 0] }));
  glow.push(box(0.11, 0.10, 0.23, '#E7AD5E', { position: [0, roofTop + 0.09, 0] }));
  return { solid, glow, height: roofTop + 0.23 };
}

/**
 * Build the geometry for one task building. Everything is deterministic in
 * `(size, variant, status, seed)`; the status changes colours (and adds
 * scaffolding or a flag), never the silhouette.
 */
export function buildBuildingGeometry(opt: BuildingGeometryOptions, seed: number): BuildingGeometry {
  let s = seed >>> 0;
  const rng = () => {
    // xorshift32 — tiny and good enough for silhouette variation.
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
  const built = opt.size === 'large' ? office(opt, rng) : house(opt, rng);
  const { solid, glow, height } = built;

  if (opt.status === 'working') {
    // A small timber workbench instead of a floating cage around the building.
    const x = opt.size === 'large' ? 0.79 : 0.58;
    solid.push(box(0.28, 0.045, 0.34, SCAFFOLD, { position: [x, 0.27, 0] }));
    for (const z of [-0.12, 0.12]) {
      solid.push(box(0.035, 0.27, 0.035, SCAFFOLD, { position: [x, 0.135, z] }));
    }
  }

  if (opt.status === 'completed') {
    // A pennant in the status colour marks finished work.
    const px = opt.size === 'large' ? 0.3 : 0.25;
    solid.push(part(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 4), '#e8e2d6', { position: [px, height + 0.2, -0.15] }));
    solid.push(box(0.2, 0.12, 0.01, STATUS_COLORS.completed, { position: [px + 0.11, height + 0.36, -0.15] }));
  }

  const mergedSolid = mergeParts(solid);
  const mergedGlow = mergeParts(glow);
  if (!mergedSolid) {
    // Should never happen, but keep the type honest.
    return { solid: new THREE.BoxGeometry(0.5, 0.5, 0.5), glow: null, height: 0.5 };
  }
  return { solid: mergedSolid, glow: mergedGlow, height };
}
