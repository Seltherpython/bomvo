import { describe, expect, it } from 'vitest';
import { Rng, hashParts, hashString } from '../random';
import { Noise2D } from '../noise';
import { clamp, smoothstep, hash2 } from '../math';
import { hexToRgb, mixHex, lighten, readableInk } from '../color';

describe('random', () => {
  it('hashes strings deterministically and distinctly', () => {
    expect(hashString('session-a')).toBe(hashString('session-a'));
    expect(hashString('session-a')).not.toBe(hashString('session-b'));
    expect(hashParts('a', 1)).toBe(hashParts('a', 1));
    expect(hashParts('a', 1)).not.toBe(hashParts('a', 2));
  });

  it('produces the same sequence for the same seed', () => {
    const a = new Rng('seed');
    const b = new Rng('seed');
    const seqA = Array.from({ length: 20 }, () => a.next());
    const seqB = Array.from({ length: 20 }, () => b.next());
    expect(seqA).toEqual(seqB);
    expect(seqA.every((v) => v >= 0 && v < 1)).toBe(true);
  });

  it('respects ranges and integer bounds', () => {
    const rng = new Rng(42);
    for (let i = 0; i < 200; i++) {
      const v = rng.range(2, 5);
      expect(v).toBeGreaterThanOrEqual(2);
      expect(v).toBeLessThan(5);
      const n = rng.int(1, 3);
      expect([1, 2, 3]).toContain(n);
    }
    expect(rng.pick([7, 8, 9])).toBeGreaterThanOrEqual(7);
  });
});

describe('noise', () => {
  it('is deterministic for a seed and bounded', () => {
    const a = new Noise2D('x');
    const b = new Noise2D('x');
    for (let i = 0; i < 50; i++) {
      const v = a.noise(i * 0.37, -i * 0.11);
      expect(v).toBe(b.noise(i * 0.37, -i * 0.11));
      expect(Math.abs(v)).toBeLessThanOrEqual(1.0001);
      expect(Math.abs(a.fbm(i * 0.2, i * 0.3))).toBeLessThanOrEqual(1.0001);
    }
  });
});

describe('math & color', () => {
  it('clamps and smoothsteps', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(smoothstep(0, 1, 0)).toBe(0);
    expect(smoothstep(0, 1, 1)).toBe(1);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5);
    expect(hash2(3, 4)).toBe(hash2(3, 4));
  });

  it('converts and adjusts colours', () => {
    expect(hexToRgb('#ff8000')).toEqual([1, 128 / 255, 0]);
    expect(mixHex('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(lighten('#808080', 0.2)).not.toBe('#808080');
    expect(readableInk('#ffffff')).toBe('#141414');
    expect(readableInk('#000000')).toBe('#f5f5f5');
  });
});
