/**
 * What scouts can find at each level, and what it takes to get them there.
 * Odds are percentages in the order of RARITIES and add up to 100.
 */
export interface ScoutLevel {
  odds: readonly [number, number, number, number, number];
  /** Price of the step up to this level. */
  cost: number;
  /** Minutes the scouts need before the new level counts. */
  minutes: number;
}

export const SCOUT_LEVELS = [
  { odds: [100, 0, 0, 0, 0], cost: 0, minutes: 0 },
  { odds: [85, 15, 0, 0, 0], cost: 800, minutes: 2 },
  { odds: [75, 20, 5, 0, 0], cost: 15_000, minutes: 15 },
  { odds: [64, 27, 9, 0, 0], cost: 400_000, minutes: 60 },
  { odds: [54, 31, 13.5, 1.5, 0], cost: 12_000_000, minutes: 3 * 60 },
  { odds: [45, 33, 18, 4, 0], cost: 250_000_000, minutes: 6 * 60 },
  { odds: [37, 33, 22, 7.5, 0.5], cost: 3_500_000_000, minutes: 10 * 60 },
  { odds: [30, 32, 25, 11.5, 1.5], cost: 30_000_000_000, minutes: 16 * 60 },
  { odds: [24, 30, 27, 16, 3], cost: 180_000_000_000, minutes: 24 * 60 },
  { odds: [20, 27, 28, 20, 5], cost: 900_000_000_000, minutes: 36 * 60 },
] as const satisfies readonly ScoutLevel[];

export const TOP_SCOUT_LEVEL = SCOUT_LEVELS.length;

/** Levels count from 1. */
export function scoutLevel(level: number): ScoutLevel {
  return SCOUT_LEVELS[Math.max(1, Math.min(TOP_SCOUT_LEVEL, level)) - 1] as ScoutLevel;
}
