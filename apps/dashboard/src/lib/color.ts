/**
 * Colour helpers that work on plain hex strings so the layout/terrain code can
 * be unit-tested without a WebGL context.
 */

export type Rgb = readonly [number, number, number];

export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const n = Number.parseInt(full, 16);
  if (Number.isNaN(n)) return [1, 0, 1];
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const to = (v: number) =>
    Math.round(Math.min(1, Math.max(0, v)) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${to(r)}${to(g)}${to(b)}`;
}

export function mixRgb(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

export function mixHex(a: string, b: string, t: number): string {
  const [r, g, bl] = mixRgb(hexToRgb(a), hexToRgb(b), t);
  return rgbToHex(r, g, bl);
}

export function rgbToHsl([r, g, b]: Rgb): [number, number, number] {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

export function hslToRgb(h: number, s: number, l: number): Rgb {
  if (s === 0) return [l, l, l];
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue2rgb(p, q, h + 1 / 3), hue2rgb(p, q, h), hue2rgb(p, q, h - 1 / 3)];
}

/** Shift lightness by `delta` (−1..1), keeping hue and saturation. */
export function lighten(hex: string, delta: number): string {
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  const [r, g, b] = hslToRgb(h, s, Math.min(1, Math.max(0, l + delta)));
  return rgbToHex(r, g, b);
}

/** Scale saturation by `factor`. */
export function saturate(hex: string, factor: number): string {
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  const [r, g, b] = hslToRgb(h, Math.min(1, Math.max(0, s * factor)), l);
  return rgbToHex(r, g, b);
}

/** Deterministic tiny hue/lightness jitter for painterly variation. */
export function jitter(hex: string, amount: number, t: number): string {
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  const [r, g, b] = hslToRgb(
    (h + (t - 0.5) * amount * 0.08 + 1) % 1,
    s,
    Math.min(1, Math.max(0, l + (t - 0.5) * amount)),
  );
  return rgbToHex(r, g, b);
}

export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Pick black or white-ish text for a given background colour. */
export function readableInk(hex: string): string {
  return luminance(hex) > 0.55 ? '#141414' : '#f5f5f5';
}
