import { MAP_IDS } from '../src/content/maps.ts';
import type { Check, PlanId } from '../src/content/plans.ts';
import { TOP_RARITY } from '../src/content/rarities.ts';
import { ROLE_IDS, ROLES } from '../src/content/roles.ts';
import { eachStat, STAT_IDS, type Stats } from '../src/content/stats.ts';
import { newGame, playMatch, rankPower, Rng, squadPower, type GameState, type TeamSheet } from '../src/engine/index.ts';
import { emptyTable } from '../src/engine/league.ts';
import { rollPlayer } from '../src/engine/players.ts';

/** Five players whose every stat is the same, or set per stat. */
export function plainTeam(stats: number | Stats, plan: PlanId = 'gunfight'): TeamSheet {
  return {
    name: 'Plain',
    tag: 'PLN',
    plan,
    tempo: false,
    fighters: ROLE_IDS.map((role) => ({
      handle: ROLES[role].name,
      role,
      stats: typeof stats === 'number' ? eachStat(() => stats) : { ...stats },
    })),
  };
}

export function winRate(home: TeamSheet, away: TeamSheet, matches: number, favours: Check | null = null, firstSeed = 1): number {
  let wins = 0;
  for (let i = 0; i < matches; i++) {
    const map = MAP_IDS[i % MAP_IDS.length]!;
    if (playMatch({ home, away, map, favours, seed: firstSeed + i * 7919 }).winner === 0) wins++;
  }
  return wins / matches;
}

/** A club that could have climbed to this rank: fitting players, and drills for the rest. */
export function clubAt(rank: number, seed: number): GameState {
  const state = newGame(seed);
  const rng = new Rng(seed * 31 + rank);
  const level = Math.min(TOP_RARITY, Math.floor(rank / 6));
  state.players = [];
  for (const role of ROLE_IDS) {
    const player = rollPlayer(rng, state.nextPlayerId++, role, level, state.players);
    state.players.push(player);
    state.lineup[role] = player.id;
  }
  state.league = { ...state.league, rank, season: 40 + seed, table: emptyTable(rank) };
  state.era.bestRank = state.career.bestRank = rank;
  const short = Math.max(0, rankPower(rank) - squadPower(state));
  for (const stat of STAT_IDS) state.drills[stat] = Math.round(short / STAT_IDS.length);
  return state;
}

export const HOUR = 3600;
export const DAY = 24 * HOUR;
