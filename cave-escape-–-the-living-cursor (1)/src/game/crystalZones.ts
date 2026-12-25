import type { CrystalZoneId } from './types';

export interface CrystalZoneConfig {
  id: CrystalZoneId;
  name: string;
  accentHex: string;
  fogHex: number;
  fogDensity: number;
  rockTint: number;
  liquidColor: number;
  liquidEmissive: number;
  liquidIntensity: number;
  shaftHex: number;
  shaftOpacity: number;
  keyLightHex: number;
  hemiSkyHex: number;
  rimLightHex: number;
}

export const CRYSTAL_ZONE_SPAN_METERS = 220;

export const CRYSTAL_ZONE_ORDER: CrystalZoneId[] = [
  'forest',
  'lake',
  'bridge',
  'ruins',
  'tunnel',
  'chamber',
  'waterfall',
  'valley',
];

/**
 * 8 genuinely distinct sub-environments inside the FREE Crystal Cave map.
 * Players smoothly transition through each area as distance grows — zero extra purchases required!
 */
export const CRYSTAL_ZONES: Record<CrystalZoneId, CrystalZoneConfig> = {
  forest: {
    id: 'forest',
    name: 'Crystal Forest',
    accentHex: '#38bdf8',
    fogHex: 0x0b162a,
    fogDensity: 0.018,
    rockTint: 0x5c6b82,
    liquidColor: 0x102c46,
    liquidEmissive: 0x0c4a6e,
    liquidIntensity: 0.35,
    shaftHex: 0x67e8f9,
    shaftOpacity: 0.14,
    keyLightHex: 0xe0f2fe,
    hemiSkyHex: 0x6f94c4,
    rimLightHex: 0x9f7ce8,
  },
  lake: {
    id: 'lake',
    name: 'Underground Lake',
    accentHex: '#2dd4bf',
    fogHex: 0x071d2c,
    fogDensity: 0.016,
    rockTint: 0x4f6c80,
    liquidColor: 0x0f5f73,
    liquidEmissive: 0x0e7490,
    liquidIntensity: 0.68,
    shaftHex: 0x5eead4,
    shaftOpacity: 0.2,
    keyLightHex: 0xcffafe,
    hemiSkyHex: 0x58a6b8,
    rimLightHex: 0x38bdf8,
  },
  bridge: {
    id: 'bridge',
    name: 'Crystal Bridge',
    accentHex: '#a5b4fc',
    fogHex: 0x101730,
    fogDensity: 0.017,
    rockTint: 0x5d6487,
    liquidColor: 0x1b2447,
    liquidEmissive: 0x3730a3,
    liquidIntensity: 0.44,
    shaftHex: 0x818cf8,
    shaftOpacity: 0.16,
    keyLightHex: 0xe0e7ff,
    hemiSkyHex: 0x7b89c4,
    rimLightHex: 0xc084fc,
  },
  ruins: {
    id: 'ruins',
    name: 'Ancient Crystal Ruins',
    accentHex: '#cbd5e1',
    fogHex: 0x111827,
    fogDensity: 0.019,
    rockTint: 0x686e7d,
    liquidColor: 0x1c2b3c,
    liquidEmissive: 0x1e40af,
    liquidIntensity: 0.34,
    shaftHex: 0x93c5fd,
    shaftOpacity: 0.14,
    keyLightHex: 0xf1f5f9,
    hemiSkyHex: 0x8a9cb8,
    rimLightHex: 0x60a5fa,
  },
  tunnel: {
    id: 'tunnel',
    name: 'Glowing Crystal Tunnel',
    accentHex: '#c084fc',
    fogHex: 0x130e2b,
    fogDensity: 0.021,
    rockTint: 0x564c78,
    liquidColor: 0x26154a,
    liquidEmissive: 0x7e22ce,
    liquidIntensity: 0.62,
    shaftHex: 0xc084fc,
    shaftOpacity: 0.18,
    keyLightHex: 0xe9d5ff,
    hemiSkyHex: 0x8f6ac4,
    rimLightHex: 0x38bdf8,
  },
  chamber: {
    id: 'chamber',
    name: 'Deep Crystal Chamber',
    accentHex: '#60a5fa',
    fogHex: 0x081024,
    fogDensity: 0.019,
    rockTint: 0x455373,
    liquidColor: 0x0b2244,
    liquidEmissive: 0x1d4ed8,
    liquidIntensity: 0.52,
    shaftHex: 0x60a5fa,
    shaftOpacity: 0.15,
    keyLightHex: 0xdbeafe,
    hemiSkyHex: 0x587bb8,
    rimLightHex: 0xa78bfa,
  },
  waterfall: {
    id: 'waterfall',
    name: 'Hidden Waterfall',
    accentHex: '#67e8f9',
    fogHex: 0x0a212e,
    fogDensity: 0.018,
    rockTint: 0x506e7d,
    liquidColor: 0x0d5870,
    liquidEmissive: 0x0284c7,
    liquidIntensity: 0.65,
    shaftHex: 0xbae6fd,
    shaftOpacity: 0.22,
    keyLightHex: 0xe6f8ff,
    hemiSkyHex: 0x78bdd4,
    rimLightHex: 0x2dd4bf,
  },
  valley: {
    id: 'valley',
    name: 'Giant Crystal Valley',
    accentHex: '#7dd3fc',
    fogHex: 0x0c1a36,
    fogDensity: 0.014,
    rockTint: 0x5e7094,
    liquidColor: 0x123b66,
    liquidEmissive: 0x2563eb,
    liquidIntensity: 0.54,
    shaftHex: 0x7dd3fc,
    shaftOpacity: 0.18,
    keyLightHex: 0xf0f9ff,
    hemiSkyHex: 0x80a6de,
    rimLightHex: 0xc4b5fd,
  },
};

export function getCrystalZoneForDistance(distanceMeters: number): CrystalZoneConfig {
  const idx = Math.floor(Math.max(0, distanceMeters) / CRYSTAL_ZONE_SPAN_METERS) % CRYSTAL_ZONE_ORDER.length;
  return CRYSTAL_ZONES[CRYSTAL_ZONE_ORDER[idx]];
}
