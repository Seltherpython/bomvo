import * as THREE from 'three';
import { BIOME_PALETTES, type BiomePalette } from './palette';
import { hexToRgb, mixRgb, rgbToHsl, hslToRgb, type Rgb } from './color';
import { clamp, smoothstep, hash2 } from './math';
import { Noise2D } from './noise';
import { hashParts } from './random';
import { sag } from './globe';
import type { IslandSpec } from './island';

/** Terrain above this height counts as dry land. */
export const LAND_THRESHOLD = 0.12;

/**
 * Continuous height field for one island. Local coordinates: the island
 * centre is (0, 0) in XZ, y = 0 is the water line.
 */
export class IslandTerrain {
  readonly spec: IslandSpec;
  readonly palette: BiomePalette;
  /** World-space extent of the terrain square (edge length). */
  readonly size: number;
  /**
   * Radius of the globe the island is bent onto (0 = flat). Heights drop by
   * the sphere's sag away from the centre so the island becomes a cap.
   */
  readonly curvature: number;

  private readonly coastNoise: Noise2D;
  private readonly hillNoise: Noise2D;
  private readonly detailNoise: Noise2D;
  private readonly phase: number;

  constructor(spec: IslandSpec, curvature = 0) {
    this.spec = spec;
    this.palette = BIOME_PALETTES[spec.biome];
    this.size = spec.radius * 2.5;
    this.curvature = curvature > 0 ? curvature : 0;
    this.coastNoise = new Noise2D(hashParts('coast', spec.seed));
    this.hillNoise = new Noise2D(hashParts('hills', spec.seed));
    this.detailNoise = new Noise2D(hashParts('detail', spec.seed));
    this.phase = (spec.seed % 1000) / 1000 * Math.PI * 2;
  }

  /** Terrain height at local (x, z). Negative values are under water. */
  /**
   * Height relative to the local sea surface, ignoring the globe's curvature.
   * Use for "is this land / how steep" questions and for colouring.
   */
  landHeightAt(x: number, z: number): number {
    const { radius, heightScale } = this.spec;
    const d = Math.hypot(x, z / 0.86) / radius;

    // Irregular coastline. Noise uses absolute frequencies so an island keeps
    // its shape when its radius grows (land expands instead of re-rolling).
    const coast = this.coastNoise.fbm(x * 0.09 + 7.3, z * 0.09 - 2.1, 3, 2, 0.5);
    const dWobbled = d + coast * 0.17;
    const shape = 1 - smoothstep(0.6, 1.0, dWobbled);

    // Rolling hills with a bit of high-frequency detail.
    const hills = this.hillNoise.fbm(x * 0.16, z * 0.16, 4, 2.1, 0.5);
    const detail = this.detailNoise.noise(x * 0.5, z * 0.5) * 0.08;
    const ridge = 0.55 + 0.75 * (hills * 0.5 + 0.5);

    let h = shape * (0.3 + 0.7 * shape) * ridge * heightScale + shape * detail * heightScale;

    // Flatten the town core slightly so buildings sit comfortably.
    const core = 1 - smoothstep(0.05, 0.6, d);
    h *= 1 - 0.42 * core;

    // Shelf that drops into the sea beyond the coastline.
    const shelf = (1 - shape) * (0.45 + 0.75 * smoothstep(1.0, 1.6, dWobbled));
    h -= shelf;

    // A gentle swell so islands are not perfectly level at the beach.
    h += Math.sin(Math.atan2(z, x) * 3 + this.phase) * 0.03 * shape;

    return h;
  }

  /**
   * Height in island-local space (origin at the island centre, +Y = surface
   * normal): the land height minus the globe's sag, so the coast meets the
   * water sphere exactly where `landHeightAt` crosses zero.
   */
  heightAt(x: number, z: number): number {
    const h = this.landHeightAt(x, z);
    if (this.curvature <= 0) return h;
    return h - sag(Math.hypot(x, z), this.curvature);
  }

  /** Unit surface normal at (x, z) — includes the globe's curvature. */
  normalAt(x: number, z: number, eps = 0.35): [number, number, number] {
    const dx = (this.heightAt(x + eps, z) - this.heightAt(x - eps, z)) / (2 * eps);
    const dz = (this.heightAt(x, z + eps) - this.heightAt(x, z - eps)) / (2 * eps);
    const len = Math.hypot(dx, 1, dz);
    return [-dx / len, 1 / len, -dz / len];
  }

  /** Approximate gradient magnitude of the land at (x, z), without curvature. */
  slopeAt(x: number, z: number, eps = 0.3): number {
    const dx = (this.landHeightAt(x + eps, z) - this.landHeightAt(x - eps, z)) / (2 * eps);
    const dz = (this.landHeightAt(x, z + eps) - this.landHeightAt(x, z - eps)) / (2 * eps);
    return Math.hypot(dx, dz);
  }

  isLand(x: number, z: number): boolean {
    return this.landHeightAt(x, z) > LAND_THRESHOLD;
  }

  /** True when a building of the given footprint could stand here. */
  isBuildable(x: number, z: number, maxSlope = 0.55): boolean {
    const h = this.landHeightAt(x, z);
    if (h < LAND_THRESHOLD + 0.05) return false;
    if (h > this.spec.heightScale * 0.92) return false;
    return this.slopeAt(x, z) < maxSlope;
  }

  /** Surface colour as linear-ish RGB floats for a height/slope pair. */
  surfaceColor(h: number, slope: number, variation = 0.5): Rgb {
    const p = this.palette;
    const hs = this.spec.heightScale;
    let c: Rgb;
    if (h < -0.55) {
      c = hexToRgb(p.deep);
    } else if (h < -0.08) {
      c = mixRgb(hexToRgb(p.deep), hexToRgb(p.shallow), (h + 0.55) / 0.47);
    } else if (h < 0.02) {
      c = mixRgb(hexToRgb(p.shallow), hexToRgb(p.sand), (h + 0.08) / 0.1);
    } else if (h < 0.30) {
      c = hexToRgb(p.sand);
    } else if (h < 0.48) {
      c = mixRgb(hexToRgb(p.sand), hexToRgb(p.grassLow), (h - 0.30) / 0.18);
    } else {
      c = mixRgb(hexToRgb(p.grassLow), hexToRgb(p.grassHigh), clamp((h - 0.48) / (hs * 0.7), 0, 1));
    }

    if (h > 0.1) {
      const rockiness = clamp((slope - 0.48) / 0.55, 0, 1) * 0.88 + clamp((h - hs * 0.8) / (hs * 0.2), 0, 1) * 0.4;
      if (rockiness > 0) c = mixRgb(c, hexToRgb(p.rock), clamp(rockiness, 0, 1));
    }

    // Painterly per-face variation.
    const [hue, sat, light] = rgbToHsl(c);
    const dl = (variation - 0.5) * 0.035;
    return hslToRgb(hue, sat, clamp(light + dl, 0, 1));
  }

  /**
   * Build a flat-shaded, vertex-coloured terrain mesh. Non-indexed so every
   * triangle gets its own normal and colour — the low-poly look.
   */
  buildGeometry(segments = this.defaultSegments()): THREE.BufferGeometry {
    const plane = new THREE.PlaneGeometry(this.size, this.size, segments, segments);
    plane.rotateX(-Math.PI / 2);
    const pos = plane.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, this.heightAt(x, z));
    }
    const flat = plane.toNonIndexed();
    plane.dispose();

    const fpos = flat.attributes.position as THREE.BufferAttribute;
    const count = fpos.count;
    const colors = new Float32Array(count * 3);
    const cx = Math.round(this.spec.seed % 997);

    const rel = (i: number) => {
      const y = fpos.getY(i);
      return this.curvature > 0 ? y + sag(Math.hypot(fpos.getX(i), fpos.getZ(i)), this.curvature) : y;
    };
    for (let f = 0; f < count; f += 3) {
      const h0 = rel(f);
      const h1 = rel(f + 1);
      const h2 = rel(f + 2);
      const h = (h0 + h1 + h2) / 3;
      const mx = (fpos.getX(f) + fpos.getX(f + 1) + fpos.getX(f + 2)) / 3;
      const mz = (fpos.getZ(f) + fpos.getZ(f + 1) + fpos.getZ(f + 2)) / 3;
      // Slope from the triangle itself (cheap and exact for the face).
      const e1x = fpos.getX(f + 1) - fpos.getX(f);
      const e1y = h1 - h0;
      const e1z = fpos.getZ(f + 1) - fpos.getZ(f);
      const e2x = fpos.getX(f + 2) - fpos.getX(f);
      const e2y = h2 - h0;
      const e2z = fpos.getZ(f + 2) - fpos.getZ(f);
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      const len = Math.hypot(nx, ny, nz) || 1;
      const slope = Math.hypot(nx / len, nz / len) / Math.max(0.0001, Math.abs(ny / len));

      const variation = hash2(mx * 10 + cx, mz * 10);
      const [r, g, b] = this.surfaceColor(h, slope, variation);
      for (let k = 0; k < 3; k++) {
        colors[(f + k) * 3] = r;
        colors[(f + k) * 3 + 1] = g;
        colors[(f + k) * 3 + 2] = b;
      }
    }

    flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    flat.computeVertexNormals();
    flat.computeBoundingSphere();
    return flat;
  }

  defaultSegments(): number {
    return clamp(Math.round(this.size / 0.5), 24, 84);
  }
}

