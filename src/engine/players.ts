import { BALANCE } from '../balance/config.ts';
import { makeHandle, OUR_WORDS } from '../content/names.ts';
import { rarity } from '../content/rarities.ts';
import { ROLES, type RoleId } from '../content/roles.ts';
import { eachStat, STAT_IDS, type StatId, type Stats } from '../content/stats.ts';
import { roleRating } from './match.ts';
import type { Rng } from './rng.ts';
import type { Player } from './state.ts';

/** How a stat usually compares with the Power of somebody in a position. */
export function build(role: RoleId, stat: StatId): number {
  const { weights } = ROLES[role];
  let middle = 0;
  for (const s of STAT_IDS) middle += weights[s] * weights[s];
  return 1 + BALANCE.players.profile * (weights[stat] - middle);
}

/**
 * Five stats for somebody of a given Power in their position: the usual build
 * for the position, with a character of their own.
 */
export function rollStats(rng: Rng, role: RoleId, power: number, variation = BALANCE.players.variation): Stats {
  const raw = eachStat((stat) => power * build(role, stat) * (1 + variation * rng.bell()));
  const off = power - roleRating(raw, role);
  return eachStat((stat) => Math.max(1, Math.round(raw[stat] + off)));
}

/** Somebody new, whose name is not confused with anybody in `known`. */
export function rollPlayer(rng: Rng, id: number, role: RoleId, level: number, known: readonly Player[]): Player {
  return {
    id,
    handle: makeHandle(rng, OUR_WORDS, known.map((p) => p.handle)),
    role,
    rarity: level,
    stats: rollStats(rng, role, rarity(level).power + rng.bell() * BALANCE.players.spread),
    matches: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    ratingSum: 0,
  };
}
