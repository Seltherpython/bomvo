import type { Biome, TaskStatus } from '@/types/domain';
import { hexToRgb, type Rgb } from './color';

export interface BiomePalette {
  /** Sea floor far from shore. */
  deep: string;
  /** Sea floor near the shore (seen through the water). */
  shallow: string;
  sand: string;
  grassLow: string;
  grassHigh: string;
  rock: string;
  /** Canopy colours, weighted by order. */
  canopies: string[];
  trunks: string;
  bushes: string[];
  rocks: string[];
  flowers: string[];
  road: string;
  /** Which tree silhouettes dominate this biome. */
  treeMix: { conifer: number; broadleaf: number; palm: number };
  /** Residential wall colours. */
  walls: string[];
  roofs: string[];
  /** Office facade colours. */
  offices: string[];
  /** Window glass tint. */
  glass: string;
}

export const BIOMES: readonly Biome[] = ['meadow', 'autumn', 'pine', 'tropical', 'sakura', 'tundra'];

/** Shared pencil-and-wash palette; biomes vary subtly without breaking the village style. */
function illustratedBiome(grassLow: string, grassHigh: string, canopies: string[], conifer: number): BiomePalette {
  return {
    deep: '#394E34', shallow: '#50664B', sand: '#B5A77A', grassLow, grassHigh,
    rock: '#645C48', canopies, trunks: '#594B37',
    bushes: ['#526436', '#657443', '#737A45'], rocks: ['#51493B', '#645C48', '#746850'],
    flowers: ['#d9c79f', '#e7ad5e', '#b99a78'], road: '#B5A77A',
    treeMix: { conifer, broadleaf: 1 - conifer, palm: 0 },
    walls: ['#D9C79F', '#D7C5A1', '#e0cda7', '#cdbb97'],
    roofs: ['#A4603D', '#986045', '#BD7951'],
    offices: ['#D9C79F', '#D7C5A1', '#d0bc96'], glass: '#E7AD5E',
  };
}

export const BIOME_PALETTES: Record<Biome, BiomePalette> = {
  meadow: illustratedBiome('#737A45', '#6F7645', ['#394D2A', '#526436', '#657443'], 0.75),
  autumn: illustratedBiome('#7A7F48', '#6F7645', ['#526436', '#657443', '#786e3c'], 0.65),
  pine: illustratedBiome('#6F7645', '#626d40', ['#394D2A', '#526436', '#657443'], 0.92),
  tropical: illustratedBiome('#7A7F48', '#697742', ['#526436', '#657443', '#6c7948'], 0.70),
  sakura: illustratedBiome('#777d4c', '#6F7645', ['#526436', '#657443', '#78764c'], 0.70),
  tundra: illustratedBiome('#777d58', '#6b7250', ['#394D2A', '#526436', '#657443'], 0.90),
};

export function biomeForSeed(seed: number): Biome {
  return BIOMES[seed % BIOMES.length] as Biome;
}

export const STATUS_COLORS: Record<TaskStatus, string> = {
  planned: '#8ab4f8',
  working: '#ffb454',
  completed: '#5fd39a',
  failed: '#ff6f6f',
};

export const SESSION_STATUS_COLORS = {
  active: '#5fd39a',
  idle: '#7cc4ff',
  completed: '#9aa6bd',
  disconnected: '#ff6f6f',
} as const;

export interface SceneTheme {
  id: 'dusk' | 'day';
  skyTop: string;
  skyHorizon: string;
  skyBottom: string;
  sunGlow: string;
  sunColor: string;
  sunIntensity: number;
  /** Direction *towards* the sun, normalised. */
  sunDirection: Rgb;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  fillColor: string;
  fillIntensity: number;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  waterColor: string;
  waterOpacity: number;
  waterRoughness: number;
  stars: number;
  cloudColor: string;
  cloudOpacity: number;
  windowGlow: string;
  windowGlowIntensity: number;
}

function normalise(v: [number, number, number]): Rgb {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

export const SCENE_THEMES: Record<'dusk' | 'day', SceneTheme> = {
  dusk: {
    id: 'dusk',
    skyTop: '#070f24',
    skyHorizon: '#142b42',
    skyBottom: '#080f20',
    sunGlow: '#ffd3a0',
    sunColor: '#ffe0bd',
    sunIntensity: 1.65,
    sunDirection: normalise([0.75, 0.42, 0.5]),
    hemiSky: '#b2cde1',
    hemiGround: '#536573',
    hemiIntensity: 0.9,
    fillColor: '#a0d1d9',
    fillIntensity: 0.6,
    fogColor: '#10283a',
    fogNear: 70,
    fogFar: 230,
    waterColor: '#14778a',
    waterOpacity: 0.84,
    waterRoughness: 0.66,
    stars: 0.9,
    cloudColor: '#fff0da',
    cloudOpacity: 0.85,
    windowGlow: '#ffd27a',
    windowGlowIntensity: 2.2,
  },
  day: {
    id: 'day',
    skyTop: '#4f9fe0',
    skyHorizon: '#d7ecf8',
    skyBottom: '#9fc3dc',
    sunGlow: '#fff6e5',
    sunColor: '#fff3dc',
    sunIntensity: 2.05,
    sunDirection: normalise([0.55, 0.8, 0.35]),
    hemiSky: '#bfe0ff',
    hemiGround: '#8a7f6a',
    hemiIntensity: 0.9,
    fillColor: '#cfe6ff',
    fillIntensity: 0.35,
    fogColor: '#cfe2f0',
    fogNear: 90,
    fogFar: 260,
    waterColor: '#2f93bf',
    waterOpacity: 0.82,
    waterRoughness: 0.58,
    stars: 0,
    cloudColor: '#fff7e9',
    cloudOpacity: 0.95,
    windowGlow: '#fff1c9',
    windowGlowIntensity: 0.9,
  },
};

export function sceneThemeFor(theme: 'dark' | 'light'): SceneTheme {
  return theme === 'light' ? SCENE_THEMES.day : SCENE_THEMES.dusk;
}

export const PROJECT_ACCENTS = [
  '#ffb454',
  '#7cc4ff',
  '#5fd39a',
  '#f28cb1',
  '#c6a7ff',
  '#ffd166',
  '#6fd6c8',
  '#ff9f6e',
];

export function projectColorFor(id: string): string {
  // Same spirit as hashString but kept local so the palette stays import-light.
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return PROJECT_ACCENTS[(h >>> 0) % PROJECT_ACCENTS.length] as string;
}

export { hexToRgb };
