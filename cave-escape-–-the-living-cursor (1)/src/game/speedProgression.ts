import type { DifficultyTier } from './types';

/**
 * Balanced Distance & Speed Progression System — starts at EXACTLY 0.8x!
 * Smooth continuous interpolation across exact user-specified anchors:
 * - 0–500 m       : 0.8x
 * - 500–1,000 m   : 1.0x
 * - 1,000–2,000 m : 1.2x
 * - 2,000–3,000 m : 1.5x
 * - 3,000–5,000 m : 1.8x
 * - 5,000 m+      : 2.2x
 */
export interface SpeedProgressionConfig {
  referenceSpeed: number; // 1.0x base world units/sec
  minMultiplier: number; // Starting speed multiplier (0.8x)
  maxMultiplier: number; // Peak speed multiplier (2.2x)
  metersPerUnit: number; // Meters accumulated per world unit scrolled
  accelerationRate: number; // Smooth exponential tracking speed (per sec)
}

export const DEFAULT_SPEED_CONFIG: SpeedProgressionConfig = {
  referenceSpeed: 10.6, // 0.8x = 8.48 u/s, 1.0x = 10.6 u/s, 2.2x = 23.32 u/s
  minMultiplier: 0.8,
  maxMultiplier: 2.2,
  metersPerUnit: 1.9,
  accelerationRate: 1.75,
};

export interface ProgressionState {
  distanceTravelled: number;
  baseSpeed: number;
  currentSpeed: number;
  maxSpeed: number;
  speedMultiplier: number; // 0.8 .. 2.2
  speedRatio: number; // 0..1 normalized between 0.8x and 2.2x
  difficultyLevel: number; // 1..5
  difficultyTier: DifficultyTier;
  normalizedDifficulty: number; // 0..1 for obstacle spacing/gap scaling
  displaySpeedMps: number; // Player-facing speed readout (m/s)
}

const SPEED_ANCHORS: ReadonlyArray<{ dist: number; mult: number }> = [
  { dist: 0, mult: 0.8 },
  { dist: 500, mult: 1.0 },
  { dist: 1000, mult: 1.2 },
  { dist: 2000, mult: 1.5 },
  { dist: 3000, mult: 1.8 },
  { dist: 5000, mult: 2.2 },
];

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** Smooth continuous multiplier curve hitting exact anchor targets without sudden jumps. */
export function computeSpeedMultiplier(distanceTravelled: number): number {
  if (distanceTravelled <= 0) return SPEED_ANCHORS[0].mult;
  const last = SPEED_ANCHORS[SPEED_ANCHORS.length - 1];
  if (distanceTravelled >= last.dist) return last.mult;

  for (let i = 0; i < SPEED_ANCHORS.length - 1; i++) {
    const a = SPEED_ANCHORS[i];
    const b = SPEED_ANCHORS[i + 1];
    if (distanceTravelled >= a.dist && distanceTravelled < b.dist) {
      const u = (distanceTravelled - a.dist) / (b.dist - a.dist);
      const eased = u * 0.35 + smoothstep01(u) * 0.65;
      return a.mult + (b.mult - a.mult) * eased;
    }
  }
  return last.mult;
}

export function evaluateProgression(
  distanceTravelled: number,
  config: SpeedProgressionConfig = DEFAULT_SPEED_CONFIG
): ProgressionState {
  const speedMultiplier = computeSpeedMultiplier(distanceTravelled);
  const baseSpeed = config.referenceSpeed * config.minMultiplier;
  const maxSpeed = config.referenceSpeed * config.maxMultiplier;
  const currentSpeed = Math.min(maxSpeed, config.referenceSpeed * speedMultiplier);
  const speedRatio = Math.max(
    0,
    Math.min(1, (speedMultiplier - config.minMultiplier) / Math.max(0.01, config.maxMultiplier - config.minMultiplier))
  );

  let difficultyLevel = 1;
  let difficultyTier: DifficultyTier = 'Beginner';
  let normalizedDifficulty = 0;

  if (distanceTravelled < 500) {
    difficultyLevel = 1;
    difficultyTier = 'Beginner';
    normalizedDifficulty = (distanceTravelled / 500) * 0.2;
  } else if (distanceTravelled < 1000) {
    difficultyLevel = 2;
    difficultyTier = 'Explorer';
    normalizedDifficulty = 0.2 + ((distanceTravelled - 500) / 500) * 0.18;
  } else if (distanceTravelled < 2000) {
    difficultyLevel = 3;
    difficultyTier = 'Survivor';
    normalizedDifficulty = 0.38 + ((distanceTravelled - 1000) / 1000) * 0.22;
  } else if (distanceTravelled < 3000) {
    difficultyLevel = 4;
    difficultyTier = 'Veteran';
    normalizedDifficulty = 0.6 + ((distanceTravelled - 2000) / 1000) * 0.2;
  } else {
    difficultyLevel = 5;
    difficultyTier = 'Master';
    normalizedDifficulty = Math.min(1, 0.8 + ((distanceTravelled - 3000) / 2500) * 0.2);
  }

  return {
    distanceTravelled,
    baseSpeed,
    currentSpeed,
    maxSpeed,
    speedMultiplier,
    speedRatio,
    difficultyLevel,
    difficultyTier,
    normalizedDifficulty: Math.max(0, Math.min(1, normalizedDifficulty)),
    displaySpeedMps: Math.round(currentSpeed * config.metersPerUnit),
  };
}
