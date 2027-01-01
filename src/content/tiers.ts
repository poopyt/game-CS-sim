/**
 * Talent tiers. Talent is found by scouts and never sold.
 * `strength` multiplies every attribute; `odds` is the relative chance a scout
 * turns one up before any scouting bonus.
 *
 * Better players only consider clubs that have proved something, so each tier
 * waits for a league. That makes climbing exciting, and stops a lucky find on
 * day one from flattening the whole curve.
 */
export interface TierDef {
  name: string;
  strength: number;
  odds: number;
  /** Signing fee, in minutes of the league's base income. */
  feeMinutes: number;
  /** Career-best ladder rank at which these players start taking your calls. */
  unlockRank: number;
}

export const TIERS = [
  { name: 'Ladder Kid', strength: 1.0, odds: 80, feeMinutes: 0.5, unlockRank: 0 },
  { name: 'Grinder', strength: 1.25, odds: 17, feeMinutes: 2, unlockRank: 0 },
  { name: 'Semi-Pro', strength: 1.55, odds: 2.6, feeMinutes: 8, unlockRank: 4 },
  { name: 'Pro', strength: 1.95, odds: 0.35, feeMinutes: 30, unlockRank: 9 },
  { name: 'Star', strength: 2.4, odds: 0.04, feeMinutes: 90, unlockRank: 15 },
  { name: 'Generational', strength: 3.0, odds: 0.0035, feeMinutes: 240, unlockRank: 21 },
] as const satisfies readonly TierDef[];

export const TOP_TIER = TIERS.length - 1;

export function tier(index: number): TierDef {
  return TIERS[Math.max(0, Math.min(TOP_TIER, index))] as TierDef;
}
